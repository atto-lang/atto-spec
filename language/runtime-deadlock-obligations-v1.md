# Runtime deadlock obligations v1: 23 contracts every AttoLang runtime must implement

**Status: TARGET / PROPOSED, 2026-12-16. NOT COMPILER IMPLEMENTED OR GUEST VERIFIED.**

This document consolidates the runtime obligations needed to keep AttoLang's concurrent-by-default actors, supervisors and colored functions free of deadlock, livelock and silent starvation. It adds no runtime authority and no new reserved keywords. Where a source spelling is proposed it is marked **TARGET** and must be admitted through [chapter 16](../spec/16-lexical-and-grammar-reference.md) before any compiler accepts it. Every row in the companion [runtime deadlock obligations manifest](../conformance/runtime-deadlock-obligations-v1.json) is `NOT_EXECUTED`.

AttoLang is multithreaded by default in both its actors and its supervisors; `--single-threaded` is a mode of the same scheduler, not a second semantics. It has colored (`susp`/`suspends`) functions and explicit syntax instead of implicit constructs. Actor isolation removes data races and implicit suspension removes colorless blocking cycles, but neither removes protocol deadlock, lock-order deadlock, supervisor shutdown cycles, starvation, or missed detection. These 23 obligations close that gap.

## 1. Existing contracts consolidated here

| Document | Already specifies | Obligation added here |
| --- | --- | --- |
| [Cooperative deadlock detection v1](cooperative-deadlock-detection-v1.md) | Wait tickets, wait epochs, mandatory dependency edges, cycle rejection with `DeadlockDetectedError`, detection limits | R1, R2, R13, R18 |
| [Mutex acquisition, scoped leases and suspension v1](mutex-async-lease-and-suspension-v1.md) | Non-parking lock admission, no suspension under a live guard, lazy task execution | R3, R12 |
| [Concurrent actors and shared ownership](../spec/22-concurrency-and-shared-ownership.md) | Concurrent default, `serial` actor, `critical-read`/`critical-write` scopes, mailbox-first ownership | R3, R4, R7 |
| [Actor failures, `on_panic`, and supervision trees v1](actor-failure-supervision-v1.md) | Generation-fenced failure CONTROL notices, single authoritative supervisor, no self-recovery | R5, R10 |
| [Actor protocols and affine typestate v1](actor-protocol-typestate-v1.md) | `define protocol`, affine protocol handles, state-changing call progression | R5, R6, R21 |
| [Grouped actor spawn options v1](actor-spawn-options-v1.md) | Closed-schema `with { schedule ... resources ... init ... }` spawn options | R4, R8, R10 |
| [Actor scheduling policy v1](actor-scheduling-policy-v1.md) | `max_parallelism`, serial one-carrier ceiling, bounded queues | R7, R13 |
| [Counted select v1](counted-select-v1.md) | `select(n)` exact finite collection, fair cursor, no implicit flattening | R11, R13 |
| [Runtime suspension reasons v1](runtime-suspension-reasons-v1.md) | 13 stable wait-reason IDs, single terminal outcome per ticket | R14, R15 |
| [Retry and undo policies v1](actor-retry-undo-v1.md) | Bounded retries, backoff on timer continuations, deadline as bound on new attempts | R10, R11 |

## 2. Common rules

- **Identity.** Every wait, ticket, edge, reply and diagnostic is keyed by logical execution context, owning domain, actor `(actor_id, generation)` where applicable, and wait epoch. OS threads, carrier dispatch IDs and reusable actor slots are never identities.
- **No guest code under arbitration.** Wait-graph traversal, mailbox admission, telemetry recording and supervisor routing never invoke guest code, never park a carrier and never allocate on the hot path.
- **Fail closed.** An unsupported spelling, option key, profile rule, protocol endpoint or wait feature is rejected before any guest artifact is emitted. It is never ignored, clamped or silently defaulted.
- **One diagnostic per rule.** Each obligation names one stable diagnostic identifier; the same condition never reports two unrelated codes.
- **Witnesses are bounded.** A cycle witness is an ordered, bounded list of `(identity, wait kind, epoch)` edges. It never contains payload values, guest pointers or borrowed views.

