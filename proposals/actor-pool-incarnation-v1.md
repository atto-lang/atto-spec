# Pool-incarnation research follow-up

Exploratory follow-up to #726. No adopted ABI, allocator or GC policy. The earlier pool uses an address as an identity, sufficient only while distinct pool objects remain live. The new isolated host experiment uses an explicit nonwrapping incarnation issuer in one serialized domain instead.

## Executed host evidence

- [Native pool incarnation test](../research/actor-pool-incarnation-v1.cpp), Git blob `268a7254c3a7c956165b6d3c32a0f0352d4c26f4`. Locally built and executed with g++ and clang++ at O1 and O2 using C++20, -Wall -Wextra -Werror, ASan and UBSan, leak detection and halt-on-error. All four builds/runs passed. Each run recreates pools at identical storage addresses for 1,000 successive lifetimes per payload size (32 and 128 bytes), while preserving the previous handle. Three stale-handle operations per lifetime are rejected. Across the four runs: 8,000 recreations and 24,000 rejected operations, plus four issuer exhaustion checks. The exact uploaded blob was verified after correcting a transcription difference.
- [Finite lifetime model](../research/actor-pool-lifetime-model-v1.mjs), Git blob `85815afe54c21756dcdf476de768fa877bb5b50b`. Local Node execution: 17 reachable states, 187 decisions, 22 accepted; mutants omitting epoch and generation checks each have eight witnesses; wrap has three. Under serialized transitions, a live handle is eligible only for its current incarnation and generation. Closing a drained pool does not reset the authority; new lifetimes advance it or fail on exhaustion.

Run the model with Node; compile the native source with the sanitizer flags from the existing research workflow and execute it. Both are included in that workflow. The earlier #726 research CI ran five successful jobs but spec lint failed; no all-green claim.

## Limits and backend admission

The issuer is a trusted singleton within the modeled identity domain. Multiple independent issuers, process restart, actor migration, concurrent publication, forged handles, multiple pins, real free-list retirement, and secure erasure remain outside scope. The plain numeric handle is not a nonforgeable guest capability. The model requires drained destruction; the native harness follows that discipline but does not enforce it as a production API. Use authenticated actor/pool identity and existing physical-retirement contracts in any integration. No compiler code is changed. LLVM, Forge, Rust, Cranelift, Java, .NET, Wasm and JS require independent guest evidence or explicit unsupported status. Existing zero-tracing contracts remain unchanged.

## Next comparative measurement

Before timing, preregister workload sizes, common semantic outputs, allocator and quota settings, seed, repetitions, acceptance budgets and failure conditions. Compare fixed pools, region partitioning, deterministic ownership, RC and scalar tracing using equivalent workloads; include retained backing and metadata, rather than merely logical object counts. Pinning and long-lived cycles require separate workload classes when a baseline cannot implement identical semantics. No native timing or performance ranking was executed in this pass. No collector winner selected.


## Independent pin receipts and physical retirement (2026-12-13)

[Bounded receipt model](../research/actor-pool-receipt-model-v1.mjs), exact local and uploaded Git blob `4d681f6a9f414ae8d49e6391d6560a1c472f0780`, executed with Node 22.16.0. It explores one allocation slot, two nonwrapping allocation generations, two separately issued pin identities per generation, and a delayed physical-release acknowledgement. The decision oracle checks 41 states and 492 operations: 56 accepted, 436 rejected. Mutation witnesses: stale pin 20, collapse independent pins 8, early quota refund 6, stale physical receipt 6, failed physical receipt treated as success 6. These are model operation counts, not production rates. The state remains charged after logical retirement until a matching successful acknowledgement; release of one holder cannot retire another holder's pin. A rejected or repeated receipt cannot cause a second refund. The model assumes atomic serialized operations, valid authenticated receipt origin, and fixed pool/actor authority. It does not model multiple actors, pool destruction with live pins, arbitrary forged receipts, actual asynchronous memory ordering, graph tracing or platform-specific deallocation. No guest/runtime certification.

Re-executed the previous lifetime model (17 states, 187 decisions, three mutations caught) and native pool-incarnation test at their unchanged exact Git blobs using GCC/Clang at O1/O2 with address and undefined-behavior sanitizers, leak detection and halt-on-error enabled. All four native runs passed. These are local host tests, not CI results for the new head.


## Exploratory allocation microbenchmark (2026-12-13)

The [timing protocol](../research/actor-allocation-microbenchmark-protocol-v1.md) was committed as `ae8b48aeeaa2697ec11eddbdad1ff2ffd2f87448` before the timed execution. [C++20 harness](../research/actor-allocation-microbenchmark-v1.cpp) exact locally tested and uploaded blob `f56835322d3f89d3b22c79f561ca58c8249f63df`. GCC 14.2.0, x86-64 AMD EPYC 9V74, five visible CPUs, shared host, no CPU pinning or frequency control. Build using `g++ -std=c++20 -O2 -Wall -Wextra -Werror research/actor-allocation-microbenchmark-v1.cpp -o /tmp/atto-alloc-bench` and execute without arguments. A reduced `--check` run compiled with GCC O1 and ASan/UBSan (leak detection, halt on error) passed. All 42 measured samples matched the independent analytical checksum per payload size. Each sample includes 20,000 turns, 64 objects per turn (1,280,000 allocations/reuses), after 2,000 warmup turns. Each candidate has seven samples per size, rotated execution order in one process.

