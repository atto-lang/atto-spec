# Theatre transactions v1 — candidate contract

Status: owner-directed design candidate; not implemented or normative until integrated. Extends [Theater v1](atto-theater-v1.md) and [event-sourced actors](event-sourced-actors-v1.md). Reuse existing common-source replication/takeover #285, SQLite ownership #289, deploy-stack.rs #33, and durable signer verification #18/#19; do not establish a competing consensus engine.

## Boundary

Public candidate: std.theatre.transaction.AttoTransaction; no new grammar. Core holds allocation-free identity/outcome/capability types; alloc holds portable plans and protocol state; std owns capability-checked persistence and networking. Production implementation in existing atto-source.* repos. Director recovers durable coordinator obligations; Stage places replicas across failure domains; Ensemble provides discovery, scoped ActorGroup membership and typed topics. Runtime owns authenticated transport and actor identity. Membership, voter authority, subscriptions and transaction participation are separate. Proxy actors forward typed authenticated requests; they are not independent votes.

## Rules

- Local: atomic single durable-store transaction. Replicated: one deterministic command per consensus group. Distributed: all required logical participant groups prepare, then replicated coordinator decides; majority voting inside a group is not a substitute for all-participant preparation.
- Raft first provider, fixed 3/5 voting nodes initially; crash-fault model, no arbitrary unsafe thresholds. Reuse replication contract for elections, log durability, membership and fencing. No silent downgrade on quorum loss.
- SQLite first local provider, WAL/FULL, durable vote/log before acknowledgment, atomic applied-index/state/event/inbox/outbox/receipt writes. No shared network filesystem. Disk failure fails closed. Snapshots retain unresolved obligations.
- Bind canonical tenant, actor logical identity, incarnation authority, immutable participant set, transaction ID, operation ID and payload digest. Conflicting reuse rejects. Durable prepare records survive restart. No unilateral timeout release after prepare; recover authoritative decision. Unknown response is InDoubt, not abort. Commit/abort decisions immutable.
- Strict serializability target: durable logical reservations, conflict checks, all reads respect visibility barrier; no mutable actor borrow across suspension. Distinguish decision durability from completed application. No arbitrary external I/O in replicated reducers; capture nondeterministic inputs in agreed command.
- Ensemble publication is a durable outbox intent, never a vote. V1 conservative publication barrier: all enlisted groups have applied committed effects before transaction-completion topic eligibility. Deduplicate logical effects using durable subscriber identity and event ID, bounded queues, backpressure and replay. External sinks without atomic dedup are at-least-once only. Ordinary lossy pub/sub cannot carry consensus authority. No publication for abort.
- No silent conversion of atomic transaction to saga. Unsupported target profiles fail closed; browser gateways do not imply native TCP or durable voting.
 
## Verification

The accompanying bounded model abstracts durable preparation, authoritative decision, participant application, release and publication, with coordinator crash/recovery. It explores fixed 3/5 participant sets; all durable fields survive simulated crash. Five negative controls: majority instead of all, early apply, early release, early publish, early acknowledgment. It does not prove Raft, real SQLite durability, concurrent isolation, networking, liveness, membership changes, or implementation refinement.

Next gates: actual SQLite crash/reopen and concurrent tests; authenticated proxy replay and fencing; real replicated election/partition tests; compiler borrow/effect diagnostics; strict-serializable histories; per-target native guest traces and negative controls. All targets initially NOT_EXECUTED for guest conformance.

## Competing transactions and takeover reference

A second finite model uses two transactions reading two actors and writing distinct actors. Conservative exclusive logical reservation of the entire read/write set prevents write skew. An actor epoch may rotate independently after durable preparation; recovery of an authorized durable decision is not a new stale actor mutation. All new prepare requests must match current resource epochs. A publication becomes eligible only after application; subscriber event deduplication and its logical effect are one abstract transition. The model explores 830 reachable states and 1,828 transitions, with four counterexamples for weakened reservation, fencing, publication and deduplication. The model counts blocked-read situations but does not model actual read histories, locks, wire authority, storage or multi-actor partial application. This is a bounded reference, not a general strict-serializability or implementation proof. Backend guests must independently execute the same behaviors; no backend qualification is implied.