## 3. Obligations

### R1 — Epoch-fenced wait tickets
**Obligation.** Every admitted wait creates a ticket carrying logical execution identity, domain, actor incarnation where applicable, and wait epoch. Revalidate mandatory edges on ownership handoff; remove the edge on grant, completion, cancellation, timeout, STOP or failed admission. A stale ticket can never change a newer edge or resume another invocation.

```atto
susp fnc take_one(Channel<int> jobs): int {
    val int next = await readch jobs;
    return next;
}
```

**Gate.** A ready await emits no wait interval. A pending await emits exactly one ticket and one terminal outcome. A grant/cancel/timeout race settles exactly once.

### R2 — Cycle rejection with a bounded witness
**Obligation.** When a new wait would close a cycle over mandatory producers for normal completion, reject that wait at the source boundary with `DeadlockDetectedError`, record a bounded witness, and run the operation's normal failure and cleanup path. Detection must not depend on the whole scheduler being idle.

```atto
susp fnc ping_pong(ActorRef<Worker> worker, Ping probe): Reply {
    val Reply answer = await worker.call(probe)?;
    return answer;
}
```

**Gate.** Self-edge, two-edge cycle, three-edge cycle across mixed wait kinds, and a cycle while unrelated work is runnable, all rejected at the closing wait.

### R3 — One lease-suspension rule, one diagnostic
**Obligation.** Potential suspension is rejected inside any live exclusive lease: a `Mutex` admission lease, `critical-read`, `critical-write`, collection-buffer exclusivity, an exclusive `using` resource scope, and a supervisor restart. The rejection is one diagnostic, `ATTO-E-SUSPEND-UNDER-LEASE` (proposed identifier), naming the lease kind and acquisition site. Multi-lock acquisition is ordered by declared rank or try-and-back-off; unordered nesting is rejected.

```atto
susp fnc bump(Mutex<int> counter, int delta): int {
    using await counter.lock_async() as lease {
        lease.value += delta;
        // await other();  REJECT: ATTO-E-SUSPEND-UNDER-LEASE
        return lease.value;
    }
}
```

**Gate.** Negative fixture per lease kind; nested acquisition without a rank rejected; opposite ordered acquisitions never deadlock.

### R4 — Non-suspending send with typed backpressure
**Obligation.** Mailbox and channel admission never suspends the caller, never parks a carrier, and never holds a mailbox lock across guest code. When a bounded mailbox is full, admission returns a typed backpressure result. A rejected admission rolls back any ownership transfer atomically. CONTROL traffic never shares the DATA mailbox capacity.

```atto
const ActorRef<Worker> worker = await spawn Worker() with {
    resources { mailbox_capacity = 1024; }
};
val TryWriteResult<Event> admitted = try writech events, Event(kind: "sync");
```

**Gate.** Saturate both directions between two actors; both make progress or both receive typed rejection. Close-versus-send settles once with no partial delivery.

### R5 — Generation-fenced correlated replies
**Obligation.** Every reply ticket carries `(actor_id, generation, call_id)`. A restart or retirement fences the old generation; stale, duplicate or mismatched replies are dropped and never delivered to the replacement. The caller receives a typed failure.

```atto
define protocol Job as
  initial Idle
  state Idle as
    on Run(JobEnvelope) -> Busy replies JobResult
  end
  terminal state Busy
end
```

**Gate.** Restart between request and reply delivers no stale value; duplicate reply is dropped; reply to a retired call id cannot mint authority.

### R6 — Affine protocol handles
**Obligation.** A `ProtocolHandle<A, P, S>` is consumed by a state-changing call. Only a correlated successful reply returns the successor handle. A raw `ActorRef` carries no static state guarantee and must take an explicitly runtime-checked admission path. Concurrent or repeated calls from one consumed handle are rejected.

