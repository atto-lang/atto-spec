# Runtime deadlock obligations v1: 29 contracts every AttoLang runtime must implement

**Status: TARGET / PROPOSED, 2026-12-16. NOT COMPILER IMPLEMENTED OR GUEST VERIFIED.**

This document consolidates the runtime obligations needed to keep AttoLang's concurrent-by-default actors, supervisors and colored functions free of deadlock, livelock and silent starvation. It adds no runtime authority and no new reserved keywords. Where a source spelling is proposed it is marked **TARGET** and must be admitted through [chapter 16](../spec/16-lexical-and-grammar-reference.md) before any compiler accepts it. Every row in the companion [runtime deadlock obligations manifest](../conformance/runtime-deadlock-obligations-v1.json) is `NOT_EXECUTED`.

AttoLang is multithreaded by default in both its actors and its supervisors; `--single-threaded` is a mode of the same scheduler, not a second semantics. It has colored (`susp`/`suspends`) functions and explicit syntax instead of implicit constructs. Actor isolation removes data races and implicit suspension removes colorless blocking cycles, but neither removes protocol deadlock, lock-order deadlock, supervisor shutdown cycles, resource exhaustion cycles, lost wakeups, livelock or starvation. These 29 obligations close that gap. R1–R23 cover the core wait graph, turns, lifecycle, liveness and verification modes; R24–R29 cover blocking calls and carrier exhaustion, lifecycle waits, wakeup integrity, resource and budget waits, livelock classification, and bounded teardown.

## 1. Existing contracts consolidated here

| Document | Already specifies | Obligation added here |
| --- | --- | --- |
| [Cooperative deadlock detection v1](cooperative-deadlock-detection-v1.md) | Wait tickets, wait epochs, mandatory dependency edges, cycle rejection with `DeadlockDetectedError`, detection limits | R1, R2, R13, R18, R27 |
| [Mutex acquisition, scoped leases and suspension v1](mutex-async-lease-and-suspension-v1.md) | Non-parking lock admission, no suspension under a live guard, lazy task execution | R3, R12 |
| [Concurrent actors and shared ownership](../spec/22-concurrency-and-shared-ownership.md) | Concurrent default, `serial` actor, `critical-read`/`critical-write` scopes, mailbox-first ownership | R3, R4, R7 |
| [Actor failures, `on_panic`, and supervision trees v1](actor-failure-supervision-v1.md) | Generation-fenced failure CONTROL notices, single authoritative supervisor, no self-recovery | R5, R10, R29 |
| [Actor protocols and affine typestate v1](actor-protocol-typestate-v1.md) | `define protocol`, affine protocol handles, state-changing call progression | R5, R6, R21 |
| [Grouped actor spawn options v1](actor-spawn-options-v1.md) | Closed-schema `with { schedule ... resources ... init ... }` spawn options | R4, R8, R10 |
| [Actor scheduling policy v1](actor-scheduling-policy-v1.md) | `max_parallelism`, serial one-carrier ceiling, bounded queues | R7, R13 |
| [Counted select v1](counted-select-v1.md) | `select(n)` exact finite collection, fair cursor, no implicit flattening | R11, R13 |
| [Runtime suspension reasons v1](runtime-suspension-reasons-v1.md) | 13 stable wait-reason IDs, single terminal outcome per ticket | R14, R15, R24, R27 |
| [Retry and undo policies v1](actor-retry-undo-v1.md) | Bounded retries, backoff on timer continuations, deadline as bound on new attempts | R10, R11, R28 |
| [Timers and sleep v1](timers-and-sleep-v1.md) | `_blocking` suffix is logical suspension, not carrier blocking; timer waits and leaf restrictions | R24, R26 |
| [Runtime control loop v1](runtime-control-loop-v1.md) | Keeper PARK protocol, wake sources on one ticket, per-domain poller | R26, R29 |
| [Spawn-ready pipe lifecycle v1](actor-spawn-ready-pipe-lifecycle-v1.md) | `get_ready()`/`get_done()` barriers and incarnation-scoped settlement | R25, R29 |
| [Keyed actor registration v1](actor-registry-v1.md) | Per-key registration, no factory under directory lock, recursive creation refusal | R25, R27 |
| [Actor persistence v1](actor-persistence-v1.md) | Migration/upgrade drains active turns and fences previous code | R25 |
| [Actor pub/sub v1](actor-pubsub-v1.md) | Bounded independent subscription queues, no subscriber callback under coordination locks | R4, R27 |

