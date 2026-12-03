# Theatre durable services v1 (draft)
    
Additive to [keyed placement v1](theater-keyed-placement-v1.md), spec #439, virtual identity #158, persistence #63 and event sourcing #65; composition #319 remains separate. Cloudflare Durable Objects is a design reference, not a dependency. Keep production implementation in existing atto-source.* repositories. No new keywords, syntax reservations, duplicate registry or scheduler.

## API surface (proposed library vocabulary, not accepted grammar)

- std.theatre.ensemble.keyed: lookup typed logical designation by OAID v1; resolve/inspect must not activate; invoke may activate subject to authorization and capacity.
- std.theatre.persistence: typed state, snapshots, actor-scoped KV/SQL/log, inbox/outbox, operation outcomes; optional local SQLite provider, no default cross-node durability claim. Preserve persistent custom hooks versus runtime-managed durable mode; provider capability negotiation fails closed.
- std.theatre.events: schedule_at, schedule_after, cancel, inspect_timer; persistent timer IDs, explicit results; recurring/cron and missed-tick policies are deferred to v2.
- std.theatre.cluster: placement policy with advisory locality versus mandatory residency, fail closed if required placement is unavailable.
- std.theatre.deployment: versioned state codecs, transactional migration, rollback policy and compatibility checks.
- std.theatre.telemetry: bounded authorized nonactivating inspection, redacted state and receipts.
- External gateway: application-defined HTTP, WebSocket, SSE and typed RPC endpoints, generated schemas/clients only for explicitly exposed interfaces. No direct public object URL or storage access. Identity is not authority; separate authenticated invoke, inspect, and control permissions; nonactivation on denied requests. No public CONTROL channel.

## Durable turn and recovery

Reuse OAID v1 canonical identity and epoch/generation fencing of #439. Acknowledgement distinguishes rejected, admitted, committed, unknown outcome; stable authenticated operation ID binds request semantics and outcome. Transactional inbox + state + outbox + result commit before releasing a success or durable outgoing event; same-ID retry returns the recorded result without reapplying state. Arbitrary external effects remain at-least-once/unknown unless the receiving system participates in deduplication or a transaction. Never promise exactly-once transport. Fence at the authoritative storage/effect sink, not just the directory. Enforce per-actor/tenant limits for durable state, pending work, message bytes, timers, result retention and recovery time. Fail closed on required authority/provider loss; do not block scheduler threads.

## One-shot durable timer (initial executable model scope)

Each timer is a stable logical ID scoped to actor and tenant, bound to immutable due time and payload. Creation and cancellation are durable operations. Reusing an ID with different semantics is a conflict; no reuse until the declared retention policy makes it safe. A durable record moves Scheduled -> Queued -> Consumed, or Scheduled -> Cancelled. Cancellation races with queue admission: cancellation succeeds only before durable enqueue; otherwise TooLate. The authoritative transaction atomically marks Queued and inserts exactly one logical durable inbox item (bounded capacity); on full queue leave Scheduled, retry with backpressure. Consumption atomically applies the timer handler's committed state and marks Consumed; a failed handler does not settle the item. Crash after enqueue/commit but before notification leaves the record recoverable; duplicate delivery attempts cannot reapply committed actor effects. Old epoch/generation tickets cannot enqueue or consume. No successful timer acceptance before durable creation. Due eligibility uses a trusted nondecreasing time domain; uncertain time must not credit early execution. Cancellation does not erase a committed effect. Timer firing may activate a dormant actor. No scheduler thread per timer. The model fixes due times and represents current authority by epoch; generation, creation dedupe, payload encoding and trusted clocks are separate implementation obligations.

## Passivation and hibernation

Ordinary idle passivation requires no live unsafe borrow, uncommitted transaction, noncheckpointable continuation or unresolved owned resource. Pending durable timers/inbox survive passivation; a reactor may retain live connection state independently, subject to bounded quotas. A socket may survive *idle actor eviction*, not arbitrary host/network failure. Connection metadata is bounded, versioned, recoverable; reconnection/resume semantics explicit. Do not claim general durable continuations or TCP preservation across node failure. Preserve actor non-reentrancy and authenticated CONTROL capacity. Strict durable profile uses fenced restore and activation publication; no shutdown hook required for correctness.

