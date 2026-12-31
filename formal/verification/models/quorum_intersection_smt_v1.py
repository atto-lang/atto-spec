#!/usr/bin/env python3
"""SMT checks for strict-majority quorum intersection.

This proves/checks the finite encodings for N=1..12 and validates a broken
threshold with SAT counterexamples. The general arithmetic lemma is documented
separately. This is not a Raft implementation or a proof of protocol refinement.
"""
from __future__ import annotations

import json
from typing import Any

from z3 import And, Bool, Not, PbGe, Solver, is_true, sat, unsat


def strict_majority(n: int) -> int:
    if n < 1:
        raise ValueError("cluster size must be positive")
    return n // 2 + 1


def check_intersection(n: int) -> dict[str, Any]:
    left = [Bool(f"q1_{n}_{i}") for i in range(n)]
    right = [Bool(f"q2_{n}_{i}") for i in range(n)]
    threshold = strict_majority(n)

    solver = Solver()
    solver.add(PbGe([(x, 1) for x in left], threshold))
    solver.add(PbGe([(x, 1) for x in right], threshold))
    solver.add(And(*[Not(And(left[i], right[i])) for i in range(n)]))

    result = solver.check()
    assert result == unsat, (
        f"two disjoint strict-majority quorums unexpectedly exist for N={n}: "
        f"{solver.model() if result == sat else solver.reason_unknown()}"
    )
    return {"cluster_size": n, "threshold": threshold, "disjoint_majorities": "UNSAT"}


def check_weak_threshold_counterexample(n: int) -> dict[str, Any]:
    # Defect: floor(N/2) is not a strict majority. It should admit disjoint
    # quorums for every N >= 2, demonstrating that the gate catches weakening.
    if n < 2:
        raise ValueError("negative control requires N >= 2")
    left = [Bool(f"weak_q1_{n}_{i}") for i in range(n)]
    right = [Bool(f"weak_q2_{n}_{i}") for i in range(n)]
    broken_threshold = n // 2

    solver = Solver()
    solver.add(PbGe([(x, 1) for x in left], broken_threshold))
    solver.add(PbGe([(x, 1) for x in right], broken_threshold))
    solver.add(And(*[Not(And(left[i], right[i])) for i in range(n)]))

    result = solver.check()
    assert result == sat, (
        f"weakened threshold should admit a disjoint witness for N={n}; got {result}"
    )
    model = solver.model()
    left_members = [i for i, v in enumerate(left) if is_true(model.eval(v, model_completion=True))]
    right_members = [i for i, v in enumerate(right) if is_true(model.eval(v, model_completion=True))]
    assert len(left_members) >= broken_threshold
    assert len(right_members) >= broken_threshold
    assert set(left_members).isdisjoint(right_members)
    return {
        "cluster_size": n,
        "broken_threshold": broken_threshold,
        "left": left_members,
        "right": right_members,
        "result": "SAT counterexample",
    }


def main() -> None:
    strict = [check_intersection(n) for n in range(1, 13)]
    mutants = [check_weak_threshold_counterexample(n) for n in range(2, 13)]
    print(json.dumps({
        "status": "PASS",
        "strict_majority_unsat_cases": len(strict),
        "weak_threshold_sat_witnesses": len(mutants),
        "strict_majority": strict,
        "negative_controls": mutants,
        "scope": "SMT checks for finite encodings; general proof is the cardinality lemma in the companion document",
    }, sort_keys=True))


if __name__ == "__main__":
    main()