## 2. Common rules

- **Identity.** Every wait, ticket, edge, reply and diagnostic is keyed by logical execution context, owning domain, actor `(actor_id, generation)` where applicable, and wait epoch. OS threads, carrier dispatch IDs and reusable actor slots are never identities.
- **No guest code under arbitration.** Wait-graph traversal, mailbox admission, telemetry recording and supervisor routing never invoke guest code, never park a carrier and never allocate on the hot path.
- **Fail closed.** An unsupported spelling, option key, profile rule, protocol endpoint or wait feature is rejected before any guest artifact is emitted. It is never ignored, clamped or silently defaulted.
- **Bounded structures fail closed too.** Exhaustion of the wait graph, edge table, witness buffer, telemetry ring or blocking executor returns a typed resource error and rejects the affected admission. It never degrades into an untracked wait or silent timeout.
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
**Obligation.** Potential suspension is rejected inside any live exclusive lease: a `Mutex` admission lease, `critical-read`, `critical-write`, collection-buffer exclusivity, an exclusive `using` resource scope, and a supervisor restart. Foreign/FFI calls and blocking calls are also rejected inside any lease. The rejection is one diagnostic, `ATTO-E-SUSPEND-UNDER-LEASE` (proposed identifier), naming the lease kind and acquisition site. Multi-lock acquisition is ordered by declared rank or try-and-back-off; unordered nesting is rejected.

```atto
susp fnc bump(Mutex<int> counter, int delta): int {
    using await counter.lock_async() as lease {
        lease.value += delta;
        // await other();  REJECT: ATTO-E-SUSPEND-UNDER-LEASE
        return lease.value;
    }
}
```

**Gate.** Negative fixture per lease kind; foreign or blocking call inside any lease rejected; nested acquisition without a rank rejected; opposite ordered acquisitions never deadlock.

### R4 — Non-suspending send with typed backpressure
**Obligation.** Mailbox, channel, pub/sub subscription-queue and stream-buffer admission never suspends the caller, never parks a carrier, and never holds a coordination lock across guest code. When a bounded queue is full, admission returns a typed backpressure result. A rejected admission rolls back any ownership transfer atomically. CONTROL traffic never shares DATA queue capacity.

```atto
const ActorRef<Worker> worker = await spawn Worker() with {
    resources { mailbox_capacity = 1024; }
};
val TryWriteResult<Event> admitted = try writech events, Event(kind: "sync");
```

**Gate.** Saturate both directions between two actors; both make progress or both receive typed rejection. Close-versus-send settles once with no partial delivery. Publisher admission never invokes a subscriber callback inline under a coordination lock.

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
**Obligation.** Every task carries its owning scope. A join waits only on owned children. A child must not await a resource owned by an ancestor scope, nor await an ancestor's `get_done()` quiescence barrier; both are statically rejected. Scope exit observes cancellation and cleanup in reverse admission order.

```atto
susp fnc collect(Pool pool): int {
    val Task<int> child = spawn work(pool);
    return await child;
}
```

**Gate.** Parent exit while a child waits on a parent-held lock is rejected or detected, never hung. Child awaiting ancestor-owned state or completion fails static admission.

### R10 — Supervision: mandatory intensity, backoff, ordered bounded shutdown, escalate
**Obligation.** Every supervisor declares `max_restarts`, `within_seconds` and `backoff`; absence is a compile error, never defaulted. Restart is a suspending operation and is rejected inside any lease or critical scope. The `on_panic` handler body is non-suspending; restart runs as a scheduler continuation outside the CONTROL handler and is never awaited inline in it. Children terminate in reverse start order with a `shutdown_timeout`, then forced termination. A child failure enters the supervisor CONTROL lane, never its DATA mailbox. Exhausted policy escalates once to the next supervisor; root escalation is bounded and never recurses into a failing handler.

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
**Obligation.** Cancellation is a request settled at declared suspension points and never a kill. Cancellation cannot be swallowed by `catch`/`trap`; cleanup runs exactly once; `Cancelled` is distinct from failure. Cleanup bodies, `defer` blocks and destructors never suspend and never wait on a lease, I/O or blocking slot. Cancellation removes the task's wait edges and settles its ticket once.

