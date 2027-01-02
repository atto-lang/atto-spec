# Decision 2026-12-31 — Old mail finishes on the old code

**Status:** Normative from 2026-12-31. Language-owner decision (alex). Rule 1 is the
owner's ruling; rules 2 to 4 are its consequences.

## Owner ruling

1. **An accepted message is not lost to an upgrade.** When an actor is upgraded while
   mail is queued that the new version cannot read, the actor handles its mail on the
   old code up to the last such message. Then it switches. A time limit applies. If it
   runs out, the actor stays on the old version.

## Consequences

2. Queued messages that both versions can read, and that stand behind the last old
   message, are delivered to the new version. For an enum message type this is decided
   by the variant that was queued: a variant with the same name and payload is the same,
   wherever it stands in the enum.
3. While the actor waits, a send is admitted only if both versions can read the message.
   Otherwise the sender gets a typed `SendError` at once.
4. An operator may choose the **cancel** policy of chapter 27, rule 12. Old mail that is
   left at the deadline is then a counted, reported loss. Since 2027-01-01 it is lost
   [only if the actor then switches](2027-01-01-cancelled-upgrade-keeps-old-mail.md).

## Why

Chapter 27 used to say that such mail is "rejected to its sender as a typed failure".
`send` has already returned `Ok` by then, and Atto has no way to tell a sender later.
The rule could not be met without a new language feature, and discarding the mail with a
count, as the Java runtime does today, loses work that was accepted.

## Where it applies

[Chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md), rules 10, 12 and 19,
and HU09, HU18 and HU20 in
[cbc-verified-hot-upgrade-v1](../proposals/cbc-verified-hot-upgrade-v1.md).
