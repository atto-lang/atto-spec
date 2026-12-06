# Logical actors and external activation — proposal v1

**Status:** Draft proposal. This document does not claim that durable actors, process-independent actor identity, checkpointed continuations, or cloud adapters are implemented.

## 1. Problem statement

A suspended process cannot poll a queue, run a mailbox loop, receive an in-process signal, renew a lease, or execute a callback. Therefore a serverless actor whose execution has scaled to zero cannot itself be the pull consumer.

The runtime must separate the logical actor from the process currently executing it. Some live component must observe pending work and arrange activation: a managed event-source integration, an external poller, or a resident runtime control plane. The logical actor remains the owner of its mailbox protocol; the activation component is not the actor's application-level message handler.

## 2. Logical actor model

Proposed conceptual decomposition:

- **Logical identity:** stable actor ID, tenant/namespace, incarnation and schema/program identity.
- **Durable mailbox:** accepted message records, ordering domain, delivery attempts and terminal disposition.
- **Durable state:** application state explicitly admitted to the persistence contract.
- **Continuation descriptor:** compiler-produced resumable program point and live values, only for functions admitted by the durable-suspension profile.
- **Execution:** a temporary process, isolate, thread/task or serverless invocation.
- **Control metadata:** supervision relationship, placement hints, lifecycle, activation epoch and resource budgets.

The actor ID does not identify a process, container, host, Lambda environment or Cloud Run instance. Those are replaceable execution placements.

## 3. Lifecycle

The proposed lifecycle is:

`Created -> Ready -> Running -> Quiescing -> Suspended`

A suspended actor may transition back to `Ready` when work is available and resources are admitted. Failure transitions through supervision/recovery; it must not silently create a second concurrent owner.

Distinguish these states:

- **Task suspension:** execution awaits while the process and in-memory continuation remain resident.
- **Process-idle suspension:** execution is absent but the same process may later be reused; no progress is possible while asleep.
- **Durable suspension:** execution resources are released and the actor can be reconstructed from committed durable state and a compatible continuation descriptor.
- **Stopped:** the logical actor is no longer eligible for ordinary activation.

A runtime must never describe ordinary `await` as durable suspension.

## 4. Activation is external to a suspended actor

Activation is a control-plane operation, not an actor callback. A suspended actor cannot receive the callback that would wake it.

An activation adapter may be:
1. a managed queue-to-function event source (for example, SQS event source mapping);
2. a push subscription invoking an HTTP endpoint;
3. an always-on poller/worker that pulls messages and asks the actor runtime to activate the logical actor; or
4. a scheduler that performs bounded periodic reconciliation.

The queue/registry remains authoritative. Notifications are hints and may be duplicated, coalesced, delayed or lost. On every activation, the runtime rechecks durable mailbox state before deciding the actor is idle.

## 5. Avoiding the lost-wakeup race

The runtime must provide an atomic or linearizable equivalent of **check mailbox + register interest**. A consumer must not observe an empty mailbox, race with an enqueue, and then go to sleep with no future wakeup.

Acceptable designs include:
- a transactional enqueue that records a durable pending-activation bit/outbox event;
- an atomic compare-and-register waiter operation in the mailbox coordinator; or
- periodic reconciliation as a bounded safety net in addition to notifications.

The notification itself is never proof that a message exists, and absence of a notification is never proof that the mailbox is empty.

## 6. Single execution ownership

Only one execution lease may authorize mutation of an actor incarnation at a time. Leases carry a monotonically increasing fencing epoch. Every state commit and mailbox acknowledgement validates the current epoch at the authoritative commit point.

A process whose lease expired must be unable to publish state, acknowledge messages, renew ownership, or commit external receipts. Lease expiry alone is not proof that an old process has stopped; fencing is mandatory.

Actor migration changes placement and epoch, not logical identity. Capability rights are re-evaluated at the destination; migration must not amplify authority.

## 7. Delivery and effects

The baseline durable mailbox profile is at-least-once delivery. The runtime must not claim exactly-once execution merely because a message has an acknowledgement.

Required concepts:
- stable message ID and immutable payload identity;
- bounded visibility/delivery lease with renewal rules;
- ack, retry/release and dead-letter disposition;
- bounded delivery attempts and poison-message policy;
- inbox deduplication for committed message effects;
- idempotency keys for external effects;
- transactional outbox or durable effect-intent records where state and outgoing messages must commit together;
- an explicit uncertain-outcome/reconciliation state for providers whose response is lost after the effect may have happened.

Acknowledge only after the required state/effect receipt is durable. For external systems without transactional participation, document the remaining atomicity gap and require idempotency/reconciliation.

## 8. Checkpointable continuation boundary

Durable suspension must not serialize native stacks, arbitrary pointers, locks, thread-local values, file descriptors or opaque runtime objects.

The compiler should lower admitted async functions to explicit state machines with:
- stable function/program identity;
- versioned continuation schema;
- program counter / logical resume point;
- typed live-value slots;
- explicit cleanup/defer state;
- owned resource descriptors or reacquisition instructions;
- cancellation and deadline state;
- bounded checkpoint size and validation.

