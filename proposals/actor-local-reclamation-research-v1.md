# Actor-local heap reclamation: comparative research proposal v1

**Status: EXPLORATORY DRAFT — no adopted policy, implementation, performance claim, or backend qualification.** Owner direction: investigate a built-in collector whose work executes on the carrier that runs the owning actor, with no dedicated collector thread. The eventual optimal design is unknown; a non-tracing design may win. This document is a research plan, not an amendment to existing normative targets.

## 1. Compatibility and scope

[Chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md) currently specifies compiler-emitted drops and no tracing GC. [Sealed AOT / zero-GC](../spec/24-aot-zero-gc-controlled-dynamism.md) explicitly restricts strong cycles. Preserve both unchanged. An experimental tracing profile, if later accepted, must be explicitly selected, incompatible with strict guest-zero-tracing-GC certification, and independently gated. Full AOT and zero tracing are separate properties. No new keywords, public GC APIs, implicit heap placement, ABI changes or default collector selection are proposed.

Build on [allocator-independent actor ownership](allocator-independent-actor-ownership-v1.md), [allocation/isolation orthogonality](actor-allocation-isolation-orthogonality-v1.md), [hybrid actor memory](../language/hybrid-actor-memory-v1.md), [control/actor unmanaged memory](../language/control-and-actor-unmanaged-memory-v1.md) and [runtime control loop](../language/runtime-control-loop-v1.md). Logical actor ownership is distinct from physical backing: pooled allocators, dedicated arenas and zero-payload idle actors all remain valid. Do not force per-actor pages or metadata on actors that do not need tracing. Preserve negotiated locator encoding and out-of-line incarnation/generation checks; no raw cross-actor pointers.

This concerns reclaiming objects inside a live actor, not detecting unreachable actors, mail delivery, supervisor liveness, distributed GC or process/VM isolation. Deterministic cleanup of resources remains outside tracing.

## 2. Research sources and limits

