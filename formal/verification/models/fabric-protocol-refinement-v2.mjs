import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';

// Host-only finite exploration. Transitions model individually linearized
// operations, not an implementation of consensus, storage, or an Atto guest.
function explore(model, mutant = '') {
  const key = s => JSON.stringify(s);
  const queue = [{state: model.initial, trace: []}];
  const seen = new Set([key(model.initial)]);
  const coverage = new Set();
  let edges = 0;
  for (let i = 0; i < queue.length; i++) {
    const {state:s, trace} = queue[i];
    const violation = model.invariant(s);
    if (violation) return {states:seen.size, visited:i+1, edges, violation, witness:trace, state:s};
    for (const [label, next] of model.transitions(s, mutant)) {
      edges++;
      coverage.add(label);
      const k = key(next);
      if (!seen.has(k)) {
        seen.add(k);
        queue.push({state:next, trace:[...trace,label]});
      }
    }
    assert.ok(seen.size < 200000, 'state bound exceeded; check incomplete');
  }
  for (const label of model.coverage) assert.ok(coverage.has(label), 'missing positive control: '+label);
  return {states:seen.size, visited:queue.length, edges, violation:null, coverage:[...coverage].sort()};
}

// Independent membership incarnation and credential generations. Historical
// tickets survive revocation; regrant is a new generation, not resurrection.
const membership = {
  initial:{credential:0, enabled:true, incarnation:0, member:-1, ticketC:-1,ticketI:-1, ticketSeq:-1, seq:0, bad:false},
  coverage:['join','issue-renewal','renew','revoke','reauthorize','restart'],
  invariant:s=>s.bad?'stale or replayed membership renewal accepted':null,
  *transitions(s,m) {
    if(s.enabled && s.member!==s.incarnation) yield ['join',{...s,member:s.incarnation,seq:0}];
    if(s.enabled && s.member===s.incarnation && s.seq<2)
      yield ['issue-renewal',{...s,ticketC:s.credential,ticketI:s.incarnation,ticketSeq:s.seq+1}];
    if(s.enabled && s.member===s.incarnation && s.ticketSeq!==-1) {
      const current=s.ticketC===s.credential, same=s.ticketI===s.incarnation, fresh=s.ticketSeq>s.seq;
      if((current||m==='credential-aba')&&(same||m==='old-incarnation')&&(fresh||m==='replayed-renewal'))
        yield ['renew',{...s,seq:s.ticketSeq,bad:!(current&&same&&fresh)}];
    }
    if(s.enabled && s.credential<2) yield ['revoke',{...s,enabled:false,credential:s.credential+1,member:-1}];
    if(!s.enabled) yield ['reauthorize',{...s,enabled:true}];
    if(s.incarnation<2) yield ['restart',{...s,incarnation:s.incarnation+1,member:-1}];
  }
};

// A previously issued ticket can be retried after lost acknowledgement.
// Persisted operation receipt is distinct from the mutable reply/cache.
const admission = {
  initial:{policy:0,enabled:true,epoch:0,cache:0,ticketP:-1,ticketE:-1,active:false,commits:0,receipt:false,reply:false,bad:false},
  coverage:['cache-verified','stage','activate','lose-reply','retry-receipt','revoke','reauthorize','advance-epoch','corrupt-cache'],
  invariant:s=>s.bad?'invalid publication':s.commits>1?'duplicate activation':null,
  *transitions(s,m) {
    if(s.cache!==1) yield ['cache-verified',{...s,cache:1}];
    if(s.cache===1) yield ['corrupt-cache',{...s,cache:2}];
    if(s.enabled&&s.cache===1&&!s.receipt) yield ['stage',{...s,ticketP:s.policy,ticketE:s.epoch}];
    if(s.ticketP!==-1&&s.enabled) {
      if(s.receipt && (m!=='receipt-replay'||s.reply)) yield ['retry-receipt',{...s,reply:true}];
      else if((s.ticketP===s.policy||m==='policy-aba')&&(s.ticketE===s.epoch||m==='stale-epoch')&&(s.cache===1||m==='cache-trust'))
        yield ['activate',{...s,active:true,receipt:true,reply:true,commits:s.commits+1,bad:s.ticketP!==s.policy||s.ticketE!==s.epoch||s.cache!==1}];
    }
    if(s.reply) yield ['lose-reply',{...s,reply:false}];
    if(s.enabled&&s.policy<2) yield ['revoke',{...s,enabled:false,policy:s.policy+1,active:false}];
    if(!s.enabled) yield ['reauthorize',{...s,enabled:true}];
    if(s.epoch<2) yield ['advance-epoch',{...s,epoch:s.epoch+1,active:false}];
  }
};