| Payload | Candidate | Median ms | Min ms | Max ms |
| --- | --- | ---: | ---: | ---: |
| 32 B | Individual unique ownership | 29.266 | 23.136 | 33.289 |
| 32 B | Fixed pool | 8.205 | 5.328 | 8.993 |
| 32 B | Turn scratch region | 8.448 | 6.806 | 9.761 |
| 128 B | Individual unique ownership | 81.370 | 73.223 | 87.343 |
| 128 B | Fixed pool | 17.733 | 16.194 | 26.115 |
| 128 B | Turn scratch region | 45.908 | 41.592 | 89.960 |

Raw elapsed nanoseconds by repetition (all samples, not filtered):

| Payload | Candidate | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 32 | ownership | 32679665 | 29265894 | 28302497 | 30051136 | 33289102 | 27149413 | 23136363 |
| 32 | pool | 8541568 | 6273049 | 8909440 | 8993056 | 8205322 | 6416183 | 5327868 |
| 32 | region | 9761371 | 7550848 | 9224063 | 7898230 | 8448357 | 6806499 | 9100708 |
| 128 | ownership | 87343132 | 79925292 | 73222689 | 83007766 | 84452317 | 74088781 | 81370264 |
| 128 | pool | 20637778 | 16997416 | 17271638 | 26114959 | 17732791 | 23259949 | 16193999 |
| 128 | region | 41833713 | 89959503 | 41592120 | 55194805 | 45608286 | 62136608 | 45907506 |

Checksums: 32 B = 3276820480000; 128 B = 13107650560000. Preallocated benchmark pool object sizes: 2,568 and 8,712 bytes respectively. These are not committed memory or RSS measurements. This intentionally minimal timing baseline does **not** include the incarnation, generation, pin, scrub, or quota checks of the earlier correctness harness. Pool backing and initialization are outside the timed loop; the region obtains/releases backing every turn, and individual allocation invokes the host allocator. The workload fully initializes each payload before reading and all values die at the end of the turn. The pool advantage is conditional on this fixed capacity and trivial lifetime; the region has a substantial outlying 128-byte sample. No tracing or RC timed, no statistical significance, no scheduler latency or real-time bound, no policy decision. The next fair comparison must hold lifetime and validation obligations constant, include mixed lifetime and cycle-compatible classes, independent processes and actual backing accounting. No backend qualification.


## Checked mixed-lifetime allocation experiment (2026-12-13)

[Protocol](../research/actor-checked-allocation-protocol-v1.md) committed at `66a72a6e5f33a1f53a1a176afcc9d07de30f2130` before timing. [Native source](../research/actor-checked-allocation-v1.cpp), exact locally tested Git blob `20bc9ef4d051dc050c0268dee253dff69357c7c9`. Four reduced `--check` executions passed with GCC 14.2.0 and Clang 17.0.0 at O1/O2, `-std=c++20 -Wall -Wextra -Werror -fsanitize=address,undefined -fno-omit-frame-pointer -no-pie`, leak detection and halt-on-error enabled. Timed with GCC O2, assertions enabled, one process, five repetitions per strategy and size, alternating order. All twenty timed samples matched the analytical checksum (819204160000 for 32 B, 3276885760000 for 128 B). Each sample contains 10,000 turns of 64 transient allocations/reuses and eight persistent objects; the timed run includes persistent object setup and teardown. Both stores validate slot generation, reject full logical capacity, check a pinned object's premature release, reject a stale handle, and perform explicit volatile zero stores on release.

| Payload | Strategy | Median ms | Min ms | Max ms |
| --- | --- | ---: | ---: | ---: |
| 32 B | Ownership | 27.005 | 25.034 | 48.625 |
| 32 B | Fixed pool | 20.481 | 17.777 | 29.237 |
| 128 B | Ownership | 46.377 | 42.559 | 50.038 |
| 128 B | Fixed pool | 24.274 | 16.790 | 33.753 |

Raw nanosecond samples by repetition:

| Payload | Strategy | 0 | 1 | 2 | 3 | 4 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 32 | ownership | 26045991 | 48624864 | 39718557 | 27005368 | 25034055 |
| 32 | pool | 17853322 | 29237055 | 20708169 | 17776548 | 20481166 |
| 128 | ownership | 50037583 | 42558772 | 46376670 | 45092694 | 47468007 |
| 128 | pool | 22336405 | 16790199 | 24273988 | 26952479 | 33753190 |

Store object sizes: ownership 1744 B (excludes separately allocated payload and heap allocator overhead); pool 3472 B for 32-byte payloads, 10384 B for 128-byte payloads (includes reserved payload). The observed median ratios are approximately 1.32x and 1.91x, respectively; do not compare these as a controlled before/after effect against the earlier different workload. Logical capacity accounting is not physical backing accounting. Pool startup is excluded; volatile stores do not establish secure erasure. The harness uses one store per run, one pin bit, trivial payloads and explicit deterministic release. It does not validate cross-store identity, failure injection, nontrivial destructors, concurrent mutation, graph tracing, actual physical release or actor scheduling. No timing claims for RC, scratch regions or GC, no process memory or WCET claim, no choice of a production collector.

## Distinguishing pool backing from logical admission