```atto
val ProtocolHandle<Connection, ConnectionProtocol, Disconnected> disconnected = await spawn Connection();
val (ConnectedAck ack, ProtocolHandle<Connection, ConnectionProtocol, Connected> connected) = await disconnected.call(Connect(config))?;
val (QueryReply rows, ProtocolHandle<Connection, ConnectionProtocol, Connected> still) = await connected.call(Query(sql))?;
```

**Gate.** Double call from one handle rejected; concurrent senders rejected; timeout or error yields no successor handle.

### R7 — Turn model: concurrent default, `serial` gate, no loan across suspension
**Obligation.** Ordinary actors admit multiple authenticated DATA turns up to `max_parallelism`. `define serial actor` admits exactly one live DATA `receive` including suspension and has a one-running-carrier ceiling. No mutable state loan survives a suspension. Independently invoked methods may still run while a serial receive is suspended, subject to the same lease rule.

```atto
define serial actor Ledger as
  state {
    let int balance: 0
  }
  susp receive(ActorMail<Debit> mail): void { }
end
```

**Gate.** Serial actor holds one live receive across suspension; concurrent turns run on distinct live frames; state-loan escape across suspension rejected.

### R8 — Call-chain reentrancy detection
**Obligation.** Every request carries the active call chain. Reentrancy is opt-in per actor and bounded; a chain that revisits an `(actor_id, generation)` pair is refused. Default actors are non-reentrant across a suspended turn.

```atto
const ActorRef<Hub> hub = await spawn Hub() with {
    schedule {
        max_parallelism = 4;
        reentrancy = call_chain;
    }
};
```

**Gate.** A→B→A refused with reentrancy disabled; detected as a cycle with `reentrancy = call_chain`; default actor cannot reenter itself while suspended.

### R9 — Structured scope parent edges
**Obligation.** Every task carries its owning scope. A join waits only on owned children. A child must not await a resource owned by an ancestor scope; that is statically rejected. Scope exit observes cancellation and cleanup in reverse admission order.

```atto
susp fnc collect(Pool pool): int {
    val Task<int> child = spawn work(pool);
    return await child;
}
```

**Gate.** Parent exit while a child waits on a parent-held lock is rejected or detected, never hung. Child awaiting ancestor-owned state fails static admission.

### R10 — Supervision: mandatory intensity, backoff, ordered bounded shutdown, escalate
**Obligation.** Every supervisor declares `max_restarts`, `within_seconds` and `backoff`; absence is a compile error, never defaulted. Restart is a suspending operation and is rejected inside any lease or critical scope. Children terminate in reverse start order with a `shutdown_timeout`, then forced termination. A child failure enters the supervisor CONTROL lane, never its DATA mailbox. Exhausted policy escalates once to the next supervisor; a supervisor handler that fails never recurses into itself.

```atto
const ActorRef<Child> child = await spawn Child() with {
    supervise {
        max_restarts = 5;
        within_seconds = 10;
        backoff = exponential(100ms, 5s);
        shutdown_timeout = 2s;
        on_exhausted = escalate;
    }
};
```

**Gate.** Missing intensity rejected at compile time; a child ignoring cancellation still lets the tree terminate within budget; restart storm is capped and escalated.

### R11 — Deadline as a typed outcome, never a liveness proof
**Obligation.** A deadline or timeout yields `Completed`, `TimedOut` or `Cancelled` as distinct typed outcomes. `TimedOut` never implies the effect did not happen; non-idempotent external operations require an explicit reconciliation token. A timeout is never reported as `DeadlockDetectedError`.

```atto
val Future<JobResult> pending = select over
    when readch replies: JobResult r -> r,
    when readch timers: Tick t -> Tick
end;
val JobResult outcome = await pending;
```

**Gate.** Commit-then-delay-reply reports timeout separately; a slow remote dependency never produces a deadlock witness.

### R12 — Cooperative cancellation with exactly-once cleanup
**Obligation.** Cancellation is a request settled at declared suspension points and never a kill. Cancellation cannot be swallowed by `catch`/`trap`; cleanup runs exactly once; `Cancelled` is distinct from failure. Cancellation removes the task's wait edges and settles its ticket once.

