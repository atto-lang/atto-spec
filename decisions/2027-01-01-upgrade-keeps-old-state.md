# Decision 2027-01-01 — An upgrade keeps the old state until the new code has proven itself

**Status:** Normative from 2027-01-01. Language-owner decision. Rules 1 to 3 are the
owner's ruling, rules 4 to 8 are its consequences, and the numbers in rule 9 are a
working choice.

## Owner ruling

1. **The old state is kept.** When a hot upgrade switches an actor to other code, the
   state that it had at that moment is kept, out of reach of guest code, until the new
   code has proven itself. This changes CBC21, which did not require it.
2. **A failing actor goes back by itself.** If the new code fails for good during that
   time, the actor returns to its earlier code instead of ending.
3. **That may cost committed work.** If the present state cannot be carried back then,
   the actor gets the kept state. What was committed since is lost, and the loss is
   counted and reported.

## Consequences

4. Going back before the state has changed gives exactly the old state, without a
   migration. Going back later migrates the present state, so that work is not lost.
5. An operator's rollback never loses committed work silently. If the migration fails,
   the actor stays on the newer code, unless the operator has named how many changes
   may be lost.
6. A state that was carried back can be wrong as well. So the kept state stays until the
   earlier code has proven itself again.
7. A second upgrade does not replace what is kept. It belongs to the last code that had
   proven itself.
8. Mail is not part of the kept state. Messages that were sent in the meantime are not
   called back. Mail that only the failed code can read is a counted, reported loss,
   when an actor goes back by itself.
9. New code has proven itself after 100 completed receives and 60 seconds since it last
   failed. Both numbers can be configured. An operator can end the time early.

## Why

A migration is checked for running to its end, not for computing the right state. On the
native runtime, a migration with a wrong formula had these results before this decision:

| Afterwards | Result |
| --- | --- |
| One crash, then a rollback | The count was 0 instead of 7, and nothing reported it |
| Nobody rolled back | The actor ended after its fourth failure, and its state was gone |
| A canary took the version back | The code went back, but the count was 0 |

The old heap had been correct in all three cases, and had been released at the switch.

A permanent second copy of every actor's state was considered and not chosen. In native
code a restart already begins with the last committed state, and only checked failures
lead to a restart. A copy at each commit would cost every actor something all the time.
A copy at the switch costs only an actor that is being upgraded.

Erlang/OTP starts a restarted process from its `init` function. Its `code_change` can
convert state back, but no copy of the old state is kept. We found no runtime that has
private heaps and keeps the state from before an upgrade.

## Evidence

[`formal/upgrade-trial-model-v1.rs`](../formal/upgrade-trial-model-v1.rs) tries every
order of events of one actor through one upgrade, with up to four commits. The chapter's
rule breaks none of the six properties. The rule before this decision breaks two, and a
simpler one, which drops the kept state at the first rollback, breaks one. The model
checks the rule and not a runtime.

## Where it applies

[Chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md), section 3.5 and rules 17
and 20; [chapter 18](../spec/18-runtime-guarantees.md), "Stored state" and "Restart
limits"; HU08, HU15 and HU21 to HU26 in
[cbc-verified-hot-upgrade-v1](../proposals/cbc-verified-hot-upgrade-v1.md).