[Finite backing model](../research/actor-pool-backing-model-v1.mjs), exact locally executed blob `b058af2c8deac68178eb9ba73c639e621bb34e3b`: 14 states, 84 decisions, 29 accepted and 55 rejected. Four mutated semantics detected: allocation-failure charge (3 witnesses), early physical refund (6), refunding reserved pool backing on slot release (3), and destruction with outstanding objects (10). For the fixed pool, reserved backing stays charged until drained destruction; for the individual-heap abstraction, backing is held through logical retirement until successful physical release. A failed allocation or failed release leaves state unchanged. These are finite abstract units and a reliable-success abstraction, not OS committed-memory measurements or a proof of real allocators. No actual backend is certified; continue to require per-backend guest qualification. No default or ABI changes.


## Same-backing graph reclamation comparison (2026-12-13)

[Protocol](../research/actor-graph-reclamation-protocol-v1.md) committed at `9e3cf2c904fa90ba2f0f0b9b83bd7ad28372da11` before timing. [Native C++20 harness](../research/actor-graph-reclamation-v1.cpp), exact locally tested and uploaded blob `64256a0061c04bb6d21c916d7106f172ba8ab663`. GCC 14.2.0 and Clang 17.0.0 at O1/O2, -Wall -Wextra -Werror -fsanitize=address,undefined -fno-omit-frame-pointer -no-pie with ASAN leak detection and UBSAN halt: all four --check runs passed. Timed GCC O2 on x86-64 AMD EPYC 9V74, five visible CPUs, shared environment; 500 warmup and 5,000 measured turns, five repetitions alternating order. Twenty samples, each processing 320,000 transient nodes and eight persistent nodes, matched analytical checksums (204802080000 for 32 B, 819242880000 for 128 B). Both candidates use the same reserved backing and validated generation-bearing handles; both release all transient nodes by the end of a turn.

| Payload | Candidate | Median ms | Min ms | Max ms |
| --- | --- | ---: | ---: | ---: |
| 32 B | Bitmap | 8.563 | 6.584 | 10.926 |
| 32 B | RC | 27.850 | 25.713 | 28.552 |
| 128 B | Bitmap | 11.655 | 9.963 | 23.955 |
| 128 B | RC | 29.590 | 26.727 | 34.283 |

Raw elapsed ns by repetition:

| Payload | Candidate | 0 | 1 | 2 | 3 | 4 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 32 | bitmap | 10925666 | 6583878 | 7022197 | 9720073 | 8562543 |
| 32 | rc | 27850309 | 28551554 | 25712967 | 28313747 | 26486920 |
| 128 | bitmap | 9962587 | 23934788 | 23955004 | 11654711 | 10672485 |
| 128 | rc | 31471955 | 28869632 | 29590106 | 26726830 | 34283200 |

Both heap objects occupy 6344 B for 32-byte payloads and 13256 B for 128-byte payloads, including reserved payload slots and in-object metadata, excluding temporary worklists and stack usage. No allocator or OS committed-memory measurement. Bitmap median time is 3.25x/2.54x lower in the respective workloads. This is NOT a general collector comparison: the workload has a small fixed capacity, low live fraction at collection, no cycles, no edge replacement, and no concurrent actors. RC creates a local fixed worklist on each root drop; the cost of that implementation choice may contribute substantially to the result. A persistent/reused worklist and a high-live-fraction sweep are priority controls before drawing conclusions. The RC and tracing branches share a cell layout, including a reference count field unused by tracing. No separate per-slice latency, scheduler fairness, RSS, physical release, cross-store capability, real compiler or guest evidence. Do not select a default based on this experiment.

[Independent acyclic model](../research/actor-dag-reclamation-model-v1.mjs), exact local and uploaded blob `610b5d155774172b5a5b12895c3a0a1dfb9c69f9`, executed with Node 22.16.0. Covers all 64 directed graphs with four numbered slots and edges only from higher to lower index, all roots initially present and all root-removal orders via state exploration. 1024 graph-specific states and 2048 transitions checked against independent fixed-point reachability and exact incoming-reference counts. Omitting decrement of outgoing references on retirement yields 872 mutation witnesses. This is bounded acyclic root-removal equivalence only; it excludes graph insertion/replacement, cycles, identity reuse, pinning, parallelism, and implementation refinement. Existing zero-tracing policy unchanged.


## Reusable reclamation worklist control (2026-12-13)

[Protocol](../research/actor-graph-scratch-protocol-v2.md), committed at `3b3aca0b161fd44a0c0a1be6d6b61d29fe5c63b7` before timing. [V2 source](../research/actor-graph-reclamation-v2.cpp), exact locally tested/uploaded blob `8399057ed2cd14ab5bf34326a26ee879a26bd610`. V1 allocates and initializes a whole fixed scratch array on every RC decrement, including nonzero-count cases; V2 moves this worklist into the heap instance for both algorithms. Each invocation initializes its cursor, overwrites entries before reading and drains the worklist, under the exclusive, nonreentrant host abstraction. Mark bits are still reset per tracing collection. Both versions passed separate reduced executions at GCC/Clang O1/O2 with address and undefined-behavior sanitizers, leak detection and halt-on-error. The original DAG model was rerun: 64 graphs, 1024 states, 2048 transitions and 872 mutation witnesses.

Fresh timings: GCC 14.2.0 O2, x86-64 AMD EPYC 9V74, shared host. Initial combined timing command timed out before samples; separate retry ran v2 then v1, retaining every sample of the completed runs. Five repetitions each, 500 warmup and 5000 timed turns. All forty samples matched analytical checksums. Neither process was CPU-pinned.