```atto
susp fnc guarded_job(Scratch scratch): void {
    defer { release_scratch(scratch); }
    val Reply reply = await long_work();
}
```

**Gate.** Cancel at every suspension boundary, including completion-versus-cancel and cancel-versus-grant races; cleanup observed exactly once.

### R13 — Fairness and starvation accounting
**Obligation.** Every domain has bounded-quantum run queues and per-actor progress counters. Repeated loss of scheduling opportunity is reported as starvation, separate from a cycle and never as `DeadlockDetectedError`. `select(n)` advances a fair cursor across rounds and commits exactly `n` results.

```atto
val Future<Array<int>> batch = select<int>(3) over
    when readch left: int a -> a,
    when readch right: int b -> b
end;
val Array<int> first_three = await batch;
```

**Gate.** One continuously runnable actor cannot starve another without a starvation report; short result preserves winner-commit order; exhausted select fails with `SelectExhausted`, never partial success.

### R14 — Wait-reason telemetry with the 13 stable IDs
**Obligation.** Record a wait at the actual park with a stable semantic reason ID (1 `FUTURE_WAIT`, 2 `CHANNEL_WAIT`, 3 `IO_WAIT`, 4 `TIMER_WAIT`, 5 `ACTOR_WAIT`, 6 `LOCK_WAIT`, 7 `RESOURCE_WAIT`, 8 `BACKPRESSURE`, 9 `COOPERATIVE_YIELD`, 10 `DEBUGGER_PAUSE`, 11 `TASK_JOIN`, 12 `SELECT_WAIT`, 13 `UNKNOWN_WAIT`). One terminal outcome per ticket; bounded preallocated storage; an explicit loss counter. Instrumentation must not change ordering, admission or results.

```text
runtime telemetry record (not guest source):
  reason = 2 CHANNEL_WAIT, ticket = 0x2a11, domain = shared, epoch = 7
```

**Gate.** Telemetry enabled and disabled produce identical results; ready await records no wait; dropped records are reported as lost, never as no-wait.

### R15 — "Why is this blocked?" query and bounded dump format
**Obligation.** Provide one runtime query for a single logical context and one bounded dump of all live waits. Each entry carries schema version, runtime and artifact identity, logical context, actor `(actor_id, generation)`, wait reason ID, edge target, epoch, site ID and the telemetry loss counter. Calls are safe while a cycle is in progress and contain no payload values.

```atto
val BlockReport report = rt blocked(worker);
val BlockDump dump = rt blocked_dump();
```

**Gate.** Snapshot during an injected cycle matches the recorded witness; output is bounded, versioned, parseable and contains no mutable state or payload bytes.

### R16 — Single-thread mode with identical observable semantics
**Obligation.** `--single-threaded` forces one carrier and one domain pool. Every program produces the same observable results as its multithreaded run; no program may depend on interleaving for correctness. Single-thread mode is the deterministic execution substrate for R17.

```text
atto run app.atto
atto run --single-threaded app.atto
```

**Gate.** Differential run over the conformance corpus in both modes; diverging output fails the run.

### R17 — Systematic interleaving explorer and fault injection wired to the single-thread scheduler
**Obligation.** The explorer uses the same deterministic scheduler as `--single-threaded`: a seed denotes one total schedule order, replay reproduces the exact trace, and fault injection perturbs delayed replies, dropped wakeups, cancel-at-boundary and restart mid-reply. A reported deadlock always includes its seed and replayable trace.

```text
atto test --single-threaded --explore-schedules=0..10000 --inject=faults app.atto
```

**Gate.** Every seed replays deterministically; injected faults produce expected outcomes without false deadlock reports; the explorer is not enabled in production artifacts.

### R18 — Remote and foreign wait boundary
**Obligation.** Only local mandatory producers enter the cycle proof. Remote actors, externally completed futures, foreign or native locks, timers and select alternatives with an independent completion path are excluded and reported as `UNKNOWN_WAIT` or `IO_WAIT`. The limit is reported; it is never converted into a deadlock claim.

```atto
susp fnc query_remote(ActorRef<RemoteQuery> remote, Query q): Reply {
    val Reply answer = await remote.call(q)?;
    return answer;
}
```

