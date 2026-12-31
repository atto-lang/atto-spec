# Atto Fabric — Live fleet admission and placement proof obligations

Status: DRAFT / NOT_EXECUTED. Design extension only; reconcile linked existing work before implementation.

Refine existing deployment receipt, health and fencing models in atto-spec and conformance #1495/#1496. Model first admission of new actor type, staged artifact, authorized tenant, reserved resources, registry publication, activation, migration and retirement. Safety: no dispatch before verified publication; no stale epoch publication; at most one durable writer per identity; no capability escalation on cache hit; no quota overcommit including staged and retained images; no reuse of retired operation identities; no retirement while live leases remain; unrelated actor state unchanged by failed admission. Explore duplicate requests, crash between stage and publish, partition, revocation, stale routing, exhausted quota and lost acknowledgement. Include deliberately weakened controls for each invariant. Liveness conditional on quorum, fair scheduling, compatible resources and bounded failures; no unconditional availability. Model bounded state in TLA+/TLC or existing model framework; distinguish finite checks from proofs and actual guest evidence. No theorem or test result claimed.

Authoring model: OpenAI GPT-6.2 Sol.


Canonical product name: **Atto Fabric**, the distributed network of cooperating Atto Theatres. Theatre, Director and Ensemble retain their existing responsibilities. This naming change introduces no new execution semantics.
