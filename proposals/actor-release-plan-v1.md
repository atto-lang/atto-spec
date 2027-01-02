# Upgrade several kinds of actors as one release, v1

Status: **accepted direction**, 2027-01-01. The language owner left the two open questions to the recommendations made here, see [Decisions](#decisions). No compiler implements it yet. It adds no syntax.
Extends [chapter 27, section 3](../spec/27-actor-heaps-stacks-and-hot-upgrade.md) and the [deployment API](../architecture/actor-deployment-api-v1.md).

## Problem

Chapter 27 says how one actor gets new code. A real change often touches several kinds of actors, because they send each other messages:

> `Cart` sends `PaymentRequest` to `Payment`. The new version adds a case `Refund` to that message.

If `Cart` switches first, it can send a `Refund` that the old `Payment` cannot read, and `send` returns `Closed`. If `Payment` switches first, all is well. Today the operator has to know this. The tools take one kind at a time and say nothing about the order.

## Proposal

The compiler works out the order from the message types of both versions. The author writes nothing. One command upgrades all kinds, step by step, and goes back in the reverse order if a step fails.

### The order

For a kind S that sends to a kind R there are two questions:

1. Can the **new** R read everything that the **old** S sends? If not, R must not switch before S.
2. Can the **old** R read everything that the **new** S sends? If not, S must not switch before R.

"Can read" is the rule that already applies to queued mail (rule 19): the message type is the same, or a declared message migration converts it. A change that adds an enum case is common, so an implementation should compare the cases that S can send where it knows them, and the whole type where it does not.

| Question 1 | Question 2 | Order |
| --- | --- | --- |
| yes | yes | any |
| yes | no | R first. Typical for an added case |
| no | yes | S first. Typical for a removed case |
| no | no | both **together** |

RP1. These answers form a graph of "must not switch before". Kinds on a cycle of it form one **group**. The plan is the list of groups in graph order. Where the graph allows several orders, the plan uses the order of the actors' full names, so that the same two versions always give the same plan.

RP2. A reply is a message from the actor that answers to the actor that asks, and counts as such. Messages within one kind do not change the order, because a step switches all actors of a kind. They matter for a canary (RP10).

RP3. Senders are found by type: every kind that can hold an `ActorRef<M>` counts as a sender to every kind that receives `M`. This can find a pair that never talks. It cannot miss one. A compiler that sees all code a kind can run may count only the kinds that contain a send of `M`.

RP4. Code outside actors cannot be upgraded ([section 3.0](../spec/27-actor-heaps-stacks-and-hot-upgrade.md)), so `main`, hosts and kinds that are not part of the release never switch. If the plan would need one of them to switch, the release is refused before anything is staged. The message names the two kinds and the message type.

RP4a. A message can outlive the version that sent it: a saved actor stores its outputs and sends them later, and a timer holds its message. Such a message counts as sent by the old version until it is delivered. Mail in a mailbox is covered by rule 19. For a stored message, a new receiver must still be able to read the old type, or the step waits until the last one is delivered.

### A group switches together

RP5. All actors of a group switch under one publication. Until then they run the old code and finish old mail as rule 19 says, including the old mail that they send each other meanwhile. The states of all of them are rewritten on copies before the first one switches (rules 17 and 18). If one cannot be rewritten, none switches.

RP6. Senders outside the group are not refused while the group waits. By RP1 both versions can read what they send.

RP7. The whole group has one deadline. Two actors that keep answering each other with an old message never become quiet, so the deadline ends the wait under the policy of rule 12.

RP8. Switching together needs one process. If actors of one group run in several processes, the release is refused with the advice to split it in two: first a version that reads both forms, then one that drops the old form.

Actors of one tenant already switch together, because the tenant is the unit of upgrade there. For tenants, this proposal adds only the check of RP4.

### Steps, checks and the way back

RP9. All images are staged and checked before the first step: code, migrations in both directions where they are declared, and memory for the largest step. A release that cannot finish should fail here.

RP10. After each step the operator's health check decides. The next step starts only after it passes. A step may also begin as a canary, where only some actors of its kinds switch. Then both versions of these kinds run side by side, so all messages among them, also within one kind, must have a yes to both questions. If not, a canary is possible only by deployment key, such as the customer, and only if these actors send no such message to another key. Otherwise the step switches all its actors at once.

RP11. If a step fails, the finished steps are undone in reverse order. This goes through the same mixtures of versions as the way forward, so the same check covers it. Mail that only the newer version can read is finished by that version before it goes back (rule 19).

RP12. A step without a way back for the state, where the old version cannot take over what the new one keeps, is marked in the plan before the release starts. An operator has to allow it.

RP13. The plan and the number of the running step are stored before each step. After a crash, the process continues with the versions of the last finished step, and the release can be continued or undone.

## Example

`Cart` and `Payment` from above, and a `Ledger` that answers `Payment` with `Receipt`. The new version adds `Refund` to `PaymentRequest` and removes a case from `Receipt`.

```text
release 7f3a -> c21b, 3 kinds
  1. Ledger    before Payment: the new Payment cannot read Receipt.Pending, which the old Ledger sends
  2. Payment   before Cart: the old Payment cannot read PaymentRequest.Refund, which the new Cart sends
  3. Cart
way back: Cart, Payment, Ledger. Step 1 cannot restore the field Ledger.pending.
```

## Other systems

| System | Who finds the order | What happens on a cycle |
| --- | --- | --- |
| Erlang/OTP | The author lists dependencies in [`DepMods`](https://www.erlang.org/doc/apps/sasl/appup.html). Going back reverses them | The order written in the appup file is kept |
| Orleans | Each interface has a [version](https://learn.microsoft.com/en-us/dotnet/orleans/grains/grain-versioning/compatible-grains), and a policy says which versions may talk | No joint switch. The author keeps versions compatible |
| Akka | The author plans [rolling updates](https://doc.akka.io/libraries/akka-core/current/additional/rolling-updates.html) over several releases | No joint switch. The author keeps messages compatible |
| This proposal | The compiler | The kinds switch together, or the release is refused |

What it takes from OTP: one plan for the whole release, a joint switch of processes that depend on each other, and a way back that reverses the order. OTP needs the hand-written list because messages have no declared type there.

## Alternatives

- **The author writes the order.** Simple to build. But a wrong order is found only when a message is refused in production.
- **Always switch everything together.** No order is needed. But every actor of the program has to be quiet at the same moment, one failure stops all, and it cannot work across processes.
- **Keep one kind at a time.** Then a change like the one above needs two releases even in one process.

## What is checked

[`formal/actor-release-plan-v1.rs`](../formal/actor-release-plan-v1.rs) tries every combination of answers to the two questions for three kinds, with every choice of kinds that cannot switch. It compares the plan with a search through all orders:

- a plan exists exactly when some order is safe;
- no mixture of versions on the way forward or back has a message that its receiver cannot read;
- no safe order splits a group of the plan into smaller ones;
- a canary inside a step is safe exactly when all messages among the kinds of that step have a yes to both questions.

Three wrong planners are run as controls, and each one is caught: always senders first, one kind at a time on a cycle, and ignoring kinds that cannot switch. The model checks the rule, not a runtime. It does not cover the drain of a group, stored messages (RP4a), deadlines or crashes.

## Decisions

Two questions were open. On 2027-01-01 the owner told the author of this proposal to settle them, and its recommendations stand:

1. **A group switches together by default.** It is the smallest step that is safe. The plan names the group and its kinds before anything changes.
2. **An author cannot say that two kinds never talk.** A wrong statement would lose the guarantee without a warning. An implementation may leave out a pair of kinds when the compiler proves that the sender has no code that sends the message.

## AI provenance

Written by Claude Code (claude-opus-5-6), self-reported. No independent review yet.
