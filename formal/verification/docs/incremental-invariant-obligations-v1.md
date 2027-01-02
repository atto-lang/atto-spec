# Proof obligations for incremental invariant maintenance

Draft target, NOT_EXECUTED. Authored with OpenAI ChatGPT. Depends on [atto-spec #1093](https://github.com/atto-lang/atto-spec/pull/1093) and [atto-roadmap #5](https://github.com/atto-lang/atto-roadmap/pull/5). Coordinate with [derived actor state #1074](https://github.com/atto-lang/atto-spec/pull/1074) and [invariant-driven computing #3](https://github.com/atto-lang/atto-roadmap/pull/3); no competing normative semantics.

Proposed obligations: IIM-P01 incremental result equals exact V(S+dS), including signed multiplicities and retractions; P02 accepted transition preserves V=empty; P03 rejected transition preserves published state/index/view version; P04 concurrent histories linearize at commit, including phantom insertions; P05 complete candidate retrieval and exact recheck preserve the predicate; P06 deadline admission uses authoritative clock despite delayed timers; P07 replay and branch merge preserve invariants; P08 fenced epochs reject stale writers; P09 cancellation reclaims staged resources. Model in TLA+/SMT and prove algebraic equivalence in Lean where feasible. No proof has been executed.

## Bounded experiment for IIM-P04

Run `rustc --edition 2021 --test models/iim/phantom.rs -o /tmp/phantom && /tmp/phantom`. Both writers target the same initially empty conflict domain. In the model, checking the captured version and publishing are indivisible. All 20 guarded schedules commit exactly one writer. Removing that guard admits both in 18 schedules. This is a finite counterexample search. General linearizability, liveness and guest behavior remain open.

For P05, candidate retrieval must include every real conflict. Exact rechecking removes false positives only. Test omission of a real conflict separately by comparing to a fresh scan.
