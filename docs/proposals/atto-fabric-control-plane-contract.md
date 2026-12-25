# Atto Fabric — P0 control-plane interface contract

Draft extension to #1069, #1060/#1061 and the existing Theatre routing and deployment contracts. Proposed API names are not accepted grammar. Status: NOT_EXECUTED.

## Typed operations
| Operation | Input | Outcome |
|---|---|---|
| join | FabricId, TheatreId, authenticated credential, incarnation, operation ID | MembershipReceipt or typed rejection |
| renew | MembershipReceipt, monotonic sequence | refreshed lease or stale/revoked rejection |
| resolve | tenant-scoped ActorId, protocol fingerprint | RouteReceipt or unavailable/incompatible |
| reserve | resource vector, placement constraints, authority epoch | bounded reservation or unsatisfiable |
| stage | signed AOT manifest, reservation, operation ID | verified stage receipt or rejection |
| activate | stage receipt, expected registry revision | activation receipt or conflict |
| migrate | ActorId, expected owner epoch, destination reservation | fenced migration receipt or uncertain outcome |

Membership is not ownership. Failure suspicion does not authorize a new durable writer. Quorum-backed authority issues monotonically increasing epochs; old owners must be fenced at the storage and dispatch boundaries. IDs are tenant scoped and never reused while stale references can exist. Route receipts bind protocol and owner epoch; stale routes may refresh but must not silently replay non-idempotent messages.

## Incremental control plane
Immutable versioned input snapshots feed pure derived placement/routing/health views. Publish derived revisions with their input frontier; do not treat cached desired state as authority. Reconciliation effects use operation IDs and CAS against current authority. Bound graph/cache memory, invalidation queues and retained revisions. Compare incremental outputs against full recomputation for identical snapshots; test deletion, partition, replay and reordered updates.

## Admission
Canonical signed manifest binds source and dependency digests, target ABI, actor protocol, state schema, capability ceiling and resource budget. Verify before executable mapping; cache hit grants no authority. Reserve old/new images during upgrades. Publish only after staging and validation; reject stale epoch and revoked capabilities. No interpreter fallback. Preserve stackless continuations and deterministic reclamation.

## Implementation gates
Implement control-plane policy as Atto actors; native adapters only for transport, storage, cryptography and executable loading. Existing Director owns local lifecycle. Fabric coordinates cross-Theatre placement without assuming a Theatre equals a machine. Require explicit deadline, cancellation, backpressure and uncertain-outcome semantics. Three real machines, unchanged host PIDs, newly AOT-built actor absent from initial images, migration and partition negative controls. No proof or runtime execution claimed.

AI author: OpenAI GPT-6.2 Sol.
