"""Z3 obligations for normal and failed serial map, filter and find.

Run python smt/check_callback_collections.py with z3-solver. Each iteration
is one atomic callback attempt on a stable input. A throw or cancellation
during that attempt terminates the stage and spends its permission. A
between-attempt cancellation instead leaves an arbitrary reachable prefix.
No retries, fusion, speculative dispatch, nontermination or concurrency.
Find's first match index is n when absent. Its output size is the number
of selected values in its Option. Stage composition below uses only map
and filter as collection producers. Counts are mathematical integers.
"""
from z3 import And, Bool, If, Implies, Int, Not, Or, Solver, sat, unsat


def check(name, expected, *constraints):
    solver = Solver()
    solver.set(timeout=10000)
    solver.add(*constraints)
    result = solver.check()
    if result != expected:
        raise SystemExit(f"{name}: expected {expected}, got {result}")
    print(name, result)


MAP, FILTER, FIND = range(3)


class State:
    def __init__(self, label):
        self.starts = Int(label + "_starts")
        self.ok = Int(label + "_ok")
        self.out = Int(label + "_out")
        self.failed = Bool(label + "_failed")
        self.hit = Bool(label + "_hit")


def initial(s):
    return And(s.starts == 0, s.ok == 0, s.out == 0, Not(s.failed), Not(s.hit))


def domain(kind, n, first):
    return And(kind >= MAP, kind <= FIND, n >= 0, first >= 0, first <= n)


def invariant(s, kind, n, first):
    return And(domain(kind, n, first),
               s.starts == s.ok + If(s.failed, 1, 0),
               s.ok >= 0, s.starts <= n,
               s.out >= 0, s.out <= s.ok,
               Implies(kind == MAP, s.out == s.ok),
               s.hit == And(kind == FIND, s.ok > first),
               Implies(kind == FIND,
                       And(s.starts <= first + 1, s.out == If(s.hit, 1, 0))))


def goal(kind, n, first):
    return If(And(kind == FIND, first < n), first + 1, n)


def done(s, n):
    return And(Not(s.failed), Or(s.hit, s.ok == n))


def step(a, b, kind, n, first, succeeds, keep, bug=""):
    # a.ok is also the next element index while the stage remains runnable.
    match = And(kind == FIND, a.ok == first)
    emit = Or(kind == MAP, And(kind == FILTER, keep), match)
    return And(Not(a.failed), Or(Not(a.hit), bug == "past-hit"), a.ok < n,
               b.starts == a.starts + If(And(Not(succeeds), bug == "refund"), 0, 1),
               b.ok == a.ok + If(succeeds, 1, 0),
               b.out == a.out + If(And(succeeds, emit), 1, 0),
               b.failed == Not(succeeds), b.hit == Or(a.hit, And(succeeds, match)))


a, b = State("a"), State("b")
kind, n, first = Int("kind"), Int("n"), Int("first")
success, keep = Bool("success"), Bool("keep")
pre = invariant(a, kind, n, first)
transition = step(a, b, kind, n, first, success, keep)
normal = done(a, n)
check("empty prefix", unsat, domain(kind, n, first), initial(a), Not(pre))
check("inductive prefix", unsat, pre, transition, Not(invariant(b, kind, n, first)))
check("strict progress per attempt", unsat, pre, transition, b.starts <= a.starts)
check("terminal fence", unsat, pre, Or(normal, a.failed), transition)
check("successful exact count", unsat, pre, normal, a.starts != goal(kind, n, first))
check("nonempty find needs a call", unsat, pre, normal, kind == FIND, n > 0, a.starts < 1)
check("failure spends one permission", unsat, pre, a.failed,
      Or(a.starts != a.ok + 1, a.starts > goal(kind, n, first), a.out > a.ok))
check("cancelled prefix stays bounded", unsat, pre, a.starts > goal(kind, n, first))

# An eager stage must complete before its output is passed downstream.
# These summaries overapproximate reachable prefixes via the invariant.
k2, f2 = Int("downstream_kind"), Int("downstream_first")
pipeline = [pre, kind != FIND, invariant(b, k2, a.out, f2),
            Implies(Not(normal), initial(b))]
both = And(normal, done(b, a.out))
total = a.starts + b.starts  # same callback instance reused by both stages
check("upstream failure blocks downstream", unsat, *pipeline, a.failed, b.starts != 0)
check("shared budget upper bound", unsat, *pipeline, total > 2*n)
check("dependent success count", unsat, *pipeline, both,
      total != n + goal(k2, a.out, f2))
check("map then filter needs twice length", unsat, *pipeline, both,
      kind == MAP, k2 == FILTER, total != 2*n)
check("downstream failure consumes its last start", unsat, *pipeline, b.failed,
      Or(total != n + b.ok + 1, b.starts > a.out))

# Non-vacuity and deliberately broken alternatives.
check("empty find", sat, pre, initial(a), n == 0, kind == FIND, normal)
check("absent match", sat, pre, normal, kind == FIND, n == 4, first == n, a.starts == 4)
check("filter shrinks next map", sat, *pipeline, both, kind == FILTER,
      k2 == MAP, n == 5, a.out == 2, total == 7)
check("both stages share one permission and exceed it", sat, *pipeline, both,
      kind == MAP, k2 == MAP, n == 1, a.starts == 1, b.starts == 1, total > 1)
check("downstream throw", sat, *pipeline, kind == MAP, n == 3,
      k2 == FILTER, b.failed, b.ok == 1, total == 5)
check("failure refund mutant", sat, initial(a), pre, kind == MAP, n == 1,
      step(a, b, kind, n, first, False, keep, "refund"), b.failed, b.starts == 0)
check("past first hit mutant", sat, pre, kind == FIND, n == 2, first == 0, a.hit,
      step(a, b, kind, n, first, True, keep, "past-hit"), b.starts > goal(kind, n, first))

# Catching a failed attempt does not turn it into a successful invocation.
# The budget belongs to this activation. The callback was unused on entry.
minimum, maximum = Int("minimum"), Int("maximum")
outer_ok = Bool("outer_ok")
budget = And(0 <= minimum, minimum <= maximum)
valid_exit = And(a.starts <= maximum, Implies(outer_ok, a.ok >= minimum))
check("caught failure cannot discharge missing minimum", unsat, pre, budget,
      a.failed, outer_ok, a.ok < minimum, valid_exit)
check("once cannot retry after a caught failure", unsat, pre, budget, a.failed,
      minimum == 1, maximum == 1, valid_exit, a.starts + 1 <= maximum)
check("prior successes can satisfy minimum after catch", sat, pre, budget,
      kind == FILTER, n == 2, a.failed, outer_ok, minimum == 1, maximum == 2, valid_exit)
check("exceptional outer exit waives minimum", sat, pre, budget, kind == MAP,
      n == 1, a.failed, Not(outer_ok), minimum == 1, maximum == 1, valid_exit)
check("counting failed start as success mutant", sat, pre, budget, kind == MAP,
      n == 1, a.failed, outer_ok, minimum == 1, maximum == 1,
      a.starts <= maximum, a.starts >= minimum, Not(valid_exit))