**Gate.** Slow remote reply does not trip cycle detection; an uninstrumented foreign lock is reported as an unproved wait boundary, not a cycle.

### R19 — STM for intra-domain shared state
**Obligation.** Provide an explicit transactional form for shared state within one domain: conflict detection, `retry` blocking a transaction on its read set, no I/O and no suspension inside a transaction. STM removes lock-order deadlock for that class of state; it does not relax mailbox, lease or ownership rules.

```atto
fnc transfer(Account left, Account right, int amount): void {
    atomically {
        if (left.balance < amount) retry;
        left.balance -= amount;
        right.balance += amount;
    }
}
```

**Gate.** Dining-philosophers-style shared counters complete without lock order; I/O or suspension inside `atomically` rejected; retry is fair and starvation is reported by R13.

### R20 — Send-path non-suspension proof in the effect system
**Obligation.** Mailbox admission and every send intrinsic are declared without a suspension effect. `suspends` originates only at the closed set of declared wait origins (see S-58 in [chapter 12](../spec/12-open-questions.md)). Effect inference never propagates `suspends` onto a send; a suspending wrapper or alias around a send is a compile error; a send is never lowered into a possibly parking operation.

```atto
define fnc SendReceipt notify(ActorRef<Worker> worker, Event e): SendReceipt {
    return worker.notify(e);
}
```

**Gate.** Compiled effect dump for `notify` shows no suspension effect; a negative fixture that lowers a send to a possible park fails before executable emission.

### R21 — Protocol duality and progress checking
**Obligation.** At a protocol binding, the complementary endpoint declares the dual direction of every message and the same reply cardinality and type. The protocol is well-formed only if every state is reachable from `initial`, every state can reach a `terminal`, every non-terminal state has at least one enabled transition, and no reachable state leaves both endpoints able only to wait. Violations are type errors at the binding, not runtime timeouts.

```atto
define protocol Connection as
  initial Disconnected
  state Disconnected as
    on Connect(Config) -> Connected replies ConnectedAck
    on Close -> Closed replies ClosedAck
  end
  state Connected as
    on Query(Sql) -> Connected replies QueryReply
    on Close -> Closed replies ClosedAck
  end
  terminal state Closed
end
```

```atto
// TARGET binding spelling; final form is decision S-59.
define client ConnectionClient implements Connection as
  // checked dual of Connection: reversed direction, missing reply arm,
  // or cardinality mismatch is a compile error at this binding
end
```

**Gate.** One negative fixture per error class: missing reply, reversed direction, reply type or cardinality mismatch, non-terminal dead end, unreachable state, state that cannot reach a terminal, mutual-only-wait reachable state.

### R22 — Model-checked standard-library protocols with `DEADLOCK` as a checked property
**Obligation.** Every standard-library protocol ships a machine-checked model (Quint or TLA+ family) that checks a named `DEADLOCK` invariant: no reachable state in which all parties are blocked. Implementation fixtures are trace-linked to model traces so a model pass cannot outlive the code it describes. A protocol without a model is reported as unverified in the runtime protocol registry.

```text
// model artifact, not AttoLang source: models/protocols/connection.qnt
Init     == Disconnected
Next     == ConnectStep \/ QueryStep \/ CloseStep
Deadlock == ~(ConnectStep \/ QueryStep \/ CloseStep)   // must be unreachable
```

**Gate.** Recorded model-checker run with exact model hash, property name and result; fixture trace names resolve; stale model or fixture link fails the conformance run.

### R23 — Ravenscar-style verified profile
**Obligation.** Provide a closed, opt-in profile that obtains deadlock-freedom by construction for the deterministic real-time subset: fixed actor graph after admission, fixed mailboxes, bounded wait on every suspending wait, declared lock rank for every mutex, mandatory supervision intensity and bounded select. Profile membership is artifact metadata enforced by the compiler and re-checked by the runtime at load.

```atto
define profile VerifiedRealtime as
  fixed_actor_graph;
  fixed_mailboxes;
  bounded_wait_required;
  declared_lock_rank;
  required_supervision;
  no_unbounded_select;
end
```

