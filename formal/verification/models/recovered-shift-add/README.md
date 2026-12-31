# Recovered checked signed-i64 shift-and-add models

Recovered from four December 2 local archives on December 10, 2026. These are byte-identical source models, not compiled AttoLang or a production runtime implementation. Each model was independently replayed against libz3 in the recovery environment, with all ordered verdicts matching.

| File | Original Git blob | UNSAT | SAT |
| --- | --- | ---: | ---: |
| machine-bounds.smt2 | 1f4e777a6638aab65d5ecda87d743cdabba062b7 | 7 | 4 |
| reconstruction.smt2 | efc4fa838c07821d7e71a4b1eb7abf13d23eba23 | 5 | 4 |
| entry-exit.smt2 | de56b7ac88b2d31f792b6ad0a0cda7539c8cd4c0 | 7 | 3 |
| shift-add.smt2 | 48ac63022a45e6e1222b690c5ea1cd2c577cb280 | 7 | 3 |

Run each independently with z3 -smt2 FILE. Treat UNKNOWN, timeout, additional/missing verdicts, and verdict ordering differences as failure. The source-local workflow checks the original blob identities, checked-out head, and exact verdict sequence.

The integer induction model assumes exact arithmetic and binary digit decomposition. The machine bounds and reconstruction models are separate bitvector lemmas, not a mechanized refinement chain. The archived C reference was independently re-executed in two native and two Wasm configurations: 359440 oracle comparisons per configuration, zero mismatches, both signed-limit mutation controls detected. The original C implementation and harness are included; all five additional Git blob identities were verified after publication. Reproduce with `bash models/recovered-shift-add/run.sh` using Clang, wasm-ld, Python 3 (without optimization), Node.js, UBSan and libz3.so.4. Hosted replay remains unverified until executed steps are inspected. This is MODEL_ONLY; no compiler-lowering, AOT, GC or backend guest parity claim.

Related: #39 proves quotient-based admission and sign restoration for a different algorithm, #1 addresses the generic checked-add obligation framework. Neither is superseded. The open compiler arithmetic guest PRs are complementary integration targets and remain separate. Before Ready: review the reconstruction overlap, add actual backend guest qualification as separate work, inspect source-local hosted steps for the exact candidate, and secure independent review. No private source export.