```atto
susp fnc guarded_job(Scratch scratch): void {
    defer { release_scratch(scratch); }
    val Reply reply = await long_work();
}
```

**Gate.** Cancel at every suspension boundary, including completion-versus-cancel and cancel-versus-grant races; cleanup observed exactly once; a suspending or waiting cleanup body rejected.

### R13 — Fairness, wait-queue admission and starvation accounting
**Obligation.** Every domain has bounded-quantum run queues and per-actor progress counters. Wait queues receive fair admission: mutex and lock handoff queues and reader/writer queues cannot be barged indefinitely by new arrivals. Repeated loss of scheduling opportunity is reported as starvation, separate from a cycle and from livelock, and never as `DeadlockDetectedError`. `select(n)` advances a fair cursor across rounds and commits exactly `n` results.

```atto
val Future<Array<int>> batch = select<int>(3) over
    when readch left: int a -> a,
    when readch right: int b -> b
end;
val Array<int> first_three = await batch;
```

**Gate.** One continuously runnable actor cannot starve another without a starvation report; a new waiter cannot starve an already queued waiter without a starvation report; short result preserves winner-commit order; exhausted select fails with `SelectExhausted`, never partial success. Livelock classification is R28.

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
**Obligation.** The explorer uses the same deterministic scheduler as `--single-threaded`: a seed denotes one total schedule order, replay reproduces the exact trace, and fault injection perturbs delayed replies, dropped wakeups, cancel-at-boundary, restart mid-reply and blocking-executor slot exhaustion. The explorer advances virtual time so timer-wheel, deadline and timeout ordering are explored, not just task interleaving. A reported deadlock always includes its seed and replayable trace.

```text
atto test --single-threaded --explore-schedules=0..10000 --inject=faults --virtual-time app.atto
```

**Gate.** Every seed replays deterministically; timer ordering is explored with virtual time; injected faults produce expected outcomes without false deadlock reports; the explorer is not enabled in production artifacts.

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

**Gate.** Dining-philosophers-style shared counters complete without lock order; I/O or suspension inside `atomically` rejected; retrying transactions are fair and starvation is reported by R13; livelock by R28.

### R20 — Send-path non-suspension proof in the effect system
**Obligation.** Mailbox admission and every send intrinsic are declared without a suspension effect. `suspends` originates only at the closed set of declared wait origins (see S-58 in [chapter 12](../spec/12-open-questions.md)). Effect inference never propagates `suspends` onto a send; a suspending wrapper or alias around a send is a compile error; a send is never lowered into a possibly parking operation. A blocking or native effect is a separate effect from `suspends` (R24, S-62).

```atto
define fnc SendReceipt notify(ActorRef<Worker> worker, Event e): SendReceipt {
    return worker.notify(e);
}
```

**Gate.** Compiled effect dump for `notify` shows no suspension effect and no blocking/native effect; a negative fixture that lowers a send to a possible park fails before executable emission.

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
**Obligation.** Every standard-library protocol ships a machine-checked model (Quint or TLA+ family) that checks a named `DEADLOCK` invariant: no reachable state in which all parties are blocked. Implementation fixtures are trace-linked to model traces so a model pass cannot outlive the code it describes. Migration and upgrade protocols also have models. A protocol without a model is reported as unverified in the runtime protocol registry.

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

### R24 — Blocking-call admission and carrier-exhaustion detection
**Obligation.** A genuinely blocking native or foreign call is an explicit blocking/native effect (S-62), distinct from `suspends`. The runtime never executes it on a guest carrier: it runs on a separately accounted, bounded blocking executor. Slot acquisition is a tracked `RESOURCE_WAIT` edge whose producer is slot release, never a guest carrier. No slot yields a typed `BlockingExecutorExhausted` result. When every guest carrier in a domain is blocked in foreign code, the runtime reports `CarrierExhausted`, never a hang and never `DeadlockDetectedError`. No foreign or blocking call is admitted inside any lease (R3). A callback from a foreign thread enters guest code only through a generation-fenced mailbox admission and never directly into a suspended turn.

