# Remote manifest publication obligations

Status: proposed, not mechanically verified. Companion to atto-common-source #524.

- CAS compares an opaque provider version; absence is a distinct precondition.
- Every publication includes a unique operation identity, actor identity, epoch and generation.
- A successful CAS is a linearization point only for the manifest, not for external effects or ownership.
- After an ambiguous response, matching exact bytes including operation identity establishes publication at some prior instant; it does not establish current ownership.
- A different head cannot prove the ambiguous operation never committed: it may have been superseded.
- Never retry against a newly observed version without revalidating ownership and generation.
- Chunk durability precedes publication; reclamation must preserve all reachable and in-flight objects.
- Model two concurrent writers, lost responses, superseding writes, stale epochs, crashes and delayed reads. Require explicit provider consistency assumptions.
- Prove single-writer authority separately, including fencing at external sinks.


## Fork and reclamation proof obligations (proposed)

The local host-only prototype in atto-common-source #524 uses an inactive child seed, epoch 0. This is not a distributed authority token.

- Fork linearization: source generation/epoch and its manifest validate in the same atomic authority action as insertion of an absent child identity; no existing child may be overwritten.
- Child activation requires a distinct acquisition; seed creation does not copy the parent epoch, inbox/outbox, capability grants, or external effects. State codecs must establish forkability, not merely byte validity. A trusted host callback is not a compiler proof.
- Immutable chunks may be shared; updating either manifest must not modify bytes reachable by the other. Generation and authority are actor-scoped.
- Define protected roots at each operation's linearization point as the union of published manifests (including inactive seeds), retained historical versions, restore/read pins, reserved uploads and in-flight publication/fork references, and replica obligations.
- Reclamation must exclude all protected roots through the actual deletion point, not merely through enumeration. New references to a candidate must either block sweep, invalidate its reservation or wait until a verified re-upload; a stale collector must never delete a newly protected chunk.
- Cancellation, crash, ambiguous write and lease expiry cannot release an upload/read reservation while a late operation may still use it. Reconcile uncertainty before retirement. Protect cross-tenant namespaces and never infer a provider ETag is an ownership fence.
- Model interleavings of fork vs source advance, two forks to one child, sweep vs pin, sweep vs publication, abort vs late completion, and collector crash/restart. Require invariants: no referenced chunk is deleted, no duplicate activation authority, and no stale writer/sweeper commits.
- Liveness: once a chunk is truly unreachable, all protection has been safely retired and the retention period elapsed, eventual cleanup is permitted under stated availability assumptions; never trade safety for liveness during partitions.

Committed-root inventory alone is insufficient to prove safe deletion. Physical sweep remains disabled in the prototype. These are proof obligations, not machine-checked results.