// One explicit handoff, two nodes, two source durable writes maximum.
// All fence/claim/snapshot decisions durable; restored state and route
// readiness are volatile. A delayed source write can outlive dispatcher
// closure, so closing dispatch alone is not a storage fence.
const migration = {
  initial:{sourceOpen:true,storage:0,owner:0,oldPending:false,acked:0,snapshot:-1,restored:-1,destOpen:false,route:0,partition:false,crashes:0,staleWrite:false,lost:false,badRoute:false},
  coverage:['admit-old','commit-old','close-dispatch','close-storage','snapshot','restore','claim','open-storage','publish','admit-new','partition','recover-link','crash','reject-old','reject-stale-route'],
  invariant:s=>s.badRoute?'stale route admitted':s.staleWrite?'stale owner committed':s.lost?'acknowledged state lost':
    s.destOpen&&(s.owner!==1||s.storage!==1||s.restored!==s.acked)?'destination admitted before safe restoration':null,
  *transitions(s,m) {
    if(s.sourceOpen&&!s.oldPending&&s.acked<2&&!s.partition) yield ['admit-old',{...s,oldPending:true}];
    if(s.oldPending) {
      if(s.storage===0||(m==='stale-store'&&s.owner===1)) {
        yield ['commit-old',{...s,oldPending:false,acked:s.acked+1,staleWrite:s.owner!==0}];
      } else yield ['reject-old',{...s,oldPending:false}];
    }
    if(s.sourceOpen) yield ['close-dispatch',{...s,sourceOpen:false}];
    if(!s.sourceOpen&&s.storage===0) yield ['close-storage',{...s,storage:-1}];
    if(!s.sourceOpen&&(s.storage===-1||m==='early-snapshot')&&s.owner===0&&s.snapshot===-1)
      yield ['snapshot',{...s,snapshot:s.acked}];
    if(s.snapshot!==-1&&s.restored===-1&&!s.partition) yield ['restore',{...s,restored:s.snapshot}];
    if(s.owner===0&&!s.sourceOpen&&s.restored!==-1&&s.storage===-1&&!s.partition)
      yield ['claim',{...s,owner:1,lost:s.restored!==s.acked}];
    if(s.owner===1&&s.storage===-1) yield ['open-storage',{...s,storage:1}];
    if(s.owner===1&&s.storage===1&&(s.restored!==-1||m==='unrestored-publish')&&!s.partition) yield ['publish',{...s,route:1,destOpen:true}];
    if(s.owner===1) yield [m==='route-trust'?'admit-stale-route':'reject-stale-route',{...s,badRoute:m==='route-trust'}];
    if(s.destOpen&&!s.partition) yield ['admit-new',{...s,lost:s.restored!==s.acked}];
    if(!s.partition) yield ['partition',{...s,partition:true}]; else yield ['recover-link',{...s,partition:false}];
    if(s.crashes<1&&!s.sourceOpen) yield ['crash',{...s,crashes:s.crashes+1,restored:-1,destOpen:false,route:0}];
  }
};

// Physical allocation and lease lifetime are distinct from logical retirement.
// Two deployments need one unit each; capacity is one. Only physical release
// after outstanding lease drainage can make space available.
const reservation = {
  initial:{phase:[0,0],physical:[0,0],lease:[0,0],bad:false},
  coverage:['reserve','activate','pin','retire','unpin','physical-release'],
  invariant:s=>s.bad?'retired while referenced':s.physical.reduce((a,b)=>a+b,0)>1?'physical capacity overcommit':null,
  *transitions(s,m) {
    const charge=s.phase.filter(p=>p===1||p===2||(p===3&&m!=='early-credit')).length;
    for(let i=0;i<2;i++) {
      const emit=(label,p,phys,lease,bad=false)=>{
        const next={phase:[...s.phase],physical:[...s.physical],lease:[...s.lease],bad};
        next.phase[i]=p;next.physical[i]=phys;next.lease[i]=lease;return [label,next];
      };
      const p=s.phase[i],l=s.lease[i];
      if(p===0&&charge<1) yield emit('reserve',1,1,0);
      if(p===1) yield emit('activate',2,1,0);
      if(p===2&&!l) yield emit('pin',2,1,1);
      if(p===1||p===2) yield emit('retire',3,1,l);
      if(l) yield emit('unpin',p,1,0);
      if(p===3&&(!l||m==='early-unload')) yield emit('physical-release',0,0,0,Boolean(l));
    }
  }
};
const suites=[
 ['membership',membership,['credential-aba','old-incarnation','replayed-renewal']],
 ['admission',admission,['policy-aba','stale-epoch','cache-trust','receipt-replay']],
 ['migration',migration,['stale-store','early-snapshot','unrestored-publish','route-trust']],
 ['reservation',reservation,['early-credit','early-unload']]
];
for(const [name,model,mutants] of suites) {
  const reference=explore(model);
  assert.equal(reference.violation,null,name);
  const broken=mutants.map(mutant=>{
    const result=explore(model,mutant);
    assert.notEqual(result.violation,null,name+': '+mutant+' survived');
    return {mutant,...result};
  });
  console.log(JSON.stringify({name,reference,mutants:broken}));
}

