# A supervisor's restart window is longer than those below it

Date: 2027-01-01. Status: **owner decision; TARGET, backends NOT_EXECUTED**. The two
warnings in rule 3 are **PROPOSED**: they were added while writing the rule down.

## Rule

1. A supervisor with no child supervisors has a default restart window of 10 seconds.
2. Any other supervisor's default window is its own restart limit plus one, times the
   longest window among its child supervisors. With the default limit of 3 that is 4
   times as long at each level: 10 s, 40 s, 160 s, 640 s.
3. A program may set a window itself. The compiler or runtime warns when
   - the window is shorter than rule 2 gives, or
   - a supervisor allows more restarts than one of its child supervisors.

   In both cases a crash loop may never end.

A child supervisor that is added later can make the window longer, never shorter.

## Why

A supervisor that gives up is replaced with a full budget, so its parent sees failures
more slowly than it did. With 10 seconds at every level, five nested supervisors never
stop a crash loop. With this rule, a steady loop that the lowest supervisor stops is
stopped at every level above it.

The cost: a high supervisor counts unrelated failures for longer, so it gives up sooner
when several children fail now and then.

[The reasons, the alternatives and the proofs](../proposals/nested-restart-budgets-v1.md)
are in a separate note.

## Obligations

- Nested supervisors with no window written get the windows of rule 2.
- An actor that fails at once under five nested supervisors brings down all five.
- A window that is set by the program is used as written, with a warning if rule 3 asks
  for one.

No backend was checked against this rule.
