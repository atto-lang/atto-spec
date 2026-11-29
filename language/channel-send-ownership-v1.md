# Channel send ownership and directional symmetry (v1)

Status: owner-approved design direction; compiler and runtime conformance pending. Extends [directional I/O](io-direction-shorthand-v1.md), [unary receive](unary-read-expression-v1.md) and [ownership](../spec/04-ownership-and-memory.md). Does not alter endpoint-specific outcome types, numeric shifts, or select mode semantics.

## Single-value sends

For a statically resolved writable endpoint, `x >> ch` and `ch << x` are equivalent sends of one payload. The former is a new explicitly typed value-first alias, not a continuous pipe. `readable >> val item`, `val item << readable` and `val item = << readable` remain receives. Resolve endpoint-to-endpoint forms under the separate endpoint-piping contract; reject ambiguous dual-role operands rather than guess. Preserve existing numeric shifts and generic closers. Evaluate operands once, in their written left-to-right order; equivalence means same send and ownership operation, not permission to reorder side effects. No arbitrary user-defined operator dispatch.

Both send directions accept:
- `x`: non-consuming; scalar/Copy-compatible value copy, static immutable data with valid storage lifetime, or retain an already-authorized frozen shared handle. Do not infer an exclusive move, deep clone or unique-to-shared conversion.
- `take! x`: explicit exclusive transfer; reject non-owning places, active conflicting loans, nontransferable domains, or uses of the consumed place. A compile-time static constant is not a uniquely owned allocation to move; ordinary value-send suffices.
- `copy! x`: independent outer slots with only proven transitively read-only retained identities; do not implicitly deep-clone or make aliases writable.
- `copy!! x`: explicit independent graph copy, preserving internal alias/cycle topology and checking allocation budgets and ownership.
- `share! x`: convert a unique writable graph into frozen shared ownership only when transitive alias/domain proof holds; invalidate old writable authority. Retaining an already-frozen handle does not consume that handle. Use `val shared = share! x` to retain an explicit reusable handle.
- `borrow! x` / `borrow! mut x`: reject on ordinary queued channels. A future dedicated scoped-loan endpoint may admit these only with an independently proven nonescape and lifetime/acknowledgment contract; rendezvous alone is insufficient.

Example (assuming a compatible string writable endpoint and checked outcome handled by the enclosing context):
```atto
const string x = "foo";
x >> chy;
chy << x;
// x remains usable
```
For an ordinary unique runtime buffer use `take! buffer >> chy` or `chy << take! buffer`, or explicitly choose copy/share. An unqualified non-Copy unique graph is a compile-time ownership error. All operations must independently satisfy the endpoint payload predicate, isolation and serialization rules. Neither share nor copy launders an inadmissible capability.

## Admission, cancellation and failure

Distinguish source-place consumption from channel admission. Evaluate an explicit take once: the source place becomes unavailable and its ownership enters a pending send/operation-owned escrow. Only one successful admission transfers escrow into the queue or rendezvous receiver. On a precommit rejection, cancellation, timeout or close, recover the original owned payload through the existing typed failure contract (or defined owner-teardown disposal if no surviving claimant); never silently resurrect the moved variable. A recoverable immediate probe must preserve Full/Closed original payload identity. For select, losing guards must not commit a move: reserve the place while selecting and consume it only if the arm wins; reject ambiguous simultaneous reservations or unsafe operand effects. No success-before-admission, postcommit rollback, duplicate disposal or stale-generation completion. Preserve ordinary checked outcomes and report unsupported recovery semantics rather than silently drop a move-only payload.

## Borrow checker and lowering

Use one checked send IR with explicit payload action, operand evaluation order, endpoint witness, ownership domain, effect set and result. Distinguish source loans, reservation, move escrow, queue ownership, receive ownership, recovery and destruction. Reject ordinary call-style temporary loan inference for queued payloads. Track all aliases, partial moves, overlapping borrows, branch joins, loop reentry, exception/cancellation paths, critical state and suspend boundaries. Do not capture physical stack pointers; pending payload belongs to owner-scoped logical storage. Do not publish stack-backed or foreign-arena references unless a valid lifetime/domain proof or explicit allowed copy/transfer makes them safe.

## AOT and zero-GC requirements

Static immutable strings may reuse valid static backing; scalar/descriptor copies may be inline. No mandatory boxing, tracing GC, deep copy or allocation for immediately admitted scalar/static values. Shared handles may use proven deterministic reclamation (including bounded refcount/arena policies); no implicit mutable sharing, cross-domain pointer portability or process-heap fallback. Charge pending frames and owned storage to the contextual allocator, reclaim exactly once. Separate host-runtime GC from guest-owned memory evidence. Cross-worker/native/tenant sharing is profile-specific, not guaranteed by syntax.

## Required evidence

Run typed AST/IR equivalence, positive and negative compiled guest tests, allocation counters and bounded admission/cancellation models (including deliberately unsafe counterexamples). Test static string remains usable, explicit move use-after-move, failure identity recovery, share/freeze alias safety, copy depth, ordinary borrowed payload rejection, active-loan rejection, select loser, stale incarnation, and direction/shift disambiguation. Each backend must provide exact-head executed evidence or explicit unsupported status; model results alone are not compiler proof.
