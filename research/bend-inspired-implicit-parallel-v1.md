# RFC: Bend-inspired implicit data parallelism and deterministic GPU offload v1

**Status: RESEARCH / PROPOSED (2026-12-11).** Design direction requested by the repository owner. This is not ratified grammar, compiler lowering, runtime support or device evidence. Every executable gate in this document is **NOT_EXECUTED**. Candidate spellings are pinned only so the companion conformance registry can name the same shapes consistently.

Companion registry: [atto-platform-conformance `contracts/bend-implicit-parallel-v1.json`](https://github.com/atto-lang/atto-platform-conformance/blob/main/contracts/bend-implicit-parallel-v1.json) ([draft PR #1855](https://github.com/atto-lang/atto-platform-conformance/pull/1855), host-only reference checks). That registry does not execute a compiler or a GPU.

## 1. Motivation

[Bend](https://github.com/HigherOrderCO/Bend) demonstrates a useful separation of concerns that AttoLang does not yet offer:

- **No threads, locks or kernels in source.** A pure divide-and-conquer program is split into independent calls and joined back; the runtime spreads those calls across available cores and, with `!`/device placement, across GPU lanes.
- **One source, several execution targets.** Bend targets C, JavaScript, CUDA and Metal from the same functional program, with the GPU path presented as an execution choice rather than a second program.
- **Purity and linearity make races avoidable.** Bend values are affine/immutable, so parallel evaluation does not introduce shared mutable state by construction.
- **A runtime-level parallel substrate.** HVM2 evaluates interaction combinators with lock-free reduction, which is the basis for its automatic parallelism and memory unification claims.

The transferable lesson is not "adopt HVM2". It is that **data parallelism should be a property of pure code and its ownership/effect facts, not a separate thread API**. AttoLang already has strong actor isolation, deterministic actor execution, checked ownership, typed effects and real-time/AOT constraints. Those are exactly the facts needed to make implicit parallelism sound. What is missing is a portable, deterministic *intra-turn* pure data-parallel contract and a defined lowering path to both SIMD CPUs and the existing GPU kernel infrastructure.

This RFC proposes that surface and its acceptance gates. It deliberately does **not** propose replacing actors, adopting interaction combinators as the canonical runtime, or importing Bend's numeric model or lazy graph semantics.

## 2. What to adopt, adapt and reject

| Bend idea | AttoLang disposition |
| --- | --- |
| Implicit parallelism over pure divide-and-conquer calls | **Adopt as a target.** Add structured fork/join and implicit reduction without exposing threads or locks. |
| Same source on CPU and GPU | **Adopt selectively.** Only statically eligible pure kernels may be device-placed; everything else rejects or stays on the explicit CPU path. |
| Affine/immutable values prevent races | **Adapt.** AttoLang ownership, borrow and effect rules decide eligibility; no new global immutability rule. |
| Runtime work-stealing and reduction trees | **Adapt.** CPU lowering may use work-stealing; deterministic result and failure order are contractual. |
| HVM2 interaction-combinator runtime | **Reject as canonical.** AOT, zero-GC, real-time and actor-generation guarantees remain authoritative. A research-only backend may be explored separately without changing source semantics. |
| 24-bit machine integers and F32-only numeric model | **Reject.** [Numerical semantics v1](../language/numeric-semantics-v1.md) remains authoritative; GPU profiles declare their own supported types and rounding. |
| Lazy graph reduction as the execution model | **Reject as required semantics.** AttoLang evaluation order and effects remain as specified; this RFC adds no laziness. |
| GPU as the default execution venue | **Reject.** Placement is explicit or policy-driven, bounded and fail-closed; ambiguous operations never silently replay on CPU. |

## 3. Relationship to existing AttoLang contracts

This is additive work; it supersedes no existing contract.

- [Heterogeneous actor batching, placement and migration](../architecture/gpu-actor-batching-placement-v1.md) covers batching *actor turns* and device placement at the actor boundary. This RFC covers parallelism *inside one pure turn* before any actor batching decision.
- [GPU actor backend acceptance](../architecture/gpu-actor-backend-acceptance-v1.md) defines F0/F1/R0/R1/R2/G0/G1 evidence gates. Those gates continue to apply to any device path described here.
- [GPU kernels v1](https://github.com/atto-lang/atto-platform-conformance/blob/main/docs/ATTO_GPU_KERNELS_V1.md) and `atto-gpu-kernels-v1` define explicit `compute fnc`/`launch`/device buffers. This RFC's implicit surface must lower to that explicit contract, not invent a second launch ABI.
- [Deep-learning computation v1](../language/deep-learning-computation-v1.md) defines tensors, shapes, autodiff and model APIs. This RFC is general-purpose and does not require the tensor or model layers.
- [Iterator/stream laziness v1](../language/iterator-stream-lazy-v1.md) defines sequential `fold` as a terminal left reduction. That remains the ordered baseline; implicit reduction is a separate, law-checked operation.
- [Cooperation checkpoints v1](../proposals/cooperation-checkpoints-v1.md) requires hard-fuel accounting for untrusted work. Each parallel unit and each device kernel admission must be metered; parallelism must not create an unmetered path around a checkpoint.
- [Deterministic actor execution v1](../proposals/deterministic-actor-execution-v1.md) remains authoritative for actor-visible ordering. This RFC adds deterministic join and failure order for pure parallel regions.
- [Hybrid actor memory v1](../language/hybrid-actor-memory-v1.md) and [actor execution classes](../language/actor-execution-classes-v1.md) describe SIMD and carrier profiles that a CPU lowering must respect.
- [Numerical semantics v1](../language/numeric-semantics-v1.md) already forbids silent reassociation unless it is proven observationally equivalent or separately requested. The float rules in §5.4 follow that clause.

## 4. Candidate source surface

All spellings below are **candidate and non-ratified**. They exist so the companion conformance registry can pin distinct positive and negative shapes. No current parser accepts them.

### 4.1 Structured fork/join

```atto
pub fnc tree_sum(Tree<int> tree): int {
  return par do
    branch left = tree_sum(tree.left);
    branch right = tree_sum(tree.right);
    yield left + right;
  end;
}
```

Contract:

- Each `branch` is evaluated at most once and exactly one `yield` produces the region result.
- Branches are **pure and non-suspending**: no actor send/receive, no await, no host I/O, no `val mut` write, no live mutable borrow, no `critical` section, no unbounded allocation.
- Captures are immutable values or explicitly borrowed read-only views valid for the whole region. A branch may not outlive its region, escape a borrowed view, or retain a device loan after `yield`.
- If two or more branches fail, the reported failure is the one with the lowest source branch index, independent of completion order. Sibling branches are cancelled and their resources released exactly once.
- Region depth and total branch count are bounded by compiler/runtime policy; exceeding the bound is a typed admission failure, not a hang.

### 4.2 Implicit reduction and map

```atto
pub fnc total_score(Sequence<Score> scores): i64 {
  return par reduce 0 over scores with
    |a: i64, b: i64| : i64 -> Integer.checked_add(a, b);
}
```

```atto
pub fnc normalized(Sequence<f32> xs): Sequence<f32> {
  return par map xs with |x: f32| : f32 -> x * x;
}
```

Eligibility is a compiler obligation, not a runtime guess:

1. The input has a statically known finite length or a proved finite bound.
2. The element function is pure and total over the admitted domain (checked arithmetic or a typed failure).
3. A reduction operator supplies an identity and a proof/annotation that it is associative over the element type. Commutativity is required only when the runtime is allowed to choose an arbitrary partition; an ordered tree reduction may preserve pairwise grouping for associative but non-commutative operators.
4. Floating-point operators are **not** implicitly associative. A float reduction defaults to the ordered sequential fold, rejects as non-associative in parallel mode, or requires the explicit approximate mode in §5.4.
5. A non-associative integer operator (for example subtraction) is rejected unless the author explicitly requests `ordered`, which lowers to the existing sequential fold.

Candidate qualifier spellings for the pinned fixtures:

```atto
// Exact sequential grouping; no reassociation.
val exact = par reduce ordered 0.0 over xs with |a: f64, b: f64| : f64 -> a + b;

// Opt-in reassociation with a declared absolute-or-relative tolerance.
val fast = par reduce unordered(tolerance: 1e-12) 0.0 over xs with
  |a: f64, b: f64| : f64 -> a + b;
```

`ordered` and `unordered(...)` are candidate grammar, not existing syntax. A float `par reduce` without a qualifier is an ordered fold, and a plain parallel float reduction that would require reassociation is rejected rather than silently approximated.

The compiler may also parallelize an ordinary pure `map`, `filter` or law-checked `fold` when the same obligations hold. That optimization must not change observable results, failure identity or effects. A `sequential` override must exist for debugging and for real-time profiles.

### 4.3 Placement qualifier

```atto
pub fnc scale(DeviceRead<f32> xs, DeviceWrite<f32> out, f32 alpha): void {
  par on gpu do
    for i in gpu.global_range(out.length) do
      out[i] = alpha * xs[i];
    end
  end;
}
```

`par on gpu` is the candidate spelling for "this eligible region may lower to a device kernel". It reuses the explicit `compute fnc`, `DeviceRead`/`DeviceWrite`, launch-geometry, admit-quota and provider-trust rules from the GPU kernel contract. The implicit surface must not expose raw pointers, per-lane host callbacks, or a second device ABI.

Placement rules:

- `on gpu` is a **requirement**, not a hint. If no admitted device/provider/profile exists, the program fails closed with a stable diagnostic before artifact emission or at admission; it never silently falls back to CPU.
- A policy-driven `auto` placement may choose CPU or GPU only before submission, only when both implementations are admitted, and only with identical observable results. An ambiguous enqueue is never retried elsewhere.
- One operation uses one device unless an explicit multi-device contract is separately admitted. No cross-device pointers, implicit peer copies or implicit unified memory.
- Host supervision and actor carriers must not park while device work completes; completion uses the existing nonparking event path.

## 5. Semantic contract

### 5.1 Purity, ownership and effects

Parallel eligibility is derived from the existing typed effect and ownership facts. A region is inadmissible if it contains, directly or transitively:

- mutable capture or a live write borrow;
- actor messaging, actor spawn, supervision changes or observable mailbox effects;
- host I/O, filesystem, network, clock/random or FFI calls not marked device-safe;
- unbounded allocation, unbounded recursion, or an unbounded loop that lacks a hard meter;
- suspension, await, cancellation unwinding across a branch boundary, or a `critical` section;
- a device loan that escapes the region or overlaps a second writer.

Rejection happens before artifact emission. A backend that cannot prove admissibility must reject, not guess.

### 5.2 Determinism

For the same admitted inputs, options and target profile, the observable result must not depend on worker count, scheduling, chunking, device or completion order.

- Integer results are bitwise identical.
- Ordered float results are bitwise identical to the documented sequential fold.
- Approximate float results are bounded by the declared mode, not claimed bitwise equal.
- Failure identity and cleanup order follow §4.1, not completion order.
- Cancellation may observably truncate work, but it must not publish a partial reduction as success.

### 5.3 Resources, failure and cancellation

- Every work unit, including each GPU lane in an admitted kernel, is covered by the hard-fuel/cancellation contract for untrusted work.
- A region has a checked maximum depth, fan-out, live result bytes and device byte budget. Overflow of any bound is a typed admission failure.
- Cancellation requests are not quiescence. Device memory, queues and leases are released only after a provider-authenticated terminal fence.
- Partial results are not visible to the caller. A failed region returns exactly one typed failure and releases every branch result exactly once.
- Device loss is a cohort fault reported through the existing supervisor/CONTROL path; it is not fabricated as a successful empty reduction.

### 5.4 Numeric policy

| Type / mode | Default parallel reduction | Explicit opt-in |
| --- | --- | --- |
| Checked integers | Allowed when the operator is proved associative and identity is supplied; overflow is a typed failure | `ordered` for non-associative or order-sensitive operators |
| Fixed-point / decimal | Allowed only with a documented exactness and rounding contract | Approximate mode where explicitly specified |
| Binary floating point | **Ordered sequential fold only**; implicit reassociation rejected | `unordered` with declared tolerance/error bound, or `ordered_tree` preserving the documented grouping |
| NaN / Inf / signed zero | Follow [numerical semantics v1](../language/numeric-semantics-v1.md); no parallel-mode special cases | Same, with tolerance documented for approximate mode |
| Mixed precision / FMA contraction | Device profile must state contraction and conversion behavior | Fast-math mode must be named and observable in the result contract |

An approximate result must never be reported as parity with the ordered result. Benchmark claims must disclose transfer, compilation, queue, warm-up and reduction-tree costs.

### 5.5 Security and tenancy

- Device buffers are typed, generation-fenced leases. No raw host pointer, cross-tenant pointer or stale-generation buffer is admissible.
- Compatible batching of *parallel regions* may share a launch only within one tenant, isolation domain, kernel identity/version, ABI, layout, numeric mode, device and queue generation. A planner recommendation never grants launch authority.
- Untrusted source cannot enlarge its own fuel, depth, fan-out or device quota through `par`, `reduce`, placement or retry.
- Diagnostics must not leak host pointers, other tenants' device identities or private source.

## 6. Compiler and runtime lowering

Target pipeline, preserving the existing AOT floor:

1. Resolve effects, ownership, purity and numeric mode on ordinary typed HIR.
2. Prove the region admissible; derive identity, associativity evidence and a checked finite bound.
3. Lower to a target-independent **parallel region IR**: branches, reduction tree, placement requirement, bounds, failure policy and deterministic join order.
4. CPU path: work-stealing or bounded fork/join over immutable partitions; optional SIMD specialization must be observationally equivalent to the scalar baseline.
5. GPU path: lower eligible scalar regions through the existing typed kernel and explicit launch contract; precompile kernel variants per declared target/provider; do not generate device code at runtime.
6. AOT emission records which regions were parallelized and their admitted bounds so a build can be audited without trusting a runtime decision.

Hard constraints:

- No mandatory JIT, runtime source compiler, dynamic kernel synthesis or new executable code generation.
- Closed-world monomorphization; unresolved type arguments, unbounded recursion or infinite specialization reject.
- The parallel IR must not be an authority for effects or ownership; it consumes already-verified facts.
- A backend may report `unsupported` for a construct; it may not emulate success sequentially when the source required `on gpu`.

## 7. Acceptance gates

Every gate reports per backend as `passed`, `failed`, `unsupported` or `not_executed`. No gate may be inferred from a documentation-only or host-only check.

| Gate | Required evidence |
| --- | --- |
| P0 — contract/oracle | Host-only registry integrity and independent reference results; no compiler or device claim. This is the only gate the companion draft touches. |
| P1 — CPU compiler guest | Real `.atto` source compiled and executed at worker counts 1/2/8/64 with bitwise-identical integer results, deterministic failure index and cancellation cleanup. |
| P2 — SIMD equivalence | SIMD and scalar lowerings produce identical admitted results; unsupported widths reject or fall back only where policy allows. |
| P3 — GPU admission | Eligible and ineligible corpus compiled; every negative produces a stable diagnostic and no executable artifact. |
| P4 — physical GPU | Compiled scalar reduce/map runs on an identified physical device with provider-attested fence, oracle match and bounded memory; mixed actor/parallel workload preserves actor determinism. |
| P5 — parity and cost | Independently compiled same fixture across claimed backends with compatible numeric policy; published cost comparison includes transfers, compilation, queueing, warm/cold starts and reduction overhead. |

Evidence rules:

- Pin exact source HEAD and tree, compiler digest, fixture blob, target/provider/device identity and exact commands.
- Executed runner steps must be nonzero. `steps=[]`, `null`, skipped or cancelled jobs are **NOT_EXECUTED**.
- A host model, CPU OpenCL, emulator, fake provider or source-only registry cannot satisfy P4.
- Run negative mutations: remove the associativity/identity check, remove the mutable-capture rejection, force CPU fallback, replay an ambiguous enqueue and accept a stale device generation. Each mutation must fail the gate.

## 8. Non-goals

- No HVM2/interaction-combinator runtime, lazy graph reduction, 24-bit integer model or implicit global memory model.
- No new thread, lock, barrier or manual kernel API in source; explicit GPU work remains governed by the existing kernel contract.
- No automatic GPU placement for arbitrary effects, unbounded loops, allocations or actor operations.
- No claim that actors become data-parallel lanes or that GPU lanes become actors.
- No performance or CUDA-parity claim in this RFC.

## 9. Open questions

1. Is `par do ... branch ... yield ... end` the right minimal surface, or should AttoLang expose only implicit `map`/`reduce` eligibility and a `fork`/`join` library form?
2. Should associativity/identity be author-annotated, compiler-proved, or both (annotation plus a checked proof obligation)? How does that interact with the verified-core contracts?
3. Which float approximate mode, if any, is acceptable for real-time and financial profiles?
4. How should nested parallel regions share a tenant's fuel, carrier leases and device quotas without starvation?
5. Can CPU work-stealing remain deterministic in failure identity and telemetry while still allowing work stealing?
6. Should a research-only HVM2-compatible backend ever be admitted as a non-canonical target, and what would it be allowed to claim?

## 10. Provenance and references

- Bend project and guide: <https://github.com/HigherOrderCO/Bend>, <https://bend-lang.com>
- Bend runtime paper: *BendRT: A Parallel Runtime for CPUs and GPUs* (linked from the Bend repository).
- Bend limitations considered here: balanced-call parallelism, one GPU per program, restricted numeric types, affine values, terminating recursion, and separate CPU/GPU backend differences.
- AttoLang GPU evidence policy: [GPU kernels v1](https://github.com/atto-lang/atto-platform-conformance/blob/main/docs/ATTO_GPU_KERNELS_V1.md) and [GPU actor acceptance](../architecture/gpu-actor-backend-acceptance-v1.md).

This RFC is a direction, not a commitment. Normative adoption requires a separate reviewed grammar/type/effect amendment and executed cross-backend evidence.