// Real host-cryptographic negative controls; deliberately not a proposed
// canonical artifact encoding, production key system or executable loader.
const hash=b=>createHash('sha256').update(b).digest('hex');
const artifact=Buffer.from('fabric reference artifact');
const manifest=Buffer.from(JSON.stringify({digest:hash(artifact),tenant:'T1',target:'test-aot',generation:1}));
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const foreign=generateKeyPairSync('ed25519');
const signature=sign(null,manifest,privateKey);
function admit(bytes,metadata,sig,context) {
  if(!verify(null,metadata,publicKey,sig)) return false;
  const parsed=JSON.parse(metadata.toString('utf8'));
  return parsed.digest===hash(bytes)&&parsed.tenant===context.tenant&&parsed.target===context.target&&context.authorized;
}
const ctx={tenant:'T1',target:'test-aot',authorized:true};
assert.equal(admit(artifact,manifest,signature,ctx),true);
assert.equal(admit(Buffer.from('changed'),manifest,signature,ctx),false);
assert.equal(admit(artifact,manifest,sign(null,manifest,foreign.privateKey),ctx),false);
assert.equal(admit(artifact,Buffer.from(manifest.toString().replace('T1','T2')),signature,ctx),false);
assert.equal(admit(artifact,manifest,signature,{...ctx,tenant:'T2'}),false);
assert.equal(admit(artifact,manifest,signature,{...ctx,target:'other'}),false);
assert.equal(admit(artifact,manifest,signature,{...ctx,authorized:false}),false);
console.log(JSON.stringify({name:'signature-smoke',positive:1,negative:6}));

// Incremental placement eligibility as a keyed projection. Recompute from
// the entire observed prefix independently; tombstones retain revision.
const observations=[
 {id:'A',rev:1,eligible:true},{id:'A',rev:2,eligible:false},{id:'A',rev:3,eligible:true},
 {id:'B',rev:1,eligible:true},{id:'B',rev:2,eligible:false},{id:'B',rev:3,eligible:false}
];
function* permutations(xs) {
 if(xs.length===0) {yield [];return;}
 for(let i=0;i<xs.length;i++) for(const rest of permutations(xs.filter((_,j)=>j!==i))) yield [xs[i],...rest];
}
function checkProjection(mutant='') {
 let orders=0,prefixes=0;
 for(const order of permutations(observations)) {
  orders++;
  const latest=new Map(),eligible=new Set(),history=[];
  // Duplicate every event immediately, then continue in permutation order.
  for(const event of order.flatMap(e=>[e,e])) {
   history.push(event);
   const prev=latest.get(event.id);
   if(!prev||event.rev>prev.rev||mutant==='accept-stale') {
    latest.set(event.id,event);
    if(event.eligible) eligible.add(event.id);
    else {
     if(mutant!=='forget-remove') eligible.delete(event.id);
     if(mutant==='drop-tombstone') latest.delete(event.id);
    }
   }
   // Independent oracle: filter all observations by newest revision per key.
   const newest=history.filter(e=>!history.some(other=>other.id===e.id&&other.rev>e.rev));
   const expected=[...new Set(newest.filter(e=>e.eligible).map(e=>e.id))].sort();
   prefixes++;
   if(JSON.stringify([...eligible].sort())!==JSON.stringify(expected))
      return {orders,prefixes,violation:'incremental/full mismatch',witness:history,expected,actual:[...eligible].sort()};
  }
 }
 return {orders,prefixes,violation:null};
}
const projection=checkProjection();
assert.equal(projection.violation,null);
assert.equal(projection.orders,720);
assert.equal(projection.prefixes,8640);
const projectionMutants=['accept-stale','forget-remove','drop-tombstone'].map(mutant=>{
 const result=checkProjection(mutant);
 assert.notEqual(result.violation,null,mutant);
 return {mutant,...result};
});
console.log(JSON.stringify({name:'incremental-eligibility',reference:projection,mutants:projectionMutants}));
