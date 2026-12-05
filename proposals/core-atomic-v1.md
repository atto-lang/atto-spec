# Core atomic operations v1 — proposal

Status: proposed; no compiler or target is certified by this document.

## Layering
Allocation-free scalar atomics and ordering types belong in core.sync.atomic. Heap ownership (Arc, owning atomic references, heap-backed Left-Right) belongs in alloc; scheduler-aware waiting and OS integration belong in std. Caller-provided fixed replica storage can be a later core abstraction. No mandatory allocator, thread library or implicit lock fallback in core.

## First portable subset
Atomic<T> is a non-copyable, naturally aligned cell whose scalar contents may be accessed through shared atomic operations. Start with bool and fixed-width signed/unsigned integers; support is explicitly target-dependent by width and operation. No arbitrary aggregate, raw pointer, offset or reference admission until alignment, provenance, address-space, reclamation and lifetime rules exist. Moving a published cell requires exclusive ownership and quiescence. Do not permit conflicting non-atomic accesses, reinterpretation, escape of actor-owned state, or cross-domain publication without explicit authority.

Operations: load, store, exchange, compare_exchange, compare_exchange_weak; integer fetch_add/sub/and/or/xor. Integer RMW arithmetic wraps at the declared width, independently of ordinary checked arithmetic. Strong CAS returns the observed old value and whether exchange occurred; on failure no write occurs. Weak CAS may additionally fail spuriously, and is never promised to make progress on retry. Bool excludes arithmetic operations. No source syntax is ratified by this proposal.

## Memory-order admission
Default SeqCst for every operation (both success and failure for default CAS). Explicit CAS success order requires an explicit valid failure order or a separately specified safe default; do not silently strengthen the failure order beyond success.

| Operation | Allowed orders |
|---|---|
| load | Relaxed, Acquire, SeqCst |
| store | Relaxed, Release, SeqCst |
| exchange and integer RMW | Relaxed, Acquire, Release, AcqRel, SeqCst |
| fence | Acquire, Release, AcqRel, SeqCst |

| CAS success | Allowed failure |
|---|---|
| Relaxed | Relaxed |
| Acquire | Relaxed, Acquire |
| Release | Relaxed |
| AcqRel | Relaxed, Acquire |
| SeqCst | Relaxed, Acquire, SeqCst |

Unknown orders and illegal combinations must be rejected; no silent weakening. Acquire/release synchronization needs the appropriate reads-from relationship; an acquire and release on distinct cells do not by themselves establish a synchronizes-with edge. SC operations participate in the specified global SC order. This table is admission only, not a complete formal memory model. Weaker operations may be lowered to stronger operations only if all source guarantees and progress constraints are preserved; standalone fences require separate qualification.

## Capability and progress
Target profiles distinguish supported, lock-free, and wait-free; do not infer one from another. Required lock-free operations fail closed on unsupported targets; no silent mutex fallback or hard-real-time guarantee. JS and Wasm shared-memory support depends on host configuration and target features. Native pointers are not portable JS references. Atomic wait/notify and scheduler cancellation need a separate contract; blocking a carrier is not actor suspension.

## Qualification plan
All guest profiles NOT_EXECUTED: Java, LLVM, JS, Wasm, .NET, Rust, Forge, Cranelift, HDL, embedded. Require independent emitted-code tests for legal and illegal orders, width and overflow, CAS success/failure, publication, and ownership negatives. Add store-buffer, message-passing and IRIW litmus checks against a formal memory model; host-only experiments are not guest evidence. Require exact compiler/tree/fixture identities, meaningful executed steps and runtime capability evidence. Left-Right stays SC until an actual weaker-order refinement is established; see conformance PRs #1289, #1299, #1304, #1309, #1317 and #1320.