- Filip Pizlo, [Fil's Unbelievable Garbage Collector (FUGC)](https://fil-c.org/fugc): precise nonmoving tracing and efficient bitmap sweep. Its concurrent/parallel design is not the proposed threading model; do not extrapolate its results to a small actor heap.
- [Introducing Riptide (WebKit)](https://webkit.org/blog/7122/): marking and generational techniques; evaluate sticky bits only after basic correctness. Browser workload and concurrency assumptions differ.
- [libpas allocator](https://docs.webkit.org/Deep%20Dive/Libpas/Libpas.html): segregated placement and metadata ideas; compare against existing pooled backing before choosing.
- Pizlo et al., [Schism: Fragmentation-Tolerant Real-Time Garbage Collection](https://hosking.github.io/bibliography/Pizlo%2B2010PLDI.html): fragmentation and real-time design inspiration, not a portable latency guarantee.
- [Erlang process GC](https://www.erlang.org/doc/apps/erts/GarbageCollection.html) and [Pony GC](https://tutorial.ponylang.org/appendices/garbage-collection.html): alternative isolated-heap and actor-local designs, not drop-in equivalents.

The cited techniques are research leads, not independently reproduced measurements. Bitmaps are metadata representations, not a competing algorithm to mark/sweep. SIMD may be slower for tiny heaps and increases target-specific testing. A moving nursery can beat nonmoving size classes for ephemeral objects; precise root tracking and pinning can make it expensive. No claim that one collector will suit all actors.

## 3. Competing candidates (no winner predetermined)

| Candidate | Expected opportunity | Costs / falsification |
|---|---|---|
| Existing deterministic ownership, drops and weak cycle edges | Simple latency/accountability; no tracing | Drop cascades, restrictions on cyclic structures, compiler/runtime complexity |
| Scratch/turn arenas, pools and region retirement | Cheap allocation and bulk reclamation | Retained dead values, region escape restrictions, long-lived graphs |
| Actor-local reference counting with explicit weak links; optional bounded cycle detection as a separate experiment | Prompt release, easy incremental accounting | Per-edge traffic, cycle detection cost, cascade spikes; cycle detection is not strict zero-GC by fiat |
| Nonmoving precise stop-the-actor mark/sweep, scalar bitmaps | Simple tracing baseline; cyclic data and stable addresses | Whole-live-set pauses, fragmentation, metadata and root scanning cost |
| Incremental nonmoving mark/sweep with scalar/SIMD variants | Smaller collection slices, stable locators | Barriers, rescans, floating garbage, debt, scheduler cost; may lose to simple collection |
| Copying/generational nursery with nonmoving pinned/old regions | Fast bump allocation and locality for short-lived values | Root rewrites, copy bandwidth, peak memory, pins, old-to-young barriers, ABI constraints |

Combine strategies only after measuring isolated effects. Treat any copying experiment as a separate representation/admission gate; no existing exposed reference can be silently invalidated. Keep the nontracing baseline as a valid outcome and control group.

## 4. Execution model for any experimental tracing profile

The actor's executing carrier performs collection synchronously at explicit runtime safepoints or as a scheduled maintenance slice of that same actor. Never spawn a dedicated GC worker, background sweeper, or concurrent marker for actor payload. If the actor migrates, transfer collector state and scheduler ownership with the same release/acquire handoff. Idle maintenance, if necessary, must acquire the actor's ordinary execution authority and be charged to it; the control plane cannot scan a foreign heap. No promise that an indefinitely idle actor's garbage disappears without an admitted maintenance turn. Prefer releasing scratch allocations by ordinary ownership, not periodic tracing.

An actor with multiple concurrently running handlers/tasks is not automatically a single mutator. First prototype only for a proven exclusive execution domain (all mutators, including resumed tasks, obey it). Other profiles must either coordinate an explicit local quiescent handshake for every collection slice with all stacks published, use independently proven disjoint subregions, or reject experimental tracing. No unsynchronized scanning merely because two handlers have the same actor ID. No global GC pause is required by this design, but scheduler starvation, allocator locks and host GC can still delay other actors.

Do not add hidden language-level suspension, relax function coloring, park while holding critical loans, or introduce new reentrant user callbacks. Allocation safepoints can consume wall-clock time even without a language suspension. FFI code that cannot publish precise roots and maintain barriers cannot use the profile. Native views and device/async pins protect backing until authenticated completion.

## 5. Smallest viable tracing prototype

Begin with a precise, nonmoving, single-mutator, stop-the-actor baseline using the existing allocator interface and an out-of-line object-start table, allocation bitmap A and mark bitmap M. Mark every valid root, traverse typed initialized pointer fields only, and reclaim A AND NOT M only after successful complete tracing and revalidation of allocation epoch, object identity and lease state. Reclamation may retire rather than immediately reuse a slot; scrub before cross-domain reuse and account physical backing until actually released. No reclaim on incomplete/failed root scan or worklist overflow. Measure scalar bitmap sweep against a simple object-table walk before adding SIMD.

If the baseline is useful, prototype resumable marking and sweeping with persisted phase/cursor and bounded work measured in edges, root slots and bitmap words, not object count alone. Split large arrays and root scans into bounded units. Use a proved insertion barrier or SATB policy, including root mutation, bulk stores, initialization, native writes, and transfer; specify allocation-color and sweep-epoch rules. A Dijkstra-style insertion barrier must shade newly referenced white objects before publishing a black-to-white edge; new allocations treated as black require initialization barriers too. Before sweeping, close root and barrier obligations and validate completion under exclusive authority. Prevent resurrection from untracked roots or stale locators. Reuse new-cycle allocation slots only under an explicit epoch rule. Collector metadata and worst-case worklists are quota-charged; no unbounded recursive traversal.

Precise roots include live registers/stack maps, sealed state, suspended and cancelling frames, closures, in-flight local task results, authorized native handles and pins, escrow and incoming messages according to their ownership state, and old-generation frames during upgrades. Preserve resource-owning values under existing affine/drop rules; initial tracing domain contains only explicitly qualified memory-only data. No arbitrary finalizers, resurrection, weak-reference public semantics or collection of ownership-bearing external resources in the first experiment. Cross-domain frozen shares and transferable objects retain separately governed lifetime obligations. Initially forbid transferring traced graph references; a future bridge needs explicit copy or validated closed-region transfer semantics, not raw reference sharing.

## 6. Scheduling, memory pressure and failure

Track allocation debt and collection work against the actor's normal reduction/time budget. Test allocation-driven work versus fixed turn-boundary work. Collector slices must not silently expand scheduler quantum or reserve unlimited emergency work; budget exhaustion must lead to explicit continued maintenance, admission throttling or the already-specified typed quota/failure path. Never promise allocation success simply because there is unreachable garbage. Bound root scanning, barrier logs, mark queues, sweeping and large-object scanning before making any bounded-work claim. A work budget is not a WCET guarantee.

Charge live, dead-not-yet-reclaimed, pinned, queued, scratch, metadata, fragmentation, retained-pool backing and any temporary copying peak to the appropriate existing actor and tenant/process ledgers. Collector-induced OOM must fail closed without losing live state or partially freeing reachable objects. Actor STOP, panic, cancellation and hot upgrade continue to obey existing physical quiescence, deterministic drops, generation fencing and scrub-before-reuse rules. No collector may bypass an outstanding loan or reclaim another actor's committed transfer. Hard-RT profiles remain nontracing unless a separate owner decision and target-specific proof establish finite live sets, arrival/allocation bounds, prefaulting, fragmentation and WCET.

## 7. Comparative evaluation and decision gate

Pre-register scenarios, workload weights, latency/RSS ceilings, acceptable overhead and stop criteria before collecting results; do not choose thresholds after observing the winner. Use identical guest work, allocator configuration where possible, scheduler, CPU/NUMA configuration, quotas, compiler flags and warmup. Report repetitions, dispersion/confidence intervals, hardware and toolchain. Publish failures, negative results and unreclaimed garbage, not merely favorable averages.

Workloads: idle and short-lived actors (1k/10k/100k and 1m only where feasible); request/response churn; long-lived cyclic graphs and sparse/dense graphs; mostly-live versus mostly-dead data; long-lived actors with large arrays; pinned objects and async frames; concurrent-handler rejection/quiescence; mailbox pressure and transfers; actor migration; STOP/panic/cancel/upgrade; quota saturation and adversarial-but-valid allocation patterns; realistic application traces.

Measure allocation and mutation cost, message throughput, p50/p95/p99/p99.9/max turn latency, sibling tail latency and fairness, per-slice work and time, peak/steady RSS and committed backing, idle metadata, fragmentation, reclaimed bytes per CPU time, reclamation lag, barrier traffic and host collector pauses separately. Count allocation failures and missed deadlines. Compare scalar against SIMD on realistic page sizes. Do not substitute a heap microbenchmark for end-to-end actor results.

Decision options: retain existing drops/arenas only; use a restricted opt-in tracing profile; adopt different collectors per target/workload class; or abandon the prototype. No default changes unless independently replicated results, semantics, maintenance cost and operational complexity justify them. Even a winning prototype may not be appropriate for embedded, HDL, hard-RT or tiny actors.

## 8. Verification plan (all NOT_EXECUTED)

Model the sequential phase machine and reachability oracle first; then model interleaved mutation/GC slices, root publication, ownership handoffs, migration, transfer, quiescence and bounded accounting. State assumptions explicitly. Model-check no reachable or pinned object freed, no double free/ABA, no foreign heap access, no collection while a foreign mutator has authority, no quota overflow, and no missed roots under the chosen barrier. Test negative model mutations (missing write barrier, dropped suspended root, stale allocation epoch, premature sweep, invalid handoff) to establish that the oracle catches defects. Prove liveness only under stated progress and allocation/headroom assumptions; allocation may outrun available collector work. Bounded model checking alone is not a proof of the production implementation.

Prototype in a small Rust/native reference library, with generated deterministic graph traces and differential checks against reachability recomputation after every completed cycle. Run sanitizer/Miri/fuzz tests as applicable, then link a real compiled Atto guest on one native backend before expanding. Test root maps across optimization/AOT levels, explicit diagnostics/no-artifact cases for incompatible profiles, FFI and concurrent-handler combinations, and runtime quota failure behavior. Require actual executed positive and negative guest cases for each backend. LLVM/Forge/Cranelift/Rust are candidates, not qualified; WASM linear-memory and Java/.NET/JS host collectors need separate reporting, and HDL/embedded may be unsupported. No silent profile fallback.

Record exact commit/tree, fixture and artifact hashes, compiler/toolchain, actual executed steps and outcomes; distinguish HOST_ONLY, NOT_EXECUTED, UNSUPPORTED, FAILED and guest PASS. Measure host GC independently. Do not call a tracing-enabled actor guest-zero-GC; do not call absence of a collector thread hard real time.

## 9. Related work and next decision

Existing allocator-independent proposals remain complementary and nontracing. Related tracking: [Java heap comparison #90](https://github.com/atto-lang/atto-source.java/issues/90), [Java bounded actor GC #433](https://github.com/atto-lang/atto-source.java/issues/433), [legacy Java #2678](https://github.com/ores-truffle-oreslang/oreslang-source.java/issues/2678), [conformance #549](https://github.com/atto-lang/atto-platform-conformance/issues/549), [LLVM zero-tracing #90](https://github.com/atto-lang/atto-source.llvm/issues/90). Do not duplicate backend work; reconcile these trackers before implementation. The current research PR is documentation only and provides no evidence of code execution, formal verification or performance.

First owner decision: whether the opt-in research profile is worth prototyping at all. If yes, agree on workload and failure budgets, build the simple baseline first, compare honestly with existing ownership/pools, and stop or change course if tracing loses. No irreversible language or runtime commitment is justified by this proposal.


## 10. First bounded model and experiment sequencing (2026-12-13)

The [host-only reachability model](../research/actor-reclamation-oracle-v1.mjs) runs with `node research/actor-reclamation-oracle-v1.mjs`. Node v22.16.0 locally executed all 33,561 valid three-slot graph / allocation / root / pin configurations, comparing bitmap worklist marking against independent fixed-point closure. The deliberately omitted-pin mutant differs from the oracle in 9,206 configurations; dedicated reachable/unreachable cycle and reachable-invalid-edge checks also pass. Tested model blob: `a2e36c986c7902d18081918cb9109577299a1670`. This is HOST_MODEL_ONLY; the uploaded model blob matches the tested blob. No GitHub Actions execution, compiler integration, production allocator, mutator interleaving, lifetime proof, benchmark or guest execution is implied. Section 8's proposed runtime and formal admission gates remain NOT_EXECUTED.

### Stage 0 — agree on the semantics of the comparison

Compare equivalent observable guest behavior; do not compare an arena that retains garbage until reset against a collector that must reclaim immediately without reporting the different reclamation-lag contract. Report both retained memory and CPU cost. For strong cyclic graphs, an ownership-only implementation may require weak edges, an explicit graph owner or a bounded region; compare implementations that satisfy the same application requirements, label incompatible cases separately, and include the engineering cost of the alternative representation. No artificially disabled optimizations in the nontracing baseline.

### Stage 1 — native harness, no default change

Use a small Rust harness with no new production dependency. First compare the existing ownership/pool baseline, an arena reset baseline, and reference counting for acyclic workloads, then scalar nonmoving tracing. Use the same deterministic trace and observable checksums; measure total work including constructors, destructor cascades, root publication, allocation, sweep, scrub, quota checks and retained backing. Include root-free cycles, mostly-live graphs, short-lived trees, large arrays, memory pressure and idle actors with no heap allocation. Distinguish logical live bytes, committed bytes and process RSS; report host allocations made by the harness separately. No microbenchmark can establish scheduler fairness.

### Stage 2 — native scheduler integration, conditional on Stage 1

Only if an identifiable workload benefits sufficiently, implement one experimental exclusive-carrier profile behind an opt-in feature with no default change. Extend the model to cover root and edge mutations, epoch changes, safepoint ownership, suspension/cancellation and pin retirement before trying incremental collection. Benchmark identical actor mixes on one and multiple worker threads; record sibling tail latency and maintenance debt, including a heavy allocating actor competing with low-allocation actors. All scheduling work must be charged even when allocation is retried or an actor is idle. No hidden fallback to a dedicated GC thread. Compare a scalar collector to SIMD only after profiling shows sweep is material.

### Stage 3 — decision, not automatic rollout

Publish workload-specific distributions and uncertainty, actual failure modes, total engineering/maintenance overhead and independently reproduced target results. Agree on numerical ceilings and minimum useful effect sizes before timing runs; no arbitrary speedup promised here. A result that favors ownership/arenas, differs by workload, or is inconclusive is valid. Reject or narrow tracing if it cannot satisfy memory quotas, root correctness, sibling fairness or current ownership contracts. Keep the research draft unratified while these decisions and independent evidence are missing. Full AOT, guest zero tracing, process zero GC and hard real time remain separately qualified.


## 11. Incremental marking research evidence (2026-12-13)

[Insertion-barrier host model](../research/actor-incremental-mark-model-v1.mjs): `node research/actor-incremental-mark-model-v1.mjs` executed locally on Node v22.16.0. Blob `243b0360bfdb8e8ff6ad34b9c92557ca40ae4fce` was verified against the uploaded file. The finite two-slot state graph contains 1,232 unique states and 9,632 generated transitions; 336 states permit a terminal mark decision. No reachable root or pin is unmarked at the terminal decision. 80 terminal states contain floating garbage, demonstrating that the incremental approach need not immediately reclaim all unreachable objects. Two separately mutated models reject omitted root/pin publication barriers; a directed three-slot witness distinguishes a missing black-to-white edge barrier from correct shading.

**Interpretation: HOST_MODEL_ONLY.** This model assumes fixed allocation, an exclusive mutator/collector lease, valid typed edges, root/pin insertions authorized by a hypothetical registered handle, and no mutation after the actual sweep commitment. It does not model handle provenance, allocation coloring, generations, root discovery, collector metadata failures, concurrent handlers, interleaved sweeping, scheduler handoffs, or liveness under continuing mutation. Root/pin publication is intentionally abstract and must not be used as a permission to resurrect a raw locator. The directed edge witness is not exhaustive coverage of the three-slot transition space. No wall-clock benchmark or production proof; floating garbage counts are state-space counts, not expected workload rates.

### Minimum comparative benchmark protocol (candidate, not yet ratified)

Before running native timing, fix a versioned workload manifest and publish per-workload acceptance budgets for throughput, p99.9/max turn delay, sibling delay, peak committed memory, idle cost and reclamation lag. Start with two populations: persistent state plus turn-scoped acyclic churn, and long-lived mutable graphs with controlled cycle density. Vary live-set size, object size, allocation rate and mutation rate independently. Include zero-allocation actors and a pinned/parked-frame population. A collector that frees more aggressively must not receive credit without reporting the latency and CPU cost; a region baseline must report retained bytes until the next legal reset. Include reference-count cascades, root publication and allocator/bitmap metadata, not just time in the sweep routine.

Use identical observable output and checked quotas; where strong cycles cannot be expressed in a baseline, use a separately disclosed explicit graph-owner/region representation or label the comparison incompatible. Randomize execution order, use repeated independent processes and report compiler flags, CPU, memory pressure, warmup and full per-run measurements. Never rank by operation count alone: a bitmap word scan, a root walk, an atomic counter update and a region reset have different costs. Do not select acceptance thresholds after timing results are known.

Native Rust harness and compiled guest tests remain NOT_EXECUTED. Rust toolchain is not present in the current local environment. Do not replace the planned native benchmark with JavaScript timings or treat the new model as runtime implementation evidence. The draft remains exploratory and the existing nontracing profile is unaffected.


## 12. Slot reuse and lifetime refinement (2026-12-13)

[Bounded slot-reuse model](../research/actor-slot-reuse-model-v1.mjs), exact Git blob `e170836a436491a04310dc3ad5de32c257382f2f`: executed locally with Node v22.16.0. All 11 reachable states and 14 transitions in the correct one-slot/two-generation model satisfy the root/pin retirement and monotonically increasing incarnation invariants. Both negative controls reject: ignoring a pin admits premature reclamation, and generation wrap admits stale identity reuse. At generation exhaustion the slot retires. This is HOST_MODEL_ONLY, not a proof of real allocator generation checks, pin receipts, thread migration, trace/sweep concurrency, or guest memory safety. It assumes sequential exclusive authority and abstracts pins as a Boolean. The actual collector must bind generation, actor incarnation and pin issuance to the allocated object and check every dereference/retirement boundary. No silent changes to current Ref32 encoding.

### Backend admission and existing work

Preserve current deterministic reclamation, physical retirement and zero-tracing contracts. Candidate independent follow-ups: LLVM/Forge native allocation/retirement, Java/.NET managed-host versus actor-payload accounting, Wasm linear-memory bounds and view invalidation, Rust/Cranelift ownership and frame maps, JS host collection qualification, and embedded/HDL explicit unsupported or static-only profiles. Require the same positive and negative guest cases for applicable targets: live/pinned object retention, cyclic unreachable data only in an admitted tracing profile, generation exhaustion, cancellation/STOP quiescence, quota failure, and incompatible-profile rejection with no emitted artifact. No feature manifest or backend PASS is changed by this model.

Relevant current work includes LLVM #2250, Forge #1164 (pooled lease/physical receipt), Java #3509 (clean retirement), .NET #943 (owner completion), and conformance #549. They are complementary to the research baseline, not evidence of tracing support. Sampled exact-head workflow jobs for LLVM #2250, Forge #1164 and .NET #943 returned no job records; classify as NOT_EXECUTED or incomplete admission evidence, not a compiler failure. Other candidates need fresh stepful tests, owner approval and overlap reconciliation before merge. No cross-org source transfer is authorized by this proposal; use the canonical zero-step runbook and an independently approved exact source/tree and carrier if needed. Native comparative measurements remain outstanding; no GC algorithm is selected.


## 13. Native comparative algorithm smoke test (2026-12-13)

[Native C++20 comparison](../research/actor-reclamation-comparison-v1.cpp), blob `5a7d1b6e1bc2d8cf538178c220a8fea8ff9cf629`, was compiled and executed locally with GCC 14.2.0 and Clang 17.0.0, each at O1 and O2, with `-Wall -Wextra -Werror -fsanitize=address,undefined -fno-omit-frame-pointer -no-pie`. All four configurations executed eight scenarios (32 executions), with identical results and no sanitizer report. The uploaded blob matches the locally tested blob. Re-run via `g++ -std=c++20 -O2 -Wall -Wextra -Werror -fsanitize=address,undefined -fno-omit-frame-pointer -no-pie research/actor-reclamation-comparison-v1.cpp -o /tmp/actor-comparison && /tmp/actor-comparison`; substitute clang++ and O1 for the other configurations. Also re-executed the existing slot reuse model at verified blob `e170836a436491a04310dc3ad5de32c257382f2f`: 11 states, 14 transitions, both negative controls rejected.

| Synthetic graph | Objects | Tracing retained | Plain RC retained | Single region retained |
| --- | ---: | ---: | ---: | ---: |
| Empty | 0 | 0 | 0 | 0 |
| Acyclic churn | 4 | 2 | 2 | 4 |
| Dead cycle with live state | 3 | 1 | 3 | 3 |
| Pinned cycle | 3 | 2 | 2 | 3 |
| Root-free cycle | 2 | 0 | 2 | 0 |
| Multiword chain | 130 | 66 | 66 | 130 |
| Multiword reset | 130 | 0 | 0 | 0 |
| Multiword unreachable cycle | 130 | 0 | 66 | 0 |

Status: NATIVE_HOST_MODEL_ONLY. C++ was chosen for this isolated smoke test because both native C++ toolchains were installed and Rust was not; no production-language or dependency decision follows. The implementation compares static graphs, not live allocations; RC counts are reconstructed, pinning is represented as a root, and the region baseline retains an entire single region unless no roots remain. There is no actual heap storage reuse, scrub, destructor cost, allocator integration, scheduler, mutation or timing. A better region decomposition, explicit ownership graph or cycle-capable RC could outperform these baselines. These counts cannot rank performance or establish memory footprint, hard real time, compiler support or production safety. The planned Rust harness, actual native allocation churn, pre-registered benchmark thresholds and compiled guest tests remain outstanding. No default or profile admission changes.
