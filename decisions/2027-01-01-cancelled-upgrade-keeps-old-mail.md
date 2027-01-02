# Decision 2027-01-01 — A cancelled upgrade loses old mail only when it switches

**Status:** Normative from 2027-01-01. Language-owner decision (alex). Rule 1 is the
owner's ruling; rules 2 to 4 are its consequences.

Old mail is accepted mail that only the old version can read. Under the **cancel** policy
of chapter 27, rule 12, an actor gives up what holds its upgrade back when the time is
over. Its cancelled receives then still run their cleanup on the old version.

## Owner ruling

1. **Old mail is dropped only at the switch.** While the cleanup runs, old mail stays in
   the mailbox. It is lost only if the new version is then installed.

## Consequences

2. If the upgrade is abandoned after the cancel, no mail is lost. That is so if the cleanup
   runs out of time, and also if the migration fails. The old version handles all of it, in
   order.
3. The loss is counted and reported at the switch, not at the cancel. Cancelled receives
   are still reported at the cancel, because they do not come back.
4. The old version handles no mail between the cancel and the switch. Otherwise a long
   mailbox could use up the time that belongs to the cleanup.

## Why

Runtimes differed. The Java runtime kept the mail until the switch. The native and .NET
runtimes dropped it at the cancel, so an actor whose cleanup took too long stayed on the
version that could read the mail, without the mail. The
[decision of 2026-12-31](2026-12-31-upgrade-old-mail-finishes.md) says that an accepted
message is not lost to an upgrade. Its rule 4 allows a loss under **cancel**, as the price
of switching. Without a switch there is nothing to pay for.

## Where it applies

[Chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md), rules 12 and 19. It narrows
rule 4 of the decision of 2026-12-31.
