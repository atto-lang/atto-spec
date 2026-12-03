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

## Persistent activation-generation fence (2026-12-03)

Placement ownership epoch, physical activation generation and durable state version are distinct. A trusted placement supervisor enrolls an actor once, then acquires a new nonwrapping actor-wide generation with an atomic compare-and-set on the previous persisted generation. Acquisition is allowed only when no activation is active in the current placement epoch. Retirement is idempotent for the exact epoch/generation but may never retire a replacement. A higher placement epoch invalidates the old activation without resetting the generation counter. A lost acquire receipt must be reconciled against persisted metadata; no implicit takeover or reuse is allowed. Crash recovery requires independently established supervisor authority to retire the failed activation before issuing a replacement.

Once enrolled, the updated provider denies all epoch-only command/timer reads and writes, even while retired and after a placement move. Enforce both epoch and generation in the same storage transaction before durable effects or receipt reconciliation. Discovery metadata is a hint only. Receipt replay under the current generation may return the original committed result without reapplying effects. These are trusted storage APIs; numeric generations do not authenticate a caller and must not become guest capabilities. No old binary or direct SQL writer may access an enrolled database: quiesce and upgrade all writers before enrollment. Do not claim protection against mixed-version writers, a compromised supervisor, storage rollback, or distributed split-brain. Future state/outbox/ack APIs must enforce the same fence; their implementation and scheduler handoff are not covered by this slice.

Bounded model: `node tests/theatre-durable-activation-generation-v1-model.mjs` (60 states, 103 transitions; seven weakened authority rules detected in development V8). Forge #500 adds native storage integration regression for concurrent acquisition, cross-slot authority, retirement, process-kill reconciliation, receipt replay, epoch change and exhaustion. No compiled guest evidence.

## Transactional outbox and mailbox acknowledgement reconciliation (2026-12-03)

An enrolled activation may append bounded outbound effect intents in the same transaction as an inbound command receipt or timer consumption, state-version advance and event batch. The delivery identity is stable across retries and activation replacement: (durable namespace, tenant, actor, slot, first event version, effect ordinal). The host must supply the durable namespace in transport; do not reuse a restored database timeline as a new namespace accidentally. Replay returns the original inbound receipt and cannot append effects. A failed outbox append rolls back the entire turn. The Forge host slice uses at most 16 effects per turn, 64 KiB per effect, 1 MiB per turn, 256 retained outbox rows per slot, and a pending read bound of 16 rows. Acknowledged rows retain their receipt and still count against quota; no unsafe pruning. Full quota rejects effectful turns atomically, while effect-free turns may continue. These are preview limits, not actor-wide or tenant-wide resource accounting.

Read pending effects under the current placement epoch and activation generation. Reading is not a claim or acknowledgement. External receivers must authenticate and deduplicate stable delivery identity, durably record acceptance, and return a canonical authenticated receipt. The current trusted dispatcher verifies that receipt before recording acknowledgement (nonempty, at most 4096 bytes); duplicate identical acknowledgement is idempotent and conflicting receipt fails closed. Stale generation reads, writes and acknowledgements are rejected within the database transaction. External network sends are not fenced by the local database transaction: production requires transport-level authority/idempotency, routing and retry policy. This design provides atomic intent and local durable acknowledgement, not exactly-once network execution.

Inbound command receipt resolution and read-only timer receipt reconciliation validate the committed journal under current authority and never execute a pending turn. This is not an integrated physical mailbox ACK or a production outbox dispatcher. Old binary writers must be quiesced before enrollment. Complete origin-manifest integrity, snapshot timeline binding, outbox retention/compaction and quota policy remain open. Bounded reference model `tests/theatre-durable-outbox-v1-model.mjs`: 40 states, 162 transitions, seven altered-rule witnesses in development V8; receiver acceptance is abstract, not an external transport test.

## Aggregate quotas and retained replay safety (2026-12-03)

