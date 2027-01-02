"""Conditional retirement progress for the ordered callback model.

Run python smt/check_callback_progress.py with z3-solver. Importing the
companion executes its original safety checks first.

After a close linearizes, assume each still-live lease eventually reports a
terminal result to its owning activation. Cancellation is terminal only once
the invocation has stopped accessing captures. The rank is |live|, finite
because the inherited invariant bounds every member by starts at closure.
The checks below establish the ranking premises for arbitrary finite starts.
No post-close step increases rank. An accepted completion removes exactly
one member. If nonempty, pick any live member. It persists until its own
completion, which eventually occurs by hypothesis. By induction on rank
there are only finitely many such decreases before the single drop.

This does not prove scheduler fairness, callback termination, eventual
delivery, or progress before close. Activation IDs must be fresh and the
completion router must preserve their origin. A raw integer lease ID alone
is insufficient across activations.
"""
from z3 import And, If, Int, IsMember, IsSubset, Not, Or, SetDel, sat, unsat

from check_ordered_callbacks import State, check, empty, inv, step, trace, pub, call, close

owner, origin, key, other, op = [
    Int("progress_" + x) for x in ("owner", "origin", "key", "other", "op")
]
a, b = State("pre_close_step"), State("post_close_step")


def routed(s, t, action, sender, lease, *, ignore_owner=False):
    # Dispatch, publication and retirement are already local. Route finish
    # reports by (activation, lease), including cancellation acknowledgements.
    foreign = And(action == 2, sender != owner, not ignore_owner)
    return step(s, t, If(foreign, -1, action), lease)


base = [inv(a), routed(a, b, 3, origin, key)]
closed = [inv(a), a.closed, routed(a, b, op, origin, key)]
accepted = And(op == 2, origin == owner, IsMember(key, a.live))

check("close fences without losing leases", unsat, *base,
      Or(Not(b.closed), b.live != a.live, b.starts != a.starts))
check("close at rank zero drops immediately", unsat, *base,
      a.live == empty, b.drops != 1)
check("finite rank domain", unsat, inv(a), IsMember(key, a.live),
      Or(key <= 0, key > a.starts))
check("rank never increases after close", unsat, *closed,
      Or(Not(IsSubset(b.live, a.live)), b.starts != a.starts))
check("accepted finish strictly decreases rank", unsat, *closed, accepted,
      Or(b.live != SetDel(a.live, key), b.live == a.live))
check("live sibling persists until its own finish", unsat, *closed,
      IsMember(other, a.live), Not(And(accepted, key == other)),
      Not(IsMember(other, b.live)))
check("last finish drops immediately", unsat, *closed, accepted,
      SetDel(a.live, key) == empty, b.drops != 1)
check("rank zero remains released", unsat, *closed,
      a.live == empty, Or(b.live != empty, b.drops != 1))

# Reachable closed state with one live key. A foreign activation can reuse
# local key 1. Replaying its terminal report cannot make local progress.
rules, pending = trace(1, [pub, call, close])
check("legitimate terminal report releases", sat, *rules,
      routed(pending, b, 2, owner, 1), b.drops == 1)
for broken in (False, True):
    check("foreign finish " + ("mutant" if broken else "protected"),
          sat if broken else unsat, *rules, owner != origin,
          routed(pending, b, 2, origin, 1, ignore_owner=broken), b.drops == 1)

# A reachable self-loop can repeat forever without terminal delivery.
check("starvation witness without delivery assumption", sat, *rules,
      pending.drops == 0, pending.live != empty,
      routed(pending, pending, 1, owner, 0))
