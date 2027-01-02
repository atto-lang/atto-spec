# Nested supervisors can restart a failing actor forever

Status: **repair A DECIDED** by the language owner, 2027-01-01. The
[decision](../decisions/2027-01-01-growing-restart-windows.md) has the rule, and this
page has the reasons. AI-assisted.

## The problem

[Chapter 18](../spec/18-runtime-guarantees.md#restart-limits-and-identity) used to give
every supervisor 3 restarts in 10 seconds, so that an actor that always crashes is not
restarted forever. With one supervisor this works for fast crash loops. With nested
supervisors it stops working, because:

1. A supervisor that gives up is replaced by its parent, and the new one begins with
   a full budget.
2. So the parent sees one failure for every four below it.
3. The parent's window is also 10 seconds, and its failures now come at least four
   times as slowly. At some level they come too slowly to ever use up a budget.

With the default numbers and waits of 10, 20 and 40 ms:

| Nested supervisors | The top one gives up only if the actor fails within |
|---|---|
| 1 | 3,309 ms of starting |
| 2 | 809 ms |
| 3 | 184 ms |
| 4 | 28 ms |
| 5 or more | never, even if it fails at once |

The loop stays inside its subtree and is charged to the tenant, so this is not an
isolation failure. But the failure never reaches the top, and the subtree never
settles.

In general, with budget `B`, window `W`, run time `run` and `waits` for the sum of the
`B` waits, the supervisor with `k` others below it gives up exactly when

```text
(B + 1)^k * (B * run + waits) < W
```

This assumes a steady loop, one failing actor, the same numbers at every level, a
first wait that starts over in each new supervisor, and restarts that take no time.
Slower restarts make it worse.

## Repairs that were considered

| | Rule | Effect | Cost |
|---|---|---|---|
| **A** (chosen) | A supervisor's default window is `B + 1` times the longest window among its child supervisors. A shorter one that is written out gives a warning | A loop that the lowest supervisor stops is stopped at every level. Proved | Windows grow: 10 s, 40 s, 160 s, 640 s. A high supervisor also counts unrelated failures for longer |
| **B** | A replaced supervisor keeps the charges that have not expired | Failures should pass upwards without the factor of four | Not proved. A new supervisor no longer begins clean |
| **C** | Keep the rule and document the table | None | Deep trees have no working limit |

A needs the children's windows, so a supervisor's own window is known only after its
children are registered.

A is proved as long as no supervisor allows more restarts than the ones below it. If one
does, a loop can slip through. For example, the child allows 1 restart in 10 seconds, the
parent 3 in 40 seconds, and the actor runs for 7 seconds each time. The child gives up
every 14 seconds, and the parent never sees 4 failures in 40 seconds.

## Still open

- **When does the wait start over?** Chapter 18 says that it doubles, and not when it
  goes back to 10 ms. If it never does, an actor that fails once a day waits about 10
  seconds after ten days and about 3 hours after twenty.
- **A child that ended for good, when its siblings restart.** Under `#one_for_all`,
  does a `#transient` child that ended normally come back? The model says no.
- **An exit that nobody has read yet.** A `#transient` child can end normally while its
  group is being restarted. If the supervisor decides by the notices it has read, the
  child restarts or not depending on timing. It should look at how the child ended.

## Evidence

- [`Supervision.lean`](../formal/verification/lean/actors/AttoActors/Supervision.lean)
  proves the limit of one budget for every history of failures, the formula, the table's
  rows for 2, 4 and 5 supervisors, and repair A, also with different limits at each level. For nested supervisors it takes as its
  definition that a level gives up when `B` rounds and their waits fit in the window.
- `atto-model-checker --supervision crash-loops` replays each charge with the doubling
  waits. It gives the same table, agrees with the formula for budgets 1 to 4, and shows that
  with repair A all six depths stop the same loops.
- `atto-model-checker --supervision` tries every schedule of six small trees and found
  the unread exit.

None of this checks a compiler or runtime.