The Forge host preview checks retained row quotas for commands (4096/65536 actor/tenant), journal events (16384/262144), timers (1024/65536) and outbox effects (1024/65536). Existing per-slot and payload limits remain. All slots and terminal records count. New additions require actor and tenant allowance in the same serialized write transaction as durable insertion; duplicate reconciliation and acknowledgement updates do not allocate new row allowance. Outbox capacity failure rolls back the entire turn, and command/event capacity may reject even an effect-free turn. No automatic eviction, including acknowledged effects and cancelled or consumed timers. These fixed preview counts are not a physical byte limit, global database quota, metadata quota, throughput guarantee or multi-provider distributed quota. The helper uses bounded index-prefix counts, not an independently committed reservation ledger; large tenants may require a separately verified persistent counter design. Older over-limit data remains readable and replayable, but new additions are refused. All writers must run the upgraded provider before this guarantee applies.

Retention and compaction require an explicit durable replay horizon and a verified snapshot/journal anchor. Existing arbitrary command and timer IDs cannot safely be forgotten based on wall time, acknowledgement alone, or actor retirement. A future protocol must bind namespace and timeline, a monotonic client or producer sequence, authoritative durable settlement watermark, snapshot integrity and atomic compaction. Requests behind a compacted horizon must return a stable expired/rejected result, never execute again. This change intentionally does not implement deletion or horizon advancement; reaching a retained quota can therefore halt new work. Bounded model development exploration: 369 states, 3165 transitions, five distinct weakened rule classes detected (slot-only quota, missing tenant quota, terminal eviction, duplicate append, nonatomic rejection). Exact helper native test against indexed fixture tables: four GCC/Clang configurations, 47 checks each, not full provider execution.

## Verified snapshot anchors and replay-horizon proposal (2026-12-03)

Forge host snapshot save/load require enrolled current placement epoch and activation generation. One snapshot per tenant/actor/slot, fixed timeline string after first save, nonzero schema, state at most 1 MiB, current-head CAS for a new snapshot. Repeating the saved version is idempotent only for identical schema and state. Load and replacement verify stored digest and the full contiguous journal prefix; no overwrite of an invalid previous snapshot. A snapshot may be older than head, but never ahead of it. The trusted reducer supplies correct state at the stated version; the digest is not proof of reducer correctness, authentication, independently trusted rollback protection or protection from coordinated modification of state and digest. The caller's timeline string is locally pinned per slot, not a globally authenticated database identity. Full-prefix work is limited to 16384 events and 64 MiB of event payload, fail closed above those limits. These limits preclude unbounded history; incremental checkpoints remain a future requirement. Snapshot metadata consumes storage; this preview has no independent snapshot byte/metadata quota.

Canonical SHA-256 framing uses unsigned 64-bit big-endian integers; strings and variable byte arrays are prefixed by their byte lengths. Journal domain field is atto.durable.journal.v1, then tenant, actor, slot, timeline, through-version, followed by ascending version, schema, length and payload for every event 1..through. Snapshot domain field is atto.durable.snapshot.v1, then tenant, actor, slot, timeline, version, schema, the raw 32-byte journal digest and length-prefixed state. Cross-language fixture t/a/s/line, events (1,7,abc) and (2,8,empty), snapshot version 2 schema 1 state 00ff: journal b6bc1137404944cd1dc82fc05a42cbdfe3a596fcedeb4258700689963a9cd521; snapshot 15d4320c911dfc404d38905b1524404edd80d8d9f185dfa29171b97873ad85b9. Native helper uses OpenSSL Crypto; full prefix validation executes on a storage worker, not a scheduler carrier.

A verified journal prefix is not a settlement horizon. Proposed sequenced producer contract: a durable namespace/timeline, actor and producer identity own a strictly monotone contiguous accepted sequence; producer sequence is distinct from event version and must be atomically mapped to its committed receipt/version interval. Duplicates above the persisted settlement horizon reconcile existing receipts; a request at or below it is stably expired and never re-executes. Advancing the horizon needs authenticated producer settlement, verified snapshot coverage of the corresponding event range, settlement of relevant effects, no remaining receipt references and one atomic watermark/deletion transaction. Legacy arbitrary IDs remain retained unless separately migrated with proof. The abstract single-producer model has one event per command, three commands maximum; it is not the implementation of this multi-producer protocol. No persisted settlement watermark, pruning or compaction in this change. Development model: 72 states, 435 transitions, six altered-rule witnesses; exact SHA-256 helper fixture: 26 checks in each of four native configurations.
