# Candidate type refinement and pattern contracts

Non-normative; tracks #910 and #903. Consult spec/02-types-and-patterns.md and spec/27-aot-overloads-nested-and-binary-patterns.md before adopting any change.

Constructor result equations constrain the scrutinee type within each arm. Contradictory equations make an arm impossible; an existential witness is fresh and cannot escape its binder without an approved abstraction. Inference must not generalize branch-local equalities into public signatures. Exhaustiveness considers inhabited constructors; a guard alone does not cover its constructor. Unreachable arms and impossible equations require distinct diagnostic categories. Destructuring must preserve resource obligations: each reachable join agrees on available loans and consumed linear resources. Affine resources may be discarded only under their cleanup contract.

Semantic examples (not source syntax): matching a constructor that witnesses integer refines its payload to integer; returning a fresh existential witness unabstracted is rejected; a guarded-only arm leaves a coverage gap; consuming a resource in one arm and using it after a join is rejected unless all reachable paths preserve it.

Open decisions: supported equation language, inference boundary, diagnostic stability, witness packaging. No new grammar proposed. No execution evidence.