**Gate.** Dynamic spawn, unranked mutex, missing deadline on a suspending wait or unbounded select is rejected under the profile; accepted programs pass the static order check without the dynamic wait graph. Profile and target must be reported in every receipt.

## 4. Target spelling inventory and formatter impact

No obligation adds a reserved keyword. Each proposed spelling stays inside an existing grammar slot or contextual form:

| Obligation | Target spelling | Grammar slot | Formatter rule |
| --- | --- | --- | --- |
| R8 | `reentrancy = call_chain` | closed-schema `schedule { }` spawn section | Preserve or reject unknown key |
| R10 | `supervise { ... }` | new spawn section beside `schedule`, `resources`, `init` | Emit canonical key order; reject duplicates |
| R15 | `rt blocked(...)`, `rt blocked_dump()` | `rt` runtime intrinsic family | Preserve argument order; no rewrite |
| R19 | `atomically { ... }` with `retry` | contextual intrinsic block | Preserve or reject; never rewrite to a struct or call |
| R21 | `define client ... implements ... as` | declaration header (decision S-59) | Reject unsupported endpoint roles |
| R23 | `define profile ... as ... end` | `define ... as ... end` declaration (decision S-61) | Preserve clauses; reject unknown clause |

The optional `try writech` spelling in R4 and the existing `using await ... as` spelling in R3 already appear in [chapter 06](../spec/06-async-and-scheduling.md); this document does not change them.

## 5. Static typing and effect rules

- `susp`/`suspends` is an effect on a callable, not a second function type. A non-suspending callable cannot call a suspending one without an explicit task and `await`.
- The set of suspension origins is closed and audited by the effect checker (R20, decision S-58). Sending, ownership transfer, mailbox admission and lease release are never suspension origins.
- A `ProtocolHandle` is affine, incarnation-bound and non-copyable; it cannot be cloned, `share!`d, borrowed across suspension or sent to another actor (R6).
- Leases are tracked by the compiler with acquisition site and lease kind; a potential suspension inside a full lease is `ATTO-E-SUSPEND-UNDER-LEASE` (R3).
- `DeadlockDetectedError`, `Cancelled`, `TimedOut`, `SelectExhausted` and starvation notices are distinct typed outcomes and never share an error code.

## 6. Ownership and borrow behavior

- A wait ticket does not own the awaited value. Granting a wait publishes the result under ordinary ownership rules; cancellation before grant publishes nothing.
- Mailbox admission that fails (full, closed, stale generation) restores transferred authority to the sender exactly once (R4).
- No mutable loan, state view or borrow guard may cross a suspension point, including a suspension introduced by `using await ...` admission (R3, R7).
- Protocol state travels only in the affine handle; the protocol's control state is never stored in sealed actor fields and never grants direct data access (R6, R21).

## 7. Actor, cancellation and supervision behavior

- Every actor has exactly one authoritative supervisor edge, established at spawn and generation-fenced thereafter (R10). The supervision graph is a tree; cycles in declared supervision are rejected before admission.
- Failure notifications travel in CONTROL, not DATA, and never block behind mailbox capacity (R4, R10).
- Cancellation removes wait edges and settles tickets once; a cancelled task cannot resume normal guest execution (R12).
- Restart is suspending, performs ordered shutdown of the previous generation, and fences old replies before the new generation becomes ready (R5, R10).

## 8. Runtime security and authority

- None of the obligations confers authority: `blocked_dump`, telemetry, `--explore-schedules`, the profile metadata and STM are diagnostics or scheduling policy only. They grant no file, network, FFI or cross-tenant capability.
- `blocked_dump` and wait witnesses expose identities, reasons and epochs only, never sealed state, message payloads, host pointers or borrowed views.
- Profile metadata and actor generation identity are immutable in the artifact; a tampered artifact cannot downgrade a profile or revive a retired generation.
- Untrusted actors cannot suppress, delay or forge CONTROL failure notices, and cannot disable their supervisor's intensity accounting.