```atto
// TARGET spelling (S-62): explicit blocking/native effect on the callable declaration.
blocking fnc read_legacy_device(DeviceHandle h, ByteBuffer out): int {
    return h.read_blocking(out);
}
```

**Gate.** All carriers occupied by blocking calls that await a guest action report `CarrierExhausted`; blocking slot exhaustion returns `BlockingExecutorExhausted`; `--single-threaded` never blocks its only carrier on foreign code; foreign-thread callback reentry is fenced by generation and epoch.

### R25 — Lifecycle waits are wait-graph nodes (readiness, activation, drain, upgrade, migration)
**Obligation.** Every lifecycle wait — `get_ready()`, `get_done()`, virtual-actor activation, registry `get_or_create`, upgrade drain and shard migration/handoff — records a producer identity (target incarnation or completing work) and participates in cycle detection as an `ACTOR_WAIT` or `TASK_JOIN` edge. Registry and factory waits are admitted per key and never under a directory lock; concurrent `get_or_create` publishes at most one live registration; factory failure wakes waiters; recursive creation of the same key is refused rather than deadlocking. Upgrade and migration declare the old generation as the drain producer, bound the drain with a deadline, and escalate to a typed abort with rollback policy. `get_done()` cannot be awaited by any descendant or owned task of the retiring generation (extends R9). Stale-incarnation observers never settle a successor.

```atto
val Result<ActorRef<Session>, RegistryError> session = registry.get_or_create(session_key, factory);
val Future<void> ready = session.get_ready();
val Future<void> done = session.get_done();
```

**Gate.** `get_ready` cycle A→B→A rejected or detected; recursive same-key `get_or_create` fails without deadlock; factory exception wakes waiters; upgrade drain with a blocked old generation reaches a bounded typed abort; descendant awaiting ancestor `get_done()` rejected; stale observer does not settle a restarted actor.

### R26 — Wakeup integrity and lane separation
**Obligation.** Wait and timer registration is atomic with the park/poll decision (double-check after registration or ticket compare-and-swap), so no wakeup can be lost between publishing interest and parking. Each ticket settles exactly once. An already-expired deadline beats any later registration for the same ticket. CONTROL, WAKE, timer and I/O completion lanes keep reserved service opportunity and bounded service interval independent of DATA flood. Timer-wheel, wake-queue or keeper-structure exhaustion fails closed with a typed error, never silently postponing a deadline.

```text
race: publish(ticket) || keeper.poll(next_deadline)
must hold: either poll observes the new ticket or the registrar observes the parked state
```

**Gate.** Injected register-versus-park race never wedges a wait; DATA flood cannot starve CONTROL, WAKE, timer or I/O completion past the declared reserved cadence; expired timer wins over later registration; overflow reports a typed error.

### R27 — Resource and quota waits are attributed nodes; graph-budget exhaustion fails closed
**Obligation.** Any wait on a bounded pool, quota, lease permit, connection, pub/sub subscription queue or stream buffer must name its producing holder or release ticket and enter the wait graph as a mandatory edge, or be rejected with a typed bound. No resource wait is admitted while any lease is held. Exhaustion of runtime tracking structures — edge table, witness buffer, telemetry ring, wait graph — rejects the affected admission with a typed resource error and records the loss; it never admits an untracked wait and never hangs.

```atto
const ActorRef<Worker> worker = await spawn Worker() with {
    resources { heap_size = 64 * 1024 * 1024; mailbox_capacity = 1024; }
};
```

**Gate.** Two holders each waiting on the other to release the remaining quota are rejected as a cycle; unattributable pool wait fails closed; full wait graph or witness buffer returns a typed error and no untracked wait exists; resource wait under a lease rejected.

