# Concurrency progress rank certificates v1

**Evidence: MODEL_ONLY.** This independent model supports the explicit concurrency/progress design in [atto-spec #732](https://github.com/atto-lang/atto-spec/pull/732) and complements the [bounded closed-trap oracle](https://github.com/atto-lang/atto-platform-conformance/pull/2281). It is neither a compiler fact extractor nor a verified runtime implementation.

## Proof obligations

1. For a finite represented mandatory wait graph, assign each resource incarnation an integer rank. Every represented edge must strictly increase the rank. Induct on path length: one edge increases rank; appending an edge preserves strict increase by transitivity (WAIT_PATH_STEP). A nonempty closed path would require a rank strictly smaller than itself (WAIT_CYCLE_IMPOSSIBLE). This rules out cycles of represented mandatory dependencies for any finite path length; it does not rule out an absent producer, an externally stalled producer, capacity exhaustion, or omitted edges. The tie mutation demonstrates why non-strict inequalities do not suffice.
2. For an interval of nonproductive internal work, assume a nonnegative integer rank, initialized to at most the budget, and strictly decreasing on every transition in the interval. With steps initially zero, the invariant rank + steps <= budget holds initially. PROGRESS_INDUCTIVE_STEP proves preservation; PROGRESS_BUDGET_BOUND proves the count cannot exceed budget. A non-strict step at rank zero is satisfiable. The argument does not prove useful success, scheduling fairness, or eventual completion of individual steps. Repeated episodes require a separate productivity contract and fairness assumptions.
3. Producer possibility for OR waits is a monotone least fixed point seeded with false, not an arbitrary satisfying fixed point. In a two-node pure circular dependency the arbitrary fixed point may assert both producers are available without any initial producer. Two rounds of least iteration reject that conclusion. With an independent eligible source, two rounds establish possible completion for both nodes. This is may-settle evidence for a two-node abstraction, not must-settle or a general algorithm for capacities, AND waits, select cancellation, failures, or resource lifetimes.

## Reproduce

Run from the repository root:

```sh
z3 -smt2 models/ConcurrencyProgressRank.smt2
```

Require the exact ordered label/status pairs, no unknown or solver errors:

```text
WAIT_PATH_STEP
unsat
WAIT_CYCLE_IMPOSSIBLE
unsat
WAIT_TIE_MUTANT
sat
PROGRESS_INDUCTIVE_STEP
unsat
PROGRESS_BUDGET_BOUND
unsat
PROGRESS_STUTTER_MUTANT
sat
CIRCULAR_FIXED_POINT_MUTANT
sat
LEAST_CLOSED_CYCLE
unsat
LEAST_EXTERNAL_ALTERNATIVE
unsat
ACYCLIC_MISSING_PRODUCER_CONTROL
sat
```

Local libZ3 4.13.3.0 executed the exact model bytes (Git blob 35d5ef6d435e75055e548fc861bb8e511f80fc7d): six UNSAT obligations and four SAT controls. The general path/step conclusions use the stated mathematical inductions; the solver discharges the local arithmetic steps, not an independently mechanized induction theorem.

## Refinement gates

All compiler backends remain NOT_EXECUTED for this model. To claim a certificate for source code, independently check typed CFG/MIR completeness, resource generation and alias identity, effects across closures and virtual calls, bounded queues and scheduler capacity, cancellation and physical retirement, and artifact preservation. Validate compiler-derived edges and ranks, not self-reported flags. Reject a missing or unknown fact, and distinguish a rejected certification from an invalid source program when the stronger profile is optional.

No source transfer outside the source repository is needed.

## Finite AND/OR completion model

`node models/concurrency-producer-fixedpoint-v1.mjs` checks 2,197 three-node rule configurations against an independent intersection-of-closed-sets oracle, plus five directed cases and eleven malformed/invalid rank controls. Each alternative is a conjunction; the alternatives form a disjunction. No alternatives means no eligible producer; an empty conjunction represents an admitted independent seed. These are model facts, not permissions to declare an actual producer ready. Synchronous least iteration from the empty set terminates in at most N rounds for N nodes: every nonstationary round adds at least one previously absent node. Monotonicity and induction imply every added node belongs to every closed set, hence the result is the least closed set. An unresolved required node rules out derivability in this finite model; a resolved node proves possibility only, not execution, capacity feasibility, fairness or eventual settlement. The rank check is separately limited to supplied mandatory waits. The model does not establish completeness of compiler-derived facts or runtime refinement. Executed both checker and oracle in a JavaScript isolate before commit, with exact committed source readback. Hosted Node replay and compiler guest tests remain pending.

## Finite resource-capacity progress

The independent `concurrency-capacity-progress-v1.mjs` oracle compares reachable states and stuck terminal states from phase-graph exploration with legal event-history enumeration. It covers 6,912 three-task/two-resource models, two acquisition policies (13,824 comparisons), 104,418 visited model states and 127,548 transitions; 2,700 models have acyclic completion prerequisites, of which 1,761 exhibit a reachable trap with unordered acquisition. All acyclic models under completion-before-acquisition have no stuck nonterminal state. Three directed witnesses cover holding capacity needed by a producer, the corrected policy, and an infeasible bundle. Source blob `614e58d39766c580d449f876c915877cf16ef1bd` was executed as functions in a JavaScript isolate and read back unchanged. Hosted replay pending.

Restricted theorem: for a finite DAG of prerequisites, feasible atomic bundles, no external dependencies/failures and no partially acquired bundles, require all prerequisites settled before acquiring. Every holding task can settle and release; if none is holding, any minimal unstarted task in the remaining DAG has settled predecessors and fits the free capacity. Hence every nonterminal state has an enabled transition. Each transition advances one task phase, so any maximal sequence of actual modeled transitions terminates within 2N transitions. This does not prove that a real scheduler takes transitions, fairness, correctness of extracted dependency facts, distributed progress or arbitrary locking protocols. It is a sufficient restrictive profile, not a requirement to serialize all tasks. Multiple independent tasks can hold disjoint or jointly feasible bundles concurrently. No compiler or guest is certified.

## Symbolic capacity induction lemmas

`CapacityProgressInduction.smt2` (Git blob `14625fda2dcfc65c23638ad66dfaea5c388fd970`) was independently executed locally with libZ3 4.13.3.0: seven UNSAT negated obligations and three SAT weakened-rule controls, exact ordered results. It discharges capacity preservation for atomic acquisition and release componentwise over mathematical integers, enabled settlement given the holding invariant, the rank/minimality contradiction for an unfinished predecessor, feasibility with zero occupancy, strict phase progress and preservation of remaining rank plus step count. Counterexamples retain the missing-prerequisite, infeasible-bundle and stuttering cases. The finite-DAG proof uses these local lemmas with the stated mathematical induction and minimal-element argument; this is not an independently mechanized arbitrary-N transition-system theorem. Actual runtime scheduling, arithmetic overflow, ownership, cancellation, extraction completeness and compiler refinement remain outside the model. Hosted replay pending.
