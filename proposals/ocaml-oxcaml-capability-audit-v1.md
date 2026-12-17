# OCaml/OxCaml capability audit v1

Status: PROPOSAL / NOT_EXECUTED. Tracking #903. This document adds no grammar or normative rules.

## Work packages

| Area | Existing authority | Acceptance |
|---|---|---|
| Types | spec/02-types-and-patterns.md; language/generic-callables-v1.md | Constructor equations, existential witnesses, bounded inference; reject escaping witnesses and inconsistent equations |
| Patterns | spec/27-aot-overloads-nested-and-binary-patterns.md | Exhaustiveness, unreachable cases, guarded branches and ownership joins |
| Memory | spec/04-ownership-and-memory.md; spec/27-inferred-lifetimes.md; language/ownership-vocabulary-v1.md | No escaping local references, double consumption, invalid cross-actor aliases; prove allocation elimination and unboxed layout |
| Optimization | spec/24-aot-zero-gc-controlled-dynamism.md | Tail calls and tail-modulo-constructor preserve evaluation order, cleanup and bounded stack; uniqueness-based collection reuse |
| Modules | spec/09-modules-and-aot.md | Abstract representations, static module composition, named arguments, explicit partial application, separate compilation and authenticated specialization; module functors are not ADT functors |
| Effects | spec/23-effects-and-lifetimes.md | Explicit suspension, one-shot continuation ownership, cancellation cleanup and deterministic effect simulation |

## Grammar gate

Use the current adopted edition and existing syntax. Distinguish targets from adopted rules. Any missing syntax requires a separately reviewed owner decision; do not introduce OCaml/Rust spellings by analogy. Preserve explicit effects and actor isolation. No implicit conversions or silent flattening. Reconcile Java #280 and conformance #172 and inspect open/legacy overlapping PRs before implementation.

## Qualification

For each of java, rs, llvm, cranelift, net, js, wasm, wasmtime and forge: record exact compiler and spec SHA, edition, toolchain, positive and negative .atto fixtures, diagnostics, actual guest execution, full AOT evidence and zero-GC profile evidence. Test both threading modes when runtime behavior is involved. Formal obligations include type preservation, branch refinement, exhaustiveness, linear/affine resource conservation, lifetime safety, actor isolation, representation equivalence, continuation retirement and module abstraction. Include counterexample controls. Host-only checks and zero-step CI are NOT_EXECUTED for guest qualification. No backend support is asserted here.