Borrowed references, raw pointers, thread-affine resources and non-serializable values must be rejected across durable suspension unless a separately specified stable resource capability exists. Ordinary in-process suspension can retain richer values because it does not cross this persistence boundary.

Restore must validate program compatibility and schema migration before executing guest code. Unknown or incompatible versions fail closed into a recoverable quarantine/migration path; they must not be interpreted using a new layout.

## 9. Resource policy

Activation is subject to explicit budgets: active actors, concurrent turns, CPU, memory, checkpoint bytes, mailbox depth, per-tenant concurrency, cold-start limits and deadlines. Backpressure is applied before unbounded activation.

Multiple queued messages may coalesce into one actor activation and one bounded batch. The runtime must not create one invocation per wake hint. Per-actor message ordering and serialization rules remain observable and backend-independent.

## 10. Non-goals and staged adoption

This proposal does not require every actor to be durable. The default local actor remains an in-process, low-overhead actor.

Suggested profiles:
- **local:** in-memory mailbox and ordinary task suspension;
- **recoverable:** durable mailbox and actor state, restart from a message/turn boundary;
- **checkpointable:** compiler-generated durable continuation descriptors;
- **serverless:** external activation plus bounded ephemeral execution;
- **migratable:** fenced ownership transfer between execution placements.

Support must be reported per target profile. A backend may reject an unsupported profile; it must not silently emulate it with weaker guarantees.

## 11. Relationship to existing work

This contract is complementary to the durable-continuation / uncertain-effect model (PR #543), capability attenuation and epoch fencing during actor migration (PR #556), and Java actor CALL continuation ownership work (atto-source.java PR #1480). Those efforts address important pieces; this proposal defines the missing end-to-end boundary between logical identity, external wakeup, mailbox authority and execution ownership. Integrate rather than duplicate their models.

## 12. Required verification

Before calling a profile supported, require:
1. lost-wakeup race tests across enqueue, waiter registration, suspension and activation;
2. duplicate/coalesced notification tests;
3. two-activator race tests proving at most one current fenced owner;
4. stale-owner rejection for state commit, ack, lease renewal and effect receipt;
5. crash injection before/after state commit, external effect, receipt persistence and ack;
6. mailbox ordering, retry, visibility expiry and dead-letter tests;
7. checkpoint schema compatibility and negative tests for borrowed/opaque live values;
8. resource-budget and activation-storm tests;
9. exact-head compiled guest evidence for each claimed backend/profile.

Bounded model checking can prove finite-state safety properties under explicit assumptions; it does not prove provider correctness, unbounded liveness, or implementation refinement by itself.

## 13. Open design questions

- Which durable storage/transaction boundary is normative for a logical actor?
- Is mailbox partition ordering per actor, per key or provider-defined?
- Which actor state transitions are transactionally coupled to message acknowledgement?
- How are long-running external effects represented when provider outcome is unknown?
- Which continuation schema compatibility guarantees are required across releases?
- How should supervision and restart budgets compose with provider retry policies?

Until these questions are resolved, this document is a proposal, not a stable language guarantee.


## 14. Crash consistency and execution ownership refinement (proposed)

An execution lease identifies an authoritative placement, not a universal serial-receive policy. Preserve the existing actor execution classes and scheduling contracts: concurrent turns within an admitted placement require independently checked state access, turn identities, concurrency budgets and commit semantics. A serial profile additionally limits admitted receives to one. Migration fences every outstanding turn of the retired placement; it does not prove physical retirement merely by changing the epoch.

For a recoverable profile, define the storage transaction boundary explicitly. Acceptance means the mailbox record and its activation obligation are durable together. Settlement means the committed state transition, inbox disposition and any required outgoing intent are durable together, or an independently verified equivalent protocol preserves those invariants. Acknowledgement follows settlement; replay of a settled message must not repeat the committed state transition. A provider acknowledgement is not a substitute for the authoritative local transaction. SQLite is a candidate local implementation, not a distributed lease authority by itself; asynchronous replication does not imply synchronous remote durability or safe multi-writer failover.

A pending activation obligation must survive a crash until a current owner has admitted work or a transaction proves no eligible work remains. Clearing an obligation must be conditional on the observed mailbox revision and ownership epoch. Duplicate hints may be coalesced but must not erase newer obligations. Reconciliation liveness depends on an available coordinator, fair scheduling, durable storage and eventual resource admission; safety alone does not establish a latency bound.

Persist message identity, attempt identity and epoch separately. Do not reuse exhausted generations. External effects require the uncertainty discipline in #543 and fresh authority admission in #572/#556; a checkpoint cannot restore an expired grant. Count queued messages independently of payload bytes, reserve peak checkpoint and migration storage, and release owned reservations exactly once, consistent with #573. An unresolved external effect is not automatically refundable or safe to repeat.

Additional target cases (NOT_EXECUTED): crash after durable enqueue before notification; stale activation-clear racing with enqueue; duplicate wake after settlement; crash after local commit before provider ack; stale placement commit after migration; concurrent turns within one placement; zero-byte mailbox saturation; checkpoint peak-budget rejection; restore under revoked authority; remote replica lag during failover. These are contract targets, not a claim of SQLite, provider, compiler or backend implementation.