## Conformance targets (all compiled guest NOT_EXECUTED)

| ID | Required behavior |
|---|---|
| DS01 | Typed designation lookup/inspection does not activate |
| DS02 | Concurrent first authorized invocation shares activation |
| DS03 | Private-by-default external interface; denied lookup does not reveal existence |
| DS04 | Public DATA cannot mint CONTROL or direct storage access |
| DS05 | Cross-backend canonical typed request/response codec |
| DS06 | Atomic inbox/state/outbox/result commit and lost-ACK retry |
| DS07 | Fenced stale activation rejects durable write and result replay |
| DS08 | Provider failure or unknown commit never reports success |
| DS09 | Per-actor/tenant quota refusal preserves state |
| DS10 | Schedule persists through passivation/process restart |
| DS11 | Never enqueue before due time; conservative clock rollback |
| DS12 | Cancel-before-enqueue wins; cancel-after-enqueue TooLate |
| DS13 | Queue full does not consume timer or change state |
| DS14 | Atomic timer enqueue and inbox insertion across crash |
| DS15 | Crash after handler commit before ACK does not reapply effect |
| DS16 | Delayed old-epoch timer ticket rejected |
| DS17 | Multiple logical timers and bounded queue progress under fairness |
| DS18 | Duplicate timer ID same payload replay; different payload conflict |
| DS19 | Passivation refuses live borrow or noncheckpointable continuation |
| DS20 | Dormant actor reactivation by durable timer |
| DS21 | Idle connection hibernation retains live transport; bounded metadata |
| DS22 | Host loss explicitly disconnects or resumes per transport contract |
| DS23 | Mandatory residency unavailable fails closed |
| DS24 | Schema migration preserves committed state, rollback on failure |
| DS25 | Bounded authorized inspection and telemetry without activation |
| DS26 | AOT/zero-GC qualified separately, bounded allocations and no thread per timer |
| DS27 | Recurrence/retry/missed-tick policies (future profile) |
| DS28 | Actual process-kill SQLite recovery and independent backend guest parity |

Backend matrix: java, rs, llvm, forge, wasm, net, cranelift, js, hdl, atto, realtime: NOT_EXECUTED. Record exact commit/tree, test fixture, compiler/target/toolchain, actual executed steps and negative outcomes. Host models are not backend guest receipts. Next: implement the local bounded timer provider first, real crash/transaction tests second, guest lowering and parity third, distributed timers and gateway fourth. No production deployment or migration performed.

## Wake-ticket exhaustion and persisted record validation (2026-12-03 hardening)

A volatile wake hint does not consume or acknowledge durable inbox work. Every newly accepted queued hint and every newly accepted dirty in-flight hint reserves one future nonwrapping ticket. Let issued + reserved <= maximum, where reserved equals queued plus dirty in-flight entries. Dequeue consumes one reservation and issues one serial; completing a dirty entry transfers its existing reservation to the queue. An unreserved explicit retry may return Exhausted and retire the volatile hint without settling the durable record. The host must stop admission, drain outstanding tickets, quiesce all users, replace the exhausted bridge and rescan durable records; never reuse a live bridge identity. This is a trusted host protocol, not guest authorization or proof of scheduler liveness.

Storage providers must validate original persisted types before coercion. Nonterminal timer records must not contain a partial commit receipt; consumed records require correctly typed bounded receipt fields and version range. Replay additionally checks the referenced journal. Validate the entire selected batch in the same transaction; malformed records cause rollback rather than partial admission. These checks detect inconsistent records, not arbitrary coordinated database tampering, cryptographic authenticity or storage-controller failures.

Independent bounded host model: `node tests/theatre-durable-wake-reservation-v1-model.mjs` (178 states, 498 transitions, five altered-rule witnesses in development V8). Exact-source isolated Forge wake bridge regression: see #500. Actual scheduler/activation generation integration and compiled guest evidence remain NOT_EXECUTED.
