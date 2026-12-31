"""Run with Python 3 and z3-solver. No compiler or runtime claims.

Model one callback identity per activation. All aliases use the same state.
Each frame has exclusive authority over its remaining permits. A step
selects two distinct live frames A and B; 'others' sums all other balances.
Any depth is allowed by reselecting frames between atomic steps. The
initial frame owns the full cap, and a new child starts empty. Transfers
move unused permits only, including on child unwind. A caught failure
never refunds a start or earns a success. Cancellation closes admission,
but does not complete a live call. A normal outer return requires all
outstanding calls and child reservations to have settled.

Assumes authentic, nonduplicated completions, lifetime-safe frame
identities, atomic steps and mathematical integers. No scheduling,
termination, catch/recover routing, or native memory-order proof.
"""
from typing import NamedTuple
from z3 import And, Bool, If, Int, Not, Or, Solver, sat, unsat


class State(NamedTuple):
    a: object
    b: object
    others: object
    starts: object
    live: object
    success: object
    failed: object
    closed: object


cap, minimum, n = (Int(k) for k in ('cap', 'minimum', 'n'))
s = State(*(Int(k) for k in State._fields[:-1]), Bool('closed'))
checks = []


def verify(label, expected, *constraints):
    solver = Solver()
    solver.set(timeout=5000)
    solver.add(*constraints)
    got = solver.check()
    if got != expected:
        detail = solver.model() if got == sat else solver.reason_unknown()
        raise AssertionError((label, expected, got, detail))
    checks.append((label, got))
    print(label, got)


def inv(x):
    return And(minimum >= 0, minimum <= cap, *(k >= 0 for k in x[:-1]),
               x.a + x.b + x.others + x.starts == cap,
               x.success + x.failed + x.live == x.starts)


def move(x, amount):
    return x._replace(a=x.a-amount, b=x.b+amount)


def enter(x):
    return x._replace(a=x.a-1, starts=x.starts+1, live=x.live+1)


def settle(x, ok):
    return x._replace(live=x.live-1, success=x.success+If(ok, 1, 0),
                      failed=x.failed+If(ok, 0, 1))


def swap(x):
    return x._replace(a=x.b, b=x.a)


def cancel(x):
    return x._replace(closed=True)


def can_enter(x):
    return And(Not(x.closed), x.a > 0)


def normal_return(x):
    return And(Not(x.closed), x.live == 0, x.b == 0, x.others == 0,
               x.success >= minimum)


def main():
    init = State(cap, 0, 0, 0, 0, 0, 0, False)
    verify('base', unsat, minimum >= 0, minimum <= cap, Not(inv(init)))
    # Induction over any pair of selected frames, with arbitrary context.
    for name, guard, after in [
        ('transfer', And(Not(s.closed), n >= 0, n <= s.a), move(s, n)),
        ('unwind', True, swap(move(swap(s), s.b))),
        ('enter', can_enter(s), enter(s)),
        ('success', s.live > 0, settle(s, True)),
        ('failure', s.live > 0, settle(s, False)),
        ('cancel', True, cancel(s)),
        ('exchange', True, swap(s)),
    ]:
        verify(name, unsat, inv(s), guard,
               Or(Not(inv(after)), after.starts < s.starts,
                  after.success < s.success, And(s.closed, Not(after.closed))))

    # Repartitioning is an abstraction of switching focus, not a concrete
    # operation that authorizes an arbitrary frame to acquire permits.
    a2, b2 = Int('a2'), Int('b2')
    other2 = s.a + s.b + s.others - a2 - b2
    verify('change frame focus', unsat, inv(s), a2 >= 0, b2 >= 0, other2 >= 0,
           Not(inv(s._replace(a=a2, b=b2, others=other2))))
    verify('bounded on every exit', unsat, inv(s), s.starts > cap)
    verify('once cannot reenter', unsat, inv(s), cap == 1, s.starts == 1,
           Or(can_enter(s), can_enter(swap(s))))
    verify('no entry after cancel', unsat, inv(s), can_enter(cancel(s)))
    verify('no early release on cancel', unsat, inv(s), s.live > 0,
           cancel(s).live == 0)
    verify('normal once', unsat, inv(s), minimum == 1, cap == 1,
           normal_return(s), Or(s.success != 1, s.failed != 0))
    verify('no normal exit with outstanding debt', unsat, inv(s), normal_return(s),
           Or(s.live > 0, s.b > 0, s.others > 0))

    # Replacing one frame by two children with a reserved suffix.
    # A recursive call needs its own decreasing rank, independent of cap.
    rank, child_rank, pre, left, right, post = map(Int, (
        'rank', 'child_rank', 'pre', 'left', 'right', 'post'))
    lused, rused = Int('lused'), Int('rused')
    split = And(pre >= 0, post >= 0, left >= 0, right >= 0,
                pre + left + right + post <= cap, lused >= 0, lused <= left,
                rused >= 0, rused <= right)
    verify('recursive induction step', unsat, split, pre+lused+rused+post > cap)
    verify('rank zero has no child', unsat, rank == 0,
           child_rank >= 0, child_rank < rank)

    child = swap(move(init, 1))
    active = enter(child)
    lost = settle(active, False)
    verify('legal delegated once', sat, minimum == 1, cap == 1, can_enter(child),
           normal_return(swap(settle(active, True))))
    verify('failure spends one permit', sat, cap == 1, minimum == 1, inv(lost),
           Not(normal_return(lost)), Not(can_enter(lost)))
    verify('cancel then physical return', sat, cap == 1, minimum == 0,
           inv(cancel(active)), cancel(active).live == 1,
           inv(settle(cancel(active), False)), Not(can_enter(settle(cancel(active), False))))
    verify('two children and suffix', sat, cap == 4, split, pre == 1, post == 1,
           lused == 1, rused == 1)

    # A SAT witness is required for each deliberately broken rule.
    clone = init._replace(b=1)
    verify('mutant copy instead of transfer', sat, cap == 1, minimum == 1,
           can_enter(clone), can_enter(swap(enter(clone))),
           enter(swap(enter(clone))).starts > cap)
    refund = lost._replace(a=lost.a+1)
    verify('mutant refund on catch', sat, cap == 1, minimum == 1,
           can_enter(refund), enter(refund).starts > cap)
    verify('mutant starts satisfy minimum', sat, cap == minimum, minimum == 1,
           lost.starts >= minimum, lost.success < minimum)
    verify('mutant ignore suffix', sat, cap == 1, pre == 0, left == 1,
           right == 0, post == 1, pre+left+right <= cap, pre+left+right+post > cap)
    verify('mutant drop on logical cancel', sat, cap == 1, minimum == 0,
           cancel(active).closed, cancel(active).live > 0)
    print(len(checks), 'checks passed')


if __name__ == '__main__':
    main()