| Payload | Strategy | V1 median ms (min–max) | V2 median ms (min–max) |
| --- | --- | ---: | ---: |
| 32 B | RC | 24.599 (21.499–40.341) | 9.088 (8.370–13.614) |
| 32 B | Bitmap | 7.847 (6.375–16.525) | 8.423 (6.595–11.420) |
| 128 B | RC | 27.135 (25.732–36.913) | 14.192 (12.271–22.302) |
| 128 B | Bitmap | 11.145 (8.945–13.710) | 12.629 (9.225–14.431) |

Raw elapsed nanoseconds by repetition:

| Version | Payload | Strategy | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 32 | rc | 40341393 | 33878346 | 21498685 | 22603375 | 24598793 |
| 1 | 32 | bitmap | 16525303 | 7339148 | 7846551 | 6375099 | 8103527 |
| 1 | 128 | rc | 25731785 | 25792186 | 29500870 | 36913028 | 27135225 |
| 1 | 128 | bitmap | 11144577 | 11433891 | 10165726 | 13709832 | 8945372 |
| 2 | 32 | rc | 10632106 | 13614423 | 8569825 | 9087924 | 8370255 |
| 2 | 32 | bitmap | 6594956 | 11420121 | 8423445 | 9085540 | 7098703 |
| 2 | 128 | rc | 14192279 | 22302161 | 14535974 | 12270569 | 12462208 |
| 2 | 128 | bitmap | 13358425 | 14431287 | 12629499 | 9225081 | 9348415 |

V2 heap sizes 7496 B and 14408 B versus V1 6344 B and 13256 B; 1152 additional in-object bytes, not a total memory overhead estimate because v1 used stack scratch. V2 RC median is approximately 2.71x/1.91x faster than v1; the bitmap-vs-RC median ratio narrows to 1.08x/1.12x. Ranges overlap; no significance or algorithm superiority claim. The measured difference includes implementation and run-order/scheduling effects. Low live fraction, fixed capacity, acyclic topology, no graph replacement, no pins, no real actor scheduling, no production allocator or guest. High-live-fraction controls, mutation, and independent process replicates remain needed. No GC policy selected and existing zero-tracing contracts unchanged.


## Acyclic graph mutation refinement

[Independent bounded model](../research/actor-dag-mutation-model-v1.mjs), exact locally executed and uploaded blob `e72e5bdc385e1ae280859324cfb3e91ed5220400`: Node 22.16.0 passed 150 reachable states, 1616 transitions (220 nonempty edge replacements), with 378 witnesses for omitted increment, 466 for omitted old-target decrement and 256 for omitted retirement cascade. Each reachable state checks reference counts recomputed from roots and extant incoming edges, and exact live-set agreement with an independent fixed-point oracle. Start with four rooted live nodes and no edges; each node has at most one edge to a lower-index node. New roots and edges may refer only to existing reachable objects. Increment the new target before decrementing the old target, treat self-assignment as no change, and drain the retirement cascade before the next mutation. No resurrection, slot reuse, cycles, pins, multi-edge mutation, real concurrent memory ordering or implementation-refinement proof. The model checks completed transitions, not partially executed operations. No backend guest or production allocator changes.


## Mutable graph live-fraction control (2026-12-13)

[Preregistered protocol](../research/actor-graph-live-fraction-protocol-v3.md), commit `0b97a3fa358a332acfe96e98357d90389479c3ec`. [V3 source](../research/actor-graph-reclamation-v3.cpp), exact local and uploaded blob `d475c3c3ae0c3d23852d661d9e6142813c7c516c`. One source compiled with KEEP=8 and KEEP=64, each with GCC and Clang at O1/O2, C++20, -Wall -Wextra -Werror -fsanitize=address,undefined -fno-omit-frame-pointer -no-pie; ASan leak detection and UBSan halt enabled. All eight reduced --check runs passed, including independent recomputation of counts and reachability after mutation and retirement. Initial combined build command timed out after all four KEEP=8 checks; the KEEP=64 matrix was run separately and passed. No timed data discarded. GCC 14.2.0 O2, AMD EPYC 9V74, shared host, five repetitions per size/strategy/split, 500 warmup and 5000 measured turns. All 40 samples matched analytical checksums. In-object heap sizes 7496 and 14408 bytes at 32 and 128 B respectively.

| Persistent slots / 72 | Payload | Candidate | Median ms | Min ms | Max ms |
| --- | --- | --- | ---: | ---: | ---: |
| 8 | 32 B | RC | 11.372 | 8.818 | 14.751 |
| 8 | 32 B | Bitmap | 10.673 | 8.876 | 13.230 |
| 8 | 128 B | RC | 17.642 | 14.276 | 38.652 |
| 8 | 128 B | Bitmap | 14.264 | 10.498 | 30.384 |
| 64 | 32 B | RC | 5.346 | 4.442 | 6.062 |
| 64 | 32 B | Bitmap | 5.839 | 4.614 | 7.689 |
| 64 | 128 B | RC | 6.617 | 4.110 | 8.597 |
| 64 | 128 B | Bitmap | 7.313 | 6.538 | 11.399 |

Raw elapsed nanoseconds by repetition:

