# Specify proof obligations for actor recovery and vault publication

Draft design · Local finite accounting check executed · DR1–DR5 and guest runtime NOT_EXECUTED

Model the [actor lifecycle](https://github.com/atto-lang/atto-spec/pull/940) and [vault revisions](https://github.com/atto-lang/atto-spec/pull/939) separately. The following arguments depend on atomic durable conditional writes, immutable pinned bytes, stable operation IDs and non-reused epochs. Each storage adapter must justify those assumptions.

## Abstract state and proof sketches

Start with an empty inbox, cursor zero, no owner, epoch zero and a valid genesis manifest. Crash discards all volatile state. Keep durable inbox, owner record, timer generations, committed receipts and manifest head. A takeover atomically replaces the owner and advances the epoch. Model delayed operations explicitly.

| ID | Claim and inductive step | Defective control |
| --- | --- | --- |
| DR1 | Only the current owner may commit. Takeover strictly increases the epoch. Commit compares both fields in the same transaction, so an earlier pair cannot match. | Check ownership before pausing, then publish after takeover without rechecking. |
| DR2 | Every acknowledged input is pending or consumed. Append persists before ACK. Only consumption of the next sequence can advance the cursor, atomically with state and receipt. Crash preserves this partition. | Persist the cursor before the state and crash between writes. |
| DR3 | A published head references a complete version. Staging leaves the old head reachable. Publication requires verified durable payloads. Reclamation excludes all pinned and current roots. | Reclaim a pinned blob after advancing the head, then read the old snapshot. |
| DR4 | Restore cannot create authority. Decode produces data only. All handles derive from current host policy and are checked at use. | Restore a previously granted handle after revocation. |
| DR5 | A retained operation ID maps to at most one payload and receipt. Atomic insert or matching lookup preserves uniqueness. | Drop a reply and append again without checking the receipt. |

## Falsification plan

Explore two contenders, two messages, one timer, two manifest generations and a delayed writer. Inject crash before and after every durable transition. Include a successful activation and commit witness to rule out vacuous safety. Require a counterexample per defective control and minimize its trace. Record actual bounds, model revision, solver version, command, output and replayable witnesses. Treat timeout or unknown as inconclusive.

Separately test eventual wake under fair scheduling, eventual store availability, finite failures and a compatible image. Without those assumptions a permanently quarantined actor is a valid counterexample to unconditional progress. External effects can be duplicated outside the transactional boundary. No exactly-once delivery theorem is proposed.

## Check hierarchical credit conservation

For each scope, maintain charged capacity equal to the sum of its outstanding obligations. Reserve adds a nonnegative amount no greater than remaining credit. Commit and cancellation change phase only. An atomic move subtracts and adds the same backing charge across the affected scopes after validating the destination. Only completed release removes a retiring allocation. These cases preserve the invariant by induction if accounting and ownership change together and arithmetic cannot wrap.

The following self-contained Node.js example enumerates a finite abstraction of [actor admission](https://github.com/atto-lang/atto-spec/pull/940). Extract the JavaScript block and run with Node. Slot phases 0, 1 and 2 mean reserved, live and retiring. Moves represent local transfers with a single physical owner. Three slots have prepaid metadata. The model counts payload units only.

```js
// Node.js, no dependencies. Each slot costs one unit of prepaid metadata.
// Payload units include allocator rounding. One cleanup record per slot.
const caps = [3,3,3,4,3,5]; // actors A,B,C, tenants AB,C, process
function charge(a,n) {
  return caps.map((_,i)=> i===a || i===(a===2?4:3) || i===5 ? n : 0);
}
function check(fault) {
  const todo=[[[null,null,null],caps.map(()=>0)]], seen=new Set([JSON.stringify([null,null,null])]);
  let edges=0, denied=0;
  const covered=new Set();
  for(let k=0;k<todo.length;k++) {
    const [slots,used]=todo[k];
    for(let j=0;j<3;j++) {
      const old=slots[j], next=[];
      if(!old) for(const n of [1,2,3]) next.push(['reserve',[0,0,n]],['reserve',[0,1,n]],['reserve',[0,2,n]]);
      else {
        const [phase,a,n]=old;
        if(phase===0) next.push(['commit',[1,a,n]]);
        if(phase<2) next.push(['cancel',[2,a,n]]);
        if(phase===1) for(let b=0;b<3;b++) if(b!==a) next.push(['move',[1,b,n]]);
        if(phase===2) next.push(['release',null]);
      }
      for(const [op,x] of next) {
        const before=old?charge(old[1],old[2]):caps.map(()=>0);
        const after=x?charge(x[1],x[2]):caps.map(()=>0);
        const u=used.map((v,i)=>v-before[i]+after[i]);
        if(fault==='early' && op==='cancel') u[5]-=after[5];
        if(fault==='move' && op==='move') u[old[1]]=used[old[1]];
        if(u.some((v,i)=>v>caps[i] && fault!=='skip'+i)) {denied++;continue}
        const s=slots.slice(); s[j]=x;
        // Independent reconstruction from ownership, including pending frees.
        const sum=f=>s.reduce((v,t)=>v+(t&&f(t[1])?t[2]:0),0);
        const real=[0,1,2].map(a=>sum(b=>b===a));
        real.push(sum(a=>a<2),sum(a=>a===2),sum(()=>true));
        if(real.some((v,i)=>v>caps[i] || v!==u[i])) return {fault,op,s,u,real};
        edges++; covered.add(op);
        const key=JSON.stringify(s);
        if(!seen.has(key)){seen.add(key);todo.push([s,u])}
      }
    }
  }
  if(!denied || covered.size!==5) throw Error('vacuous coverage');
  return {states:seen.size,edges,denied};
}
const baseline=check('');
if(baseline.fault!==undefined) throw Error(JSON.stringify(baseline));
console.log(baseline);
for(const f of ['skip0','skip3','skip5','early','move']) {
  const witness=check(f);
  if(!witness.op) throw Error('survived '+f);
  console.log(JSON.stringify(witness));
}
```

Local Node.js v24.24.0 result from the block above — 6,130 reachable states, 35,946 accepted transitions and 12,006 rejected attempts. Five independent controls exposed actor, tenant and process overcommit, early refund and stale source accounting on transfer. Rejection is a self-loop by construction.

This checks a sequential transition system with atomic operations and small integers. It assumes valid slot identity and successful reclamation on release. It does not prove concurrent linearizability, stale-token rejection, allocator rounding, eventual cleanup, crash durability, guest execution or process RSS. DR1–DR5 remain proof obligations. Next refine reserve and move into adversarial interleavings with generation reuse, partial failure and a pinned foreign reader.

## Exercise competing admission and retirement with native threads

[The C11 reference ledger](../models/actor-retirement-race-v1.c) complements [the atomic accounting models in #21](https://github.com/atto-lang/atto-formal-verification/pull/21). Two pthreads observe the same available unit at a barrier. Admission rechecks capacity inside a mutex. The winner pins, unpins and repins its allocation. A delayed callback carrying the first pin ID must fail. Both threads race to retire the winner. Only one changes phase. Both try to release while the second pin is held. The credit returns after the valid unpin and final release.

Reproduce on Linux with GCC and a POSIX shell from the repository root.

```sh
set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
for flags in '-fsanitize=thread -no-pie' '-fsanitize=undefined -fno-sanitize-recover=all'
do
  gcc -std=c11 -Wall -Wextra -Werror -pedantic -O2 -pthread $flags \
    models/actor-retirement-race-v1.c -o "$dir/test"
  timeout 30 "$dir/test" good
  for fault in split:shared-cap stale:stale-token early:early-refund pin:pinned-release wrap:generation-wrap repin:stale-unpin
  do
    code=0
    msg=$(timeout 10 "$dir/test" "${fault%:*}" 2>&1) || code=$?
    test "$code" = 42
    test "$msg" = "counterexample ${fault#*:}"
  done
done
```

Local x86-64 Linux, GCC 14.2.0, source commit `5c50247da9fa3c7f2ecf151872c800ae19c34df9`. Each sanitizer build completed 10,000 contested rounds and a separate 1,000,000 serial reuse cycles with 999,999 obsolete releases rejected and zero outstanding credits. All six defective controls exited with their expected diagnostics in each build. Repeated sanitizer runs cover the same scenarios.

This harness uses trusted internal tokens, one pin at a time, two fixed slots, one shared unit and a global mutex. It does not measure allocator bytes, prove all interleavings, test multiple simultaneous readers, exercise a distributed lease or establish guest conformance. The million serial iterations are ledger operations, not actor turns.
