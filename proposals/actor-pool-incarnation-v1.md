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