### R28 — Livelock and spin classification distinct from deadlock, starvation and timeout
**Obligation.** The runtime or explorer classifies livelock separately as `LivelockSuspected`: a finite closed class of runnable transitions that cannot reach semantic progress. A repeated trace prefix or a streak of yields is only suspicion, never proof. Retry loops and atomic compare-and-swap loops expose a retry count and a yield point, with bounded backoff per [retry and undo policies v1](actor-retry-undo-v1.md). Livelock is never reported as `DeadlockDetectedError`, `StarvationNotice` or `TimedOut`.

```text
CAS loop bump_atomic: observed -> observed + 1, rt cooperate() after each failed attempt
exhausted retry budget -> typed failure; repeated no-progress cycle -> LivelockSuspected
```

**Gate.** A two-party retry lockstep without progress is classified `LivelockSuspected`; repeated yields alone stay a suspicion; misconfigured retry backoff is reported as livelock, not deadlock; CAS livelock has an observable retry count.

### R29 — Bounded teardown and quiescence without self-join
**Obligation.** Every teardown path — scope, supervisor, actor, domain, tenant, process, and `main`-return drain — is deadline-bounded, drains in declared order, force-terminates unresponsive guest work or foreign calls at the deadline, and reports `NonQuiescent` with the outstanding `(identity, kind, epoch)` list instead of hanging. A carrier never joins itself or its own domain. A failed carrier spawn cannot strand already-accepted work. `get_done()` reaches success only after physical quiescence; a forced stop settles it with a typed failure, never a silent success.

```text
stop! domain -> drain(deadline) -> force terminate -> NonQuiescent([(actor/7@3, TURN, 41), ...]) if unreaped
```

**Gate.** An actor refusing cancellation cannot wedge shutdown; a never-returning foreign call is bounded (R24 executor is separately accounted); the conventional "join all carriers" teardown from a carrier is rejected; failed carrier spawn does not strand accepted messages; main-return drain is bounded and reports outstanding work.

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
| R24 | `blocking fnc ...` | callable effect qualifier (decision S-62) | Preserve or reject; never drop the qualifier |

The optional `try writech` spelling in R4 and the existing `using await ... as` spelling in R3 already appear in [chapter 06](../spec/06-async-and-scheduling.md); this document does not change them.

## 5. Static typing and effect rules

- `susp`/`suspends` is an effect on a callable, not a second function type. A non-suspending callable cannot call a suspending one without an explicit task and `await`.
- The set of suspension origins is closed and audited by the effect checker (R20, decision S-58). Sending, ownership transfer, mailbox admission and lease release are never suspension origins.
- A blocking or native effect is separate from `suspends` and from ordinary I/O futures (R24, decision S-62). A callable carrying it cannot be called from a lease or from `atomically`, and cannot be silently invoked on a guest carrier.
- A `ProtocolHandle` is affine, incarnation-bound and non-copyable; it cannot be cloned, `share!`d, borrowed across suspension or sent to another actor (R6).
- Leases are tracked by the compiler with acquisition site and lease kind; a potential suspension, foreign call or blocking call inside a full lease is `ATTO-E-SUSPEND-UNDER-LEASE` (R3).
- `DeadlockDetectedError`, `Cancelled`, `TimedOut`, `SelectExhausted`, `StarvationNotice`, `LivelockSuspected`, `CarrierExhausted`, `BlockingExecutorExhausted`, `NonQuiescent` and resource-budget exhaustion errors are distinct typed outcomes and never share an error code.

## 6. Ownership and borrow behavior

- A wait ticket does not own the awaited value. Granting a wait publishes the result under ordinary ownership rules; cancellation before grant publishes nothing.
- A resource-wait ticket does not own the resource or quota. Granting transfers the accounted resource under the pool's authority; rejection leaves the requester with nothing held (R27).
- Mailbox admission that fails (full, closed, stale generation) restores transferred authority to the sender exactly once (R4).
- No mutable loan, state view or borrow guard may cross a suspension point, including a suspension introduced by `using await ...` admission (R3, R7).
- Protocol state travels only in the affine handle; the protocol's control state is never stored in sealed actor fields and never grants direct data access (R6, R21).
- Lifecycle observers and `get_done()` waiters borrow an incarnation-scoped future, never the actor's state; a stale incarnation observer cannot acquire the successor's authority (R25).

## 7. Actor, cancellation and supervision behavior

