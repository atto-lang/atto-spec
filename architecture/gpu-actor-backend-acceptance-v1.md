# GPU actor backend acceptance — candidate v1

Status: proposal and PR inventory, not compiler support. Companion to gpu-actor-batching-placement-v1.md. All stages below require independent executed evidence; no backend is marked physically conformant by this inventory.

## Uniform gates

- F0: parse the already proposed syntax or reject with a stable unsupported-target diagnostic before artifact creation. Existing supported CPU-only syntax still compiles.
- F1: typed body/MIR effect closure rejects host I/O, unbounded allocation, escaping loans, cross-actor mutable state, and suspension in critical regions. A shape-only HIR is not authority.
- R0: explicit single actor GPU operation through trusted provider identity, ownership loans, bounded submission, authentic event and nonparking resumption; task failure does not necessarily terminate host actor.
- R1: compatible batching over one admitted mailbox head per actor; compatibility includes tenant, isolation domain, kernel/version, ABI, layout, numeric mode, device, queue and provider generation. Count and byte capacity are revalidated by runtime. Candidate selection alone cannot authorize a launch.
- R2: completion publishes exactly once only after successful quiescent matching event; cancellation, close, stale generation and cohort loss never publish staged state. No fallback/replay after ambiguous enqueue. Migration/hot-load only after quiescence.
- G0: compile and execute real .atto guest against independent CPU oracle (integer checked add, bitset/filter, branch-heavy state transitions), positive scalar control plus negative no-artifact tests.
- G1: independent physical device evidence, 1/2/1024 actor cases, exact compiler/source/kernel/provider/device identifiers, fault and ordering traces; host models, emulators and CPU OpenCL cannot satisfy a physical gate.
- Unsupported profile: pass only explicit rejection and supported CPU controls; no claim of physical GPU parity.

## Current inventory (2026-12-05)

| Repository | Candidate or inspected work | Next acceptance |
|---|---|---|
| atto-source.java | #1417, #1435, #737 (open, conflicting at inspection) | Reconcile source/effect/capacity and placement with existing runtime; F1/R0 |
| atto-source.llvm | #822 merged native WAKE host integration; #753 open stacked provider | Reconcile actual provider stack, F1/R0 and strict device gate |
| atto-source.net | #125 open conflicting frontend proposal | Port fail-closed diagnostics to current main; F0 |
| atto-source.forge | #114 open conflicting frontend proposal | Port fail-closed diagnostics to current main; F0 |
| atto-source.rs | #929 scalar compute/DSP candidate, not GPU | F0 and independent typed effects |
| atto-source.cranelift | #309 scalar compute/DSP fixtures, not GPU | F0 and independent typed effects |
| atto-source.js | #141 standard compute foundations candidate, not GPU | F0 and explicit browser/device capability profile |
| atto-source.wasm | #291 compute foundations candidate, not GPU | F0 and explicit host provider capability |
| atto-source.wasmtime | GPU-specific PR not located in bounded search | F0 and explicit host provider capability |
| atto-source.hdl | #106 typed Boolean reduction RTL, not GPU | Unsupported GPU profile unless separately specified |
| atto-source.realtime | GPU-specific PR not located in bounded search | Explicit unsupported profile or independently demonstrated bounded-time device path |
| atto-source.atto | GPU-specific PR not located in bounded search | Bootstrap/unsupported profile until compiler capability exists |

Inventory references are PR search findings, not exhaustive source audits. A missing PR is not evidence of absence. All twelve rows: current-head F0/F1/R0/R1/R2/G0/G1 NOT_VERIFIED by this inventory. Do not mistake historic tests, syntax declarations, candidate contracts or unrelated scalar compute for GPU guest execution.

## Shared executable oracles

- atto-platform-conformance#1470: 12 locally executed host reference tests at inspected head beb872188428d908e6c38ccd702d88f9c946eeb7; not a compiled guest or device proof.
- atto-formal-verification#2: two-actor/two-generation bounded reference, 4500 states and 20460 admitted transitions; five mutation controls caught. This is not an implementation refinement or liveness theorem.
- atto-platform-conformance#476 and atto-common-source#107 remain foundational; use their existing source and typed signature contract, not a competing syntax.

## Evidence separation

Every receipt must independently identify backend, exact source and compiler revision, fixture, artifact, execution environment and executed test commands. Keep host oracle, compiler admission, CPU guest, GPU guest and physical-device evidence distinct. Do not synthesize missing passes. Private source transfer requires independently authorized exact source/destination scope; zero-step CI is NOT_EXECUTED.