| KEEP | Payload | Strategy | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 8 | 32 | bitmap | 13229830 | 8875958 | 10672819 | 10526560 | 11595481 |
| 8 | 32 | rc | 14751305 | 12428379 | 8817650 | 11371541 | 10475354 |
| 8 | 128 | bitmap | 14263719 | 12351874 | 10498018 | 30384100 | 25918689 |
| 8 | 128 | rc | 14275757 | 15703887 | 17641951 | 38651965 | 19817900 |
| 64 | 32 | bitmap | 7689374 | 5839256 | 4745620 | 6108388 | 4613562 |
| 64 | 32 | rc | 5100791 | 6062399 | 4442307 | 5511856 | 5345548 |
| 64 | 128 | bitmap | 6538021 | 7312970 | 8883230 | 6605542 | 11399440 |
| 64 | 128 | rc | 8597392 | 4590268 | 6617400 | 4110179 | 6699353 |

Checksums by KEEP/size: 8/32 = 204802080000; 8/128 = 819242880000; 64/32 = 3242400000; 64/128 = 13004160000. Lower median for bitmap at KEEP=8, RC at KEEP=64. Overlapping ranges, one process per split, no controlled frequency or scheduling. The splits differ in allocation churn and mutation mix as well as live fraction; do not infer a causal effect or adaptive selection threshold. Both use reserved backing and a shared layout with a reference-count field; no physical memory, scheduler latency, actual guest or secure-erasure measurement. No default decision.

## Bounded cycle trial-deletion abstraction

[Executable model](../research/actor-cycle-trial-model-v1.mjs), exact local/uploaded blob `95f780869bc4ff6194de320d5447f3508814b5c7`, Node 22.16.0: all 32,768 graph/root/candidate configurations passed (3 nodes, all directed edges including self-edges, 8 root masks, 8 candidate masks); all 4,096 full-candidate cases agree exactly with global reachability. 3,072 partial-candidate configurations conservatively retain objects that global tracing could reclaim. Negative controls: omitted roots 8,960 witnesses; subtracting external incoming references 8,448; omitted propagation of external protection 4,608. Counts are finite configurations, not workload probabilities.

Proof sketch under a stable, complete graph snapshot: subtract candidate-internal incoming edges from each candidate count, leaving root references and incoming edges from outside the candidate. Traverse candidate-internal edges from positive residual nodes. This marks precisely the candidate nodes reachable from real roots or any outside node treated as a conservative root. Their complement within the candidate cannot be globally reachable. Whole-heap candidate coverage yields exact global garbage; partial coverage can retain unreachable cycles. This checks an abstract candidate decision, not physical freeing: retirement must be atomic with graph stability or separately proven barriers, remove outgoing edges and update external counts, respect pins and incarnation, and preserve quota until physical release. No candidate discovery, incremental trial deletion, overflow, concurrency, allocation, bounded latency, weak-reference semantics or production refinement proved. This is a distinct optional tracing/cycle-detection experiment, not strict zero-GC certification or endorsement.


## Native candidate retirement and weak-handle control (2026-12-13)

[Native reference experiment](../research/actor-cycle-native-v1.cpp), exact tested/uploaded blob `c3f1f668f6d9643e697593255e9122b43cf66f7d`. GCC 14.2 and Clang 17 at O1/O2, C++20, -Wall -Wextra -Werror -fsanitize=address,undefined -fno-omit-frame-pointer -no-pie, ASan leak detection and UBSan halt on error. All four local runs passed, each enumerating 262144 combinations of three-node graphs (including cycles and self-edges), independent root/pin masks and candidate subsets. Each run verified 32768 full-candidate decisions, retired 28416 slots via optional object destruction, and debited 24192 outgoing edges to retained cells. 4608 configurations conservatively retained more than global reachability. Counts are across exhaustive cases, not workload rates. Before batch retirement, verify that retained cells have no edge into the dead set and that the dead set contains no roots or pins. Debit retained target counts for each outgoing edge, remove internal candidate edges together with the retired cells, then recompute retained counts and verify payload preservation. The backing array remains reserved; slot destruction is not physical backing release. This reference uses assertions for valid snapshot preconditions, one fixed three-slot heap, one boolean pin per slot, trusted indices, no real asynchronous completion, no generation reuse, no mutation during trial/commit, no nontrivial resource destructor, no follow-on zero-count cascade outside the candidate, and no timing. Not production runtime or guest certification.

[Weak-reference control](../research/actor-cycle-weak-model-v1.mjs), exact tested/uploaded blob `571664fa64df5f7a1982943526afb126a4c2051a`: Node 22.16.0, 49 states, 539 decisions, 117 accepted and 422 rejected. Three mutations detected: stale-generation upgrade (4 witnesses), upgrading from zero strong count (6), upgrading after logical retirement (3). Candidate semantics intentionally deny resurrection from zero strong count even when an existing pin temporarily protects backing. This is a proposed RC-only weak-upgrade rule, not a normative language decision or a tracing-weak-reference definition. Assumes serialized atomic transitions, one slot, two nonwrapping generations, one pin bit, at most two strong references and remembered weak identities. Does not model authenticated capability origin, real multi-holder pin receipts, concurrent CAS/memory ordering, actor migration or integration with the native trial-deletion implementation. A failed physical release keeps the charge; only successful release frees capacity.

