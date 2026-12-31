# SMT safety

Tracks #121. Proposed implementation contract, NOT_EXECUTED.

Encode linear obligation conservation, join soundness, loop inductiveness, atomic transfer, effect containment, uniqueness and physical completion. Each safety query asserts negation; expect UNSAT with stated assumptions. Weaken each relevant guard and require SAT witness. Distinguish bounded transition proofs from whole-program guarantees.

Coordinate https://github.com/atto-lang/atto-spec/pull/883, https://github.com/atto-lang/atto-spec/pull/885 and https://github.com/atto-lang/atto-spec/pull/886 plus earlier #866–869 in atto-spec. Audit existing implementation before changing it. Require executable positive/negative tests and exact-head receipts. No implementation claim.

## Initial affine/linear symbolic slice

`models/affine-linear-safety-v1.smt2` encodes eight guard-based obligations with paired weakened controls: ownership conservation on acceptance, no linear weakening by ordinary drop, unchanged ownership on rejected send, exactly-once settlement, physical retirement separate from cancellation request, no consumption under a live loan, all reachable exits resolving/transferring, and all-reachable-arm join soundness. Each safety check asserts a violation; every control removes/weakens the relevant guard.

Local execution via libz3 4.13.3.0 on 2026-12-16 (Z3_eval_smtlib2_string direct library API, no installed solver CLI): exact model SHA-256 53ae749033a58ad40fe7e2aae99203d8386ceb1693524af35ec8da913c655c44 yielded alternating UNSAT/SAT eight times. Reproduction with installed CLI: `z3 -smt2 models/affine-linear-safety-v1.smt2`. Require exactly 16 outcomes, no unknown or solver errors.

These are intentionally small symbolic local-rule checks, not a proof of the full CFG algorithm: atomic one-step operations, one obligation, two disjoint owners, two reachable join predecessors, abstract loan and cancellation flags. No arithmetic/memory layout, loops, generational fencing, scheduler refinement, remote exactly-once effect, liveness, type inference, compiler or guest assertions. The guard-removal controls show the safety conditions are necessary in this encoding, not sufficient for whole-program safety. Follow formal #119 for the separate exhaustive executable finite model and conformance #2314 for 26 prospective cases. Reuse existing #9/#10/#21 for identity, retirement and budget refinement and extend only where missing.

Local solver evidence is MODEL_ONLY; exact-head CI/production compiler qualification remains NOT_EXECUTED.
