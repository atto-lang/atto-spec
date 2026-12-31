# Proof obligation and evidence design

Status: draft, non-normative. Related issue #114. Audit existing contracts before adoption.

## Proposed verification contract
Generate obligations from typed IR for pre/postconditions, invariants, termination, bounds, initialization, effects and dependencies. Model old values without violating ownership. Ghost code cannot affect runtime behavior.

Evidence must identify obligation, IR digest, compiler and solver versions, assumptions and target. Distinguish PROVED, FAILED, UNKNOWN and NOT_EXECUTED. Only validated proof under matching assumptions permits check elimination; otherwise preserve checks or reject verified builds.
## Acceptance cases
Proved bound; counterexample; solver timeout; stale digest; changed target; contradictory assumptions; ghost effect rejection; missing dependency; nonterminating loop. No proof claims until executed.

Reference: https://www.adacore.com/languages/spark