Prior exact-head `c5f61803657803dd61198bc152d0c9215a7e797a` [research CI 49144163925](https://github.com/atto-lang/atto-spec/actions/runs/49144163925) had five stepful successful jobs (models and four sanitizer configurations); independent spec lint failed. Re-executed the prior JS candidate model locally, 32768 configurations with the same mutation counts. Fresh native and weak-model changes require new exact-head CI. No cross-org export, no guest parity gain, no collector default change.


## Delayed trial-deletion authorization (2026-12-13)

[Bounded composition model](../research/actor-cycle-ticket-model-v1.mjs), exact locally executed and uploaded blob `4c424bfe0cbb0234838d8f78f3b41d4db56cdbe8`, independently computes candidate trial deletion and checks commit against a fixed-point oracle on the current graph. All 40,346 states and 232,351 transitions passed, including 4,672 accepted commits and 33,524 rejected tickets. Three negative controls caught: stale snapshot version (prepare/root/commit), stale carrier lease (prepare/handoff/commit), and unversioned pin publication (prepare/pin/commit). Two slots, arbitrary initial directed edges/root/pin masks, versions 0..3 and two carrier leases; no wrap or allocation/reuse. Each graph/root/pin mutation advances the snapshot version, handoff advances the lease, and commit requires matching version and lease, including an atomic batch retirement and version advance. On exhaustion, the abstraction rejects further mutations/commits; no liveness claim. Root/pin publication is an abstract authorized action, not an API allowing resurrection or arbitrary references. This is an intentionally conservative reference: real implementations may use narrower invalidation only with an independent safety argument. Counts are state-space evidence, not production events. No physical release, scrub, actual weak upgrade composition, concurrent CAS/memory ordering, multiple pin-holder receipts, or production capability proof. No guest evidence.

The preceding exact head `1d2ced4e1de0e2f7234803cd5b69180b8332014c` passed five stepful [research CI jobs](https://github.com/atto-lang/atto-spec/actions/runs/49144526789); resource accounting and nested-wrapper checks succeeded, spec lint failed. New head must be qualified independently. Existing zero-tracing contracts and research-only status unchanged.


## Stable cyclic snapshot decision benchmark

[Preregistered protocol](../research/actor-cycle-decision-protocol-v1.md), commit `71bdbba0ec6601fc1c8e534081d973e3c28c390f`. [Native source](../research/actor-cycle-decision-v1.cpp), exact locally tested/uploaded blob `f4e7bf08aff3afe0ce85b482bb3d9adf8b92d5f7`. GCC 14.2.0 and Clang 17.0.0, C++20, O1/O2, -Wall -Wextra -Werror -fsanitize=address,undefined -fno-omit-frame-pointer -no-pie, ASan halt-on-error/leak detection and UBSan halt-on-error. All four --check executions passed (128 snapshots and 128 partial-candidate controls per execution). Full-candidate trial deletion and bitmap reachability agree with an independent repeated fixed-point oracle. Each of the 20 GCC O2 timing samples contains 6,400 decisions after two warmup passes; all matched analytical dead-slot checksums.

| Rooted components / 32 | Algorithm | Median ms | Min ms | Max ms |
| --- | --- | ---: | ---: | ---: |
| 8 | Bitmap | 5.011 | 2.101 | 8.423 |
| 8 | Full trial deletion | 9.509 | 6.559 | 16.287 |
| 24 | Bitmap | 7.806 | 3.692 | 10.661 |
| 24 | Full trial deletion | 12.704 | 11.037 | 15.699 |

Raw nanoseconds by repetition:

| Roots | Algorithm | 0 | 1 | 2 | 3 | 4 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 8 | Bitmap | 2101051 | 3147251 | 7445981 | 8423246 | 5011182 |
| 8 | Trial | 6559344 | 7829754 | 9509475 | 15126880 | 16286961 |
| 24 | Bitmap | 10660563 | 5612546 | 7806359 | 3692139 | 9455059 |
| 24 | Trial | 15699103 | 12704068 | 13712225 | 11036665 | 11157073 |

Checksums 1,228,800 and 409,600 dead-slot decisions respectively. The 64 seeds per density generate deterministic snapshots, not a claim of 64 independent graph topologies. Both methods operate on identical 256-slot stable snapshots composed of 32 independent eight-node cyclic components. Only decision cost is timed; building the snapshot, maintaining incoming counts, candidate selection, retirement, weak handling, physical backing, and scheduler latency are excluded. Full-candidate trial deletion is not representative of a selective cycle collector; partial candidates are correctness controls, not performance results. Shared host, unpinned process, large timing variation, no statistical or real-time claim. The experiment does not compare complete collector costs and does not justify choosing a GC policy. Existing zero-tracing contracts remain unchanged.


## Portable cross-language host reference

[Java trial-deletion reference](../research/ActorCycleDecisionReference.java) blob `c2402306a23536a2730a4f66056be60344e85b68` and [independent JavaScript relational oracle](../research/actor-cycle-decision-oracle-v1.mjs) blob `6836449e4eb851b99dae0fce0179eb5d5a7b06ba`. Local OpenJDK 21.0.12.1, javac -Xlint:all -Werror, and Node 22.16.0. Both produced identical SHA-256 over the canonical 262,144 one-byte dead-set decision stream, ordered by graph encoding (0..511), root mask, pin mask, candidate mask (each 0..7). Expected digest: `9678f7b54474809eead0e253cf7481176cea2349ec92453b42a3f8aa42f66be6`. This compares independent algorithms on the same finite corpus, including cycles, self-edges, external candidate references and roots/pins. It does not compare compiled Atto programs, actual Java/JS backend runtimes, pins with multiple holders, concurrent memory ordering, candidate discovery or physical retirement. CI verifies the output and expected digest using the runner JDK (17+ required) and Node. No backend capability flag promoted. The preceding head `079e454cef3c91f86e2712c2dc55b0e02f7bb193` has five successful stepful research jobs in [run 49147138450](https://github.com/atto-lang/atto-spec/actions/runs/49147138450). New changes require fresh CI. Locally re-executed exact prior ticket model, 40,346 states and 232,351 transitions, all three negative controls caught. Existing zero-tracing contracts unchanged.


## Native cross-language decision stream and weak-ticket composition

[Portable C++20 reference](../research/actor-cycle-reference-v1.cpp), exact tested and uploaded Git blob `513dc2b70d1de42bc5af27951b8176543cc6be7c`, independently computes incoming counts, performs trial deletion with a bounded FIFO, checks each output against a fixed-point oracle, and emits the canonical dead-set byte stream. GCC and Clang O1/O2 with -Wall -Wextra -Werror and ASan/UBSan, leak detection and halt-on-error: all four locally executed runs emitted exactly 262,144 bytes with SHA-256 `9678f7b54474809eead0e253cf7481176cea2349ec92453b42a3f8aa42f66be6`, matching the Java and JavaScript host references. The CI native matrix now requires that exact length and digest. No compiled guest, physical retirement or concurrency claim.

[Weak upgrade and delayed retirement model](../research/actor-cycle-weak-ticket-model-v1.mjs), exact locally executed/uploaded blob `1b2559b1bb95fbf239fe9d4aaf20762ed917589c`: 257 reachable states, 3341 decisions, 575 accepted transitions, 15 weak upgrades, 24 accepted retirements and 39 rejected tickets. Three mutations detected: zero-count resurrection (21 witnesses), stale weak identity (10), and weak upgrade without snapshot-version advance (15). A retained self-edge counts as a strong reference; the proposed RC weak upgrade may therefore obtain a root while a cycle is still live, before a retirement decision commits. Upgrade advances version and invalidates a previously prepared ticket. Zero strong count cannot be upgraded even if pinned. This is a serialized one-slot, two-generation, bounded-version and lease abstraction, one root and pin bit; generation reuse is exercised for weak handles, but tickets are consumed before slot reuse. It checks safety invariants of accepted steps, not an exhaustive independent eligibility oracle or liveness proof. Receipt success is abstract and unauthenticated, no cross-actor concurrency or real atomic operations. Version exhaustion can block further progress. Not a normative weak-reference policy or production GC decision.

The preceding head `838f624a42e39703b497e4090e03dc7fe3d8e287` passed five actual research jobs in [49148154241](https://github.com/atto-lang/atto-spec/actions/runs/49148154241), and resource-accounting and nested-wrapper workflows; spec lint failed. New head requires independent CI. No backend guest admission or zero-tracing contract changed.


## Budgeted trial-deletion reference and standalone Wasm target (2026-12-13)

[Native sliced decision reference](../research/actor-cycle-sliced-v1.cpp), exact local and uploaded blob `3c4c3485ff4ee00feafab20e0ac739df47004c58`. GCC/Clang at O1/O2 with C++20, -Wall -Wextra -Werror, ASan/UBSan, -fno-omit-frame-pointer -no-pie, leak detection and halt-on-error enabled. All four runs passed identically: 786,432 graph/root/pin/candidate/budget combinations per run (the complete three-slot corpus, budgets 1, 2 and 4), 7,576,704 nonempty slices, 12,720,384 charged work units, maximum 21 units per decision, two explicit mid-flight stale-authority abort controls. Every result agrees with independent repeated fixed-point reachability. A zero budget yields zero progress; no result before completion; every result is rejected on an altered version or lease; a stale slice permanently aborts its ticket.

Bound argument: the subtraction stage examines exactly N*N possible edges, seed stage N slots, scan stage at most N*N edges because each slot is queued at most once. For N=3, total charged work <= 21. Each iteration consumes one budget unit and visits at most one edge or slot, so a slice performs no more than its budget. Snapshot copying, construction of incoming counts, zero-initialization, authority checks, scheduling, retirement, allocator costs and physical release are not charged by this illustrative loop. No time bound, nonreentrant concurrent execution proof, dynamic-size complexity claim or starvation guarantee; repeated invalidation may prevent progress. Real collector must charge initialization and teardown too, bind decisions to actual authority, and either prove atomic retirement or separately slice physical release. A full snapshot is copied; not a recommendation for dense quadratic scan on real heaps.

[Portable C17 Wasm reference](../research/actor-cycle-wasm-reference-v1.c), blob `97dca5d4a3ae6d2875639a3ca2184916aa6829dc`, [Node driver](../research/actor-cycle-wasm-driver-v1.mjs), blob `58cb765e55e98b515e36e5d1685c8ed866e153cf`. Clang 17.0.0 wasm32 target, -nostdlib, -Wl,--no-entry, -Wl,--export=cycle_dead, O1 and O2; both standalone modules were actually instantiated and executed under Node 22.16.0 with no imports. Each produced 262,144 decision bytes with the existing canonical SHA-256 `9678f7b54474809eead0e253cf7481176cea2349ec92453b42a3f8aa42f66be6`; five invalid input controls per module returned the sentinel 255. Matches the C++/Java/JavaScript host corpus. This is Wasm target execution of a C reference, **not** Atto compiler lowering, runtime or guest certification. CI now requires the local Clang/Wasm linker and Node; runner toolchain availability has not been established on the new head, so fail rather than skip if absent.

Prior head `25e259924ef086092267305cdd0564058d70e47c` [research run 49150119093](https://github.com/atto-lang/atto-spec/actions/runs/49150119093) returned no jobs; classify NOT_EXECUTED, not a test failure or pass. Existing zero-tracing guarantees unchanged. No private source export, backend capability promotion or collector selection.


## Charged incoming-count initialization control

[Budget-accounting model](../research/actor-cycle-budget-model-v1.mjs), exact locally executed and uploaded Git blob `d8949b393ca649391628ce891a02b6872b2725fc`. Node 22.16.0: 786432 graph/root/pin/candidate/budget combinations, 13081728 nonempty slices and 22157568 work units; maximum 33 units per decision. Each slice compares actual modeled iterations with charged iterations and enforces budget 1, 2 or 4. Deliberately omitting count initialization from the charge fails the negative control. Independent fixed-point oracle agrees for every case. In this dense fixed-size model initialize N counts, inspect N*N edges for incoming counts, subtract N*N candidate edge positions, seed N nodes, and inspect at most N*N edges during traversal. Hence bound 3N*N+2N. Array allocation, queue growth, immutable input acquisition, version/lease revalidation, real execution time and physical release are not modeled work; this does not prove the prior native sliced implementation has the expanded bound. No guest or production runtime claim. CI now executes this model on exact head. Existing zero-tracing guarantees unchanged.


## Sparse adjacency work-accounting experiment

[Executable model](../research/actor-cycle-sparse-budget-model-v1.mjs), exact locally executed and uploaded blob `cf2405d8741093f4ba60b03920883b9adabd69ce`: 786432 graph/root/pin/candidate/budget combinations, 19840896 charged work units, 11738180 nonempty slices, maximum 45 units. The model consumes an already-built immutable adjacency list and charges slot initialization, row visits, existing edge visits, candidate protection and final per-slot decision materialization. A mutation that omits charging scan edges is rejected. Every result matches independent fixed-point reachability. Bound under this accounting scheme: at most 6N + 3E units, where E counts directed edges. Dense graphs may cost more units than the preceding model because row visits and result materialization are now explicitly charged; no direct timing or speedup comparison is valid. Generator/array allocation, snapshot construction/validation, authority checks, actual scheduler time and physical retirement are excluded. Only the three-slot finite corpus is exhaustively checked, not production implementation refinement. No guest certification.

Reconciled the research branch with main commit `57e9c0974afa1ef3f7d12c6562438c7f1e992958` at merge commit `0e8f8bd79726079f9afb32ce17f5aaca58beab44`: compared all non-tree paths/modes/blob IDs against pinned original base, no divergent overlaps found, preserved all 32 research changes plus main changes, verified 2064 resulting file entries and tree `1324a39af08cea7cba6e97ec35a4e39488d58c4a` before fast-forwarding only the PR branch. Previous head `fe01a1cf8009c291f9e078731d533fcb3db3a008` had five stepful passing research jobs in run 49151067010; spec lint failed. New head requires fresh CI. Existing zero-tracing policy unchanged.


## Native sparse work reference and sliced retirement accounting

[Native CSR reference](../research/actor-cycle-sparse-native-v1.cpp), exact locally executed/uploaded Git blob `61a07b3e8acd6a63668b3635c6ecc62b916a0d60`: GCC and Clang at O1/O2, C++20, -Wall -Wextra -Werror, ASan/UBSan, leak detection, halt-on-error; all four configurations passed. Each examined 786432 graph/root/pin/candidate/budget combinations, 19840896 charged units and 11738180 nonempty slices, maximum 45, with two explicit stale-authority abort controls. Exact aggregate agreement with the previous JavaScript sparse work model; each native result independently checked against fixed-point reachability. CSR input construction/validation, preinitialized fixed storage, version/lease checks, physical retirement and runtime scheduling are outside charged work. This is a three-slot host decision reference, not proof for arbitrary heap size or hard real-time execution; immutable CSR lifetime is provided by the trusted caller, not a production authority mechanism. CI requires the exact output line from each native matrix job.

[Retirement scrub model](../research/actor-retirement-scrub-model-v1.mjs), exact local/uploaded blob `c7271dbb9291117f2020119f4b7e2a343c8c5e15`: Node 22.16.0, 578 states, 19074 decisions, 3247 accepted and 15827 rejected. Mutations caught: early quota refund (136 witnesses), receipt before scrub completion (544), stale generation receipt (272), stale carrier scrub (1734). Two slots, each with two nonwrapping allocation generations, one root and one pin bit, two scrub chunks, budgets 0..2 shared across both slots, two leases. Logical retirement requires no root or pin, then chunks drain within the shared budget; the slot remains charged until a current generation/lease successful release receipt after scrub completion. Failed receipts leave state unchanged. Assumes already authorized graph retirement, serialized actions, abstract chunk work and trusted receipt origin; no actual secure erasure, physical release or allocator/RSS accounting, destructor scheduling, multi-holder pins or real concurrent memory ordering. Slot-charge accounting is not reserved-pool backing accounting. No runtime or guest certification.

The preceding head `f3a3bab279754af6b9a9ced7b1702361efa10f37` passed five stepful research CI jobs in [49158418296](https://github.com/atto-lang/atto-spec/actions/runs/49158418296), nested wrappers and resource accounting. Spec lint run 49158418356 passed 36+13 linter unit tests but the document scan reported 43 findings (duplicate chapter numbers and example syntax/redeclaration in existing spec chapters). No lint gate weakened; independent spec migration coordination needed rather than renumbering normative chapters in this research branch. Fresh head needs independent qualification. Existing zero-tracing contracts unchanged.