## 9. Full AOT and target restrictions

- No obligation relies on runtime source evaluation, reflection, JIT or dynamic dispatch lookup. Wait-graph node kinds, protocol endpoints and profile clauses are static typed metadata in the artifact.
- The explorer (R17) and fault injection are test-mode tools and must not be linked into production guest artifacts; single-thread mode is an allowed production configuration with identical semantics.
- A backend that cannot implement an obligation must reject the affected source or profile with a typed unsupported-feature diagnostic before emitting a guest artifact. It must never accept and emulate.
- `--single-threaded` and `--explore-schedules` operate on the same compiled artifact; the artifact must not encode an assumption about carrier count.

## 10. Required negative cases

- Suspension inside `critical-read`, `critical-write`, mutex lease, collection buffer, exclusive `using` scope, and supervisor restart: five rejections, one diagnostic `ATTO-E-SUSPEND-UNDER-LEASE`.
- Missing supervisor `max_restarts`, `within_seconds` or `backoff`.
- Double call from one consumed protocol handle; concurrent calls from one handle; successor handle returned after timeout or error.
- Mutual-only-wait protocol; non-terminal dead-end state; unreachable state; state that cannot reach terminal; reply cardinality mismatch.
- Child awaiting ancestor-owned lock or state; declared supervision cycle; self-supervision.
- Send lowered to a parking operation; suspending alias around a send; effect dump claiming `suspends` on a pure send.
- Timeout reported as `DeadlockDetectedError`; remote or foreign wait reported as a cycle.
- Simple `retry` livelock without fairness; unbounded `select` under `VerifiedRealtime`.
- `blocked_dump` while a cycle is in progress leaking payload bytes or blocking on arbitration.

## 11. Cross-backend conformance plan

The companion [runtime deadlock obligations manifest](../conformance/runtime-deadlock-obligations-v1.json) lists all 23 obligations with positive and negative probes and initializes every backend row to `NOT_EXECUTED`. The public runtime contract in the platform conformance repository is [`contracts/runtime-deadlock-obligations-v1.json`](https://github.com/atto-lang/atto-platform-conformance/blob/main/contracts/runtime-deadlock-obligations-v1.json), with backend evidence tracked in [atto-platform-conformance#2331](https://github.com/atto-lang/atto-platform-conformance/issues/2331). Implementation is tracked in [atto-spec#920](https://github.com/atto-lang/atto-spec/issues/920).

Backends tracked: Java/GraalVM, LLVM, Forge, Cranelift, .NET/NativeAOT, Wasm/browser, Rust, JavaScript. Each backend reports separately for each obligation with exact source revision, compiler/artifact hash, toolchain identity and executed fixture receipts. A host-only reference model, parser acceptance, API mock or zero-step CI run never promotes a backend row. Detection-obligation probes (R1, R2, R14, R15) require two controlled carriers for multithread runs and the deterministic scheduler for R16 and R17.

## 12. Decisions requiring a row

The following are tracked in [chapter 12](../spec/12-open-questions.md) and [atto-spec#919](https://github.com/atto-lang/atto-spec/issues/919):

- **S-58** — Colored-wait origin set: whether bare `readch`/`writech` may suspend or only `await`/`receive` and explicitly awaited intrinsics originate `suspends`.
- **S-59** — Protocol endpoint binding spelling for checked client duality.
- **S-60** — Diagnostic identifier and lease-kind taxonomy for `ATTO-E-SUSPEND-UNDER-LEASE`.
- **S-61** — `define profile ... as ... end` grammar and artifact metadata key for the verified real-time profile.

## 13. Evidence boundary

This is a target contract. It reports no compiler, runtime, model-checker or benchmark execution. Merged background contracts ([cooperative deadlock detection v1](cooperative-deadlock-detection-v1.md), [runtime suspension reasons v1](runtime-suspension-reasons-v1.md), [mutex lease v1](mutex-async-lease-and-suspension-v1.md)) describe intended contracts and proof obligations, not parity across backends. Every conformance row remains `NOT_EXECUTED` until an independently authenticated run supplies exact-revision evidence.