- Every actor has exactly one authoritative supervisor edge, established at spawn and generation-fenced thereafter (R10). The supervision graph is a tree; cycles in declared supervision are rejected before admission.
- Failure notifications travel in CONTROL, not DATA, and never block behind mailbox capacity (R4, R10).
- Cancellation removes wait edges and settles tickets once; a cancelled task cannot resume normal guest execution (R12). Cleanup bodies never suspend or wait.
- Restart is suspending, performs ordered shutdown of the previous generation, and fences old replies before the new generation becomes ready (R5, R10).
- Upgrade, migration and passivation drain waits are lifecycle edges with producer identity, deadlines and typed abort; a descendant cannot await its own generation's `get_done()` (R9, R25).
- Teardown at every scope is deadline-bounded and reports `NonQuiescent` instead of hanging; no carrier joins itself (R29).

## 8. Runtime security and authority

- None of the obligations confers authority: `blocked_dump`, telemetry, `--explore-schedules`, the profile metadata, the blocking executor and STM are diagnostics or scheduling policy only. They grant no file, network, FFI or cross-tenant capability.
- The blocking executor is bounded, accounted per domain/tenant, and never expands ambient host authority; a blocked native call holds only the capability already granted to that call site.
- `blocked_dump` and wait witnesses expose identities, reasons and epochs only, never sealed state, message payloads, host pointers or borrowed views.
- Profile metadata and actor generation identity are immutable in the artifact; a tampered artifact cannot downgrade a profile, revive a retired generation or disable blocking-call accounting.
- Untrusted actors cannot suppress, delay or forge CONTROL failure notices, cannot disable their supervisor's intensity accounting and cannot exhaust shared blocking or resource pools without typed quota denial.

## 9. Full AOT and target restrictions

- No obligation relies on runtime source evaluation, reflection, JIT or dynamic dispatch lookup. Wait-graph node kinds, protocol endpoints, profile clauses and blocking-call classifications are static typed metadata in the artifact.
- The explorer (R17), virtual time and fault injection are test-mode tools and must not be linked into production guest artifacts; single-thread mode is an allowed production configuration with identical semantics.
- A backend that cannot implement an obligation must reject the affected source or profile with a typed unsupported-feature diagnostic before emitting a guest artifact. It must never accept and emulate.
- `--single-threaded` and `--explore-schedules` operate on the same compiled artifact; the artifact must not encode an assumption about carrier count. Blocking calls compile to explicit executor-admission calls, never to inline host syscalls on a carrier.

## 10. Required negative cases

- Suspension inside `critical-read`, `critical-write`, mutex lease, collection buffer, exclusive `using` scope, and supervisor restart: six rejections, one diagnostic `ATTO-E-SUSPEND-UNDER-LEASE`; foreign/blocking call inside any lease is the same diagnostic.
- Missing supervisor `max_restarts`, `within_seconds` or `backoff`; suspending `on_panic` body; restart executed inline in a CONTROL handler.
- Double call from one consumed protocol handle; concurrent calls from one handle; successor handle returned after timeout or error.
- Mutual-only-wait protocol; non-terminal dead-end state; unreachable state; state that cannot reach terminal; reply cardinality mismatch.
- Child awaiting ancestor-owned lock, state or `get_done()`; declared supervision cycle; self-supervision.
- Send lowered to a parking operation; suspending alias around a send; effect dump claiming `suspends` or `blocking` on a pure send.
- Timeout reported as `DeadlockDetectedError`; remote or foreign wait reported as a cycle.
- Simple `retry` livelock without fairness; unbounded `select` under `VerifiedRealtime`; livelock reported as deadlock or starvation.
- `blocked_dump` while a cycle is in progress leaking payload bytes or blocking on arbitration.
- Blocking call executed on a guest carrier; blocking slot exhaustion that hangs; callback from a foreign thread entering a suspended turn; `--single-threaded` blocking its only carrier on foreign code.
- Recursive `get_or_create` deadlock; factory running under a directory lock; upgrade drain without deadline or typed abort; stale observer settling a successor.
- Register-versus-park race losing a wakeup; DATA flood starving CONTROL/WAKE/timer/I/O completion lanes; expired timer losing to a later registration.
- Quota-holder cycle; resource wait under a lease; wait-graph, edge-table, witness-buffer or telemetry-ring exhaustion admitting an untracked wait.
- Cleanup body that suspends or waits; unreapable actor or foreign call wedging teardown; carrier joining itself; failed carrier spawn stranding accepted work.

