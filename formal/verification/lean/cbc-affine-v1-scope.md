# Affine resource calculus v1

The model makes the post-consumption transition unavailable and models a single exclusive loan. It is deliberately not a complete type-safety calculus. Obligations: consume requires owned state; loan must be released before consume; consumed is terminal even for arbitrary nonempty continuations. The examples are positive and negative reduction controls.

Acceptance: execute Lean 4 on the exact candidate source with no sorry, record version and exit status; add proof mutation controls before elevating the evidence. Next: resource maps, linear disposition on exceptional exits, scoped lifetimes and preservation/progress. No claim of proof execution until the kernel has checked this file. Do not export private source.

## Unordered final-field initialization (SMT model)

`smt/cbc-final-field-init-v1.smt2` complements the initialized-prefix allocation and cancellation models: two independent fields may be initialized in either order, and reads and writes require definite initialization or a previously uninitialized final slot respectively. Publication requires both fields. Failure clears the abstract initialization state; actual destructor accounting/order remains a separate obligation.

Local Z3 4.13.3.0 replay: five UNSAT safety queries, four SAT weakened-guard witnesses, two SAT positive controls. Exact Git blob `62aef49d8f8c2b75e9cc475239ab9757e8c3cdc1`, SHA256 `b2cb91ba2013a9a4d8732cad8cb726bb1a8776dc5d0a7b015e180da63461bf7d`. Reproduce with `z3 -smt2 smt/cbc-final-field-init-v1.smt2`; expected output is five unsat followed by six sat. No Lean-kernel, compiler CFG, constructor delegation, concurrency, or runtime certification.
