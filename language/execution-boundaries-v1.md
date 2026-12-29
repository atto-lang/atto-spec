# Native threads, logical tasks and actor delivery

Proposed language contract, 2026-12-29. Source grammar and ABI require qualification. A host check using supplied facts cannot certify an AOT guest.

Use actors for independently owned state, tasks for concurrent work and inline tasks for lexical composition. Reserve [std.thread](https://github.com/atto-lang/atto-common-source/issues/466) for exceptional trusted native integration. An actor incarnation has a private heap. Starting a task or switching workers creates no new actor heap and grants no heap access.

## Admission judgments

| Operation | Evidence required |
|---|---|
| Spawn a native thread | Trusted native profile, capability, quota, Send closure and return, proven capture lifetime and safe destruction affinity |
| Share a reference across workers | Sync referent, valid loan and synchronization for interior mutation |
| Independently spawn a task | Explicit take! plus transitive Send or independent Copy + Send, verified scope, cancellation and suspension facts |
| Borrow into a spawned task | Immutable scoped capture with Sync when cross-worker, compiler-bound region and physical descendant quiescence before release |
| Enter sync task | Same logical task, lexical borrowing, no independent future. Check loans at each suspension |
| Deliver a message | Validate actual transfer mode, representation, destination, incarnation, rights, protocol and ownership settlement |

Send authorizes thread movement of a valid owned value. Sync permits shared-reference access across threads and does not imply deep immutability. Neither implies actor delivery. Treat ActorSend as a judgment on a specific representation, transport and destination pending reconciliation with Sendable. Never let a user assertion bypass structural checking. Traverse generic fields, closure environments, indirect calls, drops and FFI adapters. Reject unknown evidence. Do not weaken these checks for a single worker or serial actor.

A synchronized pointer to a private actor allocation fails delivery even when Send and Sync hold. A thread-bound producer may create independent bytes on its owner thread. Verify those bytes and their decoder separately. A shallow copy! confers no new sharing authority. Deep copy!! must reconstruct independent owned storage. Explicit regional sharing requires external lifetime management and compatible readers or an exclusive writer.

Check ordinary private loans at the sender and establish mode-specific entry facts at receive. Verify intra-actor overlapping access separately, including CONTROL versus DATA. Preserve the [task contract](typed-task-payload-sync-v1.md) for cancellation, scoped exceptions, owned result observation and blocking prohibitions. A cancellation request or logical result alone never releases storage.

## Native API and placement

Proposed import is `import Thread from std.thread;`. Operations below describe contracts pending final signature and backend review. All callable declarations and indirect edges preserve execution and effect information.

| Operation | Contract |
|---|---|
| Thread.current() | Read-only opaque generation-safe identity. No join rights or memory authority |
| spawn | Check profile, capability and resource budget before launch. Roll back on failure. Return an affine join right |
| join | Explicit blocking effect, consume the right once, reject self-join and scheduler-carrier blocking. Return completion or panic outcome |
| sleep | Explicit blocking effect. Prefer scheduler timers for tasks |
| affinity and priority | Require separate authority and target support. Never silently downgrade |

No implicit detach. Scope exit joins or transfers outstanding obligations to an authorized reaper. Hold quota until physical return. ThreadLocal follows an OS thread, TaskLocal a logical continuation, ActorLocal an incarnation and tenant state its TenantVM incarnation. A serial actor may migrate. A hungry actor requests dedicated runtime placement within policy. Pin thread-bound state through final destruction or reject migration.

**TenantVM guests cannot create, control, join or obtain native thread handles.** Deny guest std.thread bindings including physical introspection. Enforce through direct and transitive imports, callbacks, FFI, generated adapters, dynamic loading and host dispatch. Unknown effects fail admission. A host may schedule authorized guest work on multiple workers under the execution profile. The [single-threaded profile](runtime-threading-mode-v1.md) additionally limits execution. Trusted actors outside TenantVMs do not acquire native authority implicitly.

## Upgrade, proof reuse and acceptance

A trusted parent or root stages an exact compatible image and closes new admission. Track outstanding DATA and method invocations, parks, child jobs, callbacks, host threads and destructors. Register references before dispatch. A full ledger rejects dispatch. Confirm physical returns exactly once. Failed cleanup retains its debt. Stop overrides abort. Publish generation and image under one owner transaction. A local drain cannot release a shared image held by another instance. Preserve the [supervisor operation protocol](../proposals/actor-ownership-and-supervisor-upgrades-v1.md).

Include profile, reachable effects, affinity, capture mode, transfer mode, destination assumptions, compiler version, target and dependency identities in relevant proof inputs. Changing only a private receiver body may reuse unrelated sender proofs. Changing copy to move must recheck post-send uses even for identical bytes. Compare incremental and clean admission, diagnostics and artifacts.

Qualification requires positive and negative compiled guests, actual dispatch observations and fresh per-backend evidence. Cover indirect native calls in TenantVMs, denied spawn with zero launched workers, scoped captures surviving cancellation, hidden private aliases in cyclic captures, stale wakes, exhausted quotas, late callbacks and failed rollback. Run concurrent and serial actors under both worker profiles. Report unsupported native targets separately from failures and unexecuted cases.