## 11. Cross-backend conformance plan

The companion [runtime deadlock obligations manifest](../conformance/runtime-deadlock-obligations-v1.json) lists all 29 obligations with positive and negative probes and initializes every backend row to `NOT_EXECUTED`. The public runtime contract in the platform conformance repository is [`contracts/runtime-deadlock-obligations-v1.json`](https://github.com/atto-lang/atto-platform-conformance/blob/main/contracts/runtime-deadlock-obligations-v1.json), with backend evidence tracked in [atto-platform-conformance#2331](https://github.com/atto-lang/atto-platform-conformance/issues/2331). Implementation is tracked in [atto-spec#920](https://github.com/atto-lang/atto-spec/issues/920).

Backends tracked: Java/GraalVM, LLVM, Forge, Cranelift, .NET/NativeAOT, Wasm/browser, Rust, JavaScript. Each backend reports separately for each obligation with exact source revision, compiler/artifact hash, toolchain identity and executed fixture receipts. A host-only reference model, parser acceptance, API mock or zero-step CI run never promotes a backend row. Detection-obligation probes (R1, R2, R14, R15, R26, R29) require two controlled carriers for multithread runs and the deterministic scheduler for R16 and R17. Livelock (R28) and timer ordering (R26) require the explorer's virtual clock and replayable seeds.

## 12. Explicit non-goals

- **Distributed or remote deadlock detection.** Across hosts only the R18 wait boundary, R21/R22 protocol proofs, and deadlines/reconciliation apply.
- **OS, network, disk and GPU completion guarantees.** Hardware may never complete an operation; that is timeout, cancellation and reconciliation territory (R11), not deadlock detection.
- **Priority inversion and priority inheritance.** R23 enforces declared lock ranks only; ceiling-priority inheritance is out of scope until priority scheduling exists in the specification.
- **Adversarial host or scheduler starvation.** R13 governs fairness inside declared runtime assumptions; a hostile host that never schedules a carrier is outside the proof.
- **Foreign synchronization primitives.** Native locks or mutexes inside FFI or `unsafe` blocks are unproven wait boundaries (R18), never cycle-proof participants.
- **Liveness of arbitrary user protocols.** User protocols receive type-level well-formedness plus runtime cycle and deadline outcomes; full progress proofs are required only for model-checked standard-library protocols (R22).

## 13. Decisions requiring a row

The following are tracked in [chapter 12](../spec/12-open-questions.md) and [atto-spec#919](https://github.com/atto-lang/atto-spec/issues/919):

- **S-58** — Colored-wait origin set: whether bare `readch`/`writech` may suspend or only `await`/`receive` and explicitly awaited intrinsics originate `suspends`.
- **S-59** — Protocol endpoint binding spelling for checked client duality.
- **S-60** — Diagnostic identifier and lease-kind taxonomy for `ATTO-E-SUSPEND-UNDER-LEASE`.
- **S-61** — `define profile ... as ... end` grammar and artifact metadata key for the verified real-time profile.
- **S-62** — Spelling of the blocking/native callable effect and its executor admission contract (candidate `blocking fnc ...`), kept distinct from `suspends`.
- **S-63** — Diagnostic identifiers and result types for `CarrierExhausted`, `BlockingExecutorExhausted`, `LivelockSuspected`, `NonQuiescent` and wait-graph budget exhaustion.

## 14. Evidence boundary

This is a target contract. It reports no compiler, runtime, model-checker or benchmark execution. Merged background contracts ([cooperative deadlock detection v1](cooperative-deadlock-detection-v1.md), [runtime suspension reasons v1](runtime-suspension-reasons-v1.md), [mutex lease v1](mutex-async-lease-and-suspension-v1.md)) describe intended contracts and proof obligations, not parity across backends. Every conformance row remains `NOT_EXECUTED` until an independently authenticated run supplies exact-revision evidence.
