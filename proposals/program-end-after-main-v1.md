# What happens to actors when `main` ends

Status: **PROPOSED** 2026-12-31, for the language owner to confirm (S-68). No
chapter settles this today. Chapter 13 gives the stop order for a supervisor's
subtree, but not when a program starts stopping, and `language/actor-spawns-effect-v1.md` says a parent that
ends "cancels or drains" its children, without saying which.

## The rule

**1. When `main` returns, actors keep working until no work is left.** Work is:

- a message a mailbox has accepted whose receive has not finished, whoever
  sent it, including mail actors send each other after `main` returned
- a receive or start hook that is running or suspended, for example on a
  timer, on I/O or on a reply
- mail the runtime has promised to deliver later, such as from a timer. A
  repeating timer counts until it is cancelled.

An actor that is only waiting for mail is not work. A handle someone still
holds is not work either. Mailboxes stay open during this time, so sends
between working actors are accepted as usual.

**2. Actors that never run out of work keep the program running.** This is how
a server runs. There is no default time limit. The program ends when the actors
stop themselves or the host stops the process.

**3. When no work is left, actors stop one at a time, and a child always stops
before the actor that created it.** Newest first gives this order, because a
child is always created after its creator. A restarted actor must keep its
original place. If it were counted as new, it would stop before the children it
already had. This matches chapter 13, which retires children in reverse
registration order and descendants before ancestors.

Each actor refuses new mail, runs `tear_down`, and retires. Mail that a
`tear_down` sends to an actor that is still open is accepted and finished before
the next actor stops, so a child can hand its last results to its parent. This
differs from chapter 13's shutdown of a supervisor's subtree, which refuses new
mail for the whole subtree first. Nothing is in progress here, so there is no
need to.

**4. The program then ends with the value `main` returned.** An actor failure
that its supervisor handled does not change that value.

**5. `stop! a` affects only `a`.** It refuses new mail, finishes the mail it has
already accepted, runs `tear_down` and retires. It does not wait: use
`await a.get_done()` for that. Called in `main`, it does not end the program.

**6. When `main` fails, the program stops without finishing the queue.** This
covers a panic and an uncaught throw or raise. No new receive starts. Running
receives stop at their next suspension point, and suspended ones are cancelled
with their `defer` blocks run. Queued mail is dropped and counted in the
diagnostic. State and mail that were already committed stay committed. Actors
then run `tear_down`, newest first, under a time limit, and the program ends
with a failure status.

**7. If the remaining work can never continue, the program fails.** An example
is two actors that each await a reply from the other, with no timer or I/O
pending. A runtime that can prove this must report which receives are stuck and
end with a failure status. One that cannot prove it keeps waiting.

## For compiler authors

Use one count for the whole program. Add one when a mailbox accepts a message,
and subtract one when its receive has settled. Mail that a turn sends must be
added **before** the turn that sent it is subtracted. Otherwise the count can
touch zero while a message is on its way, and the program ends early.

Checking that every mailbox is empty is not enough. It misses suspended
receives and mail about to be sent.

## Why

- `send` returning success means the mailbox accepted the message. Dropping it
  because `main` happened to finish first would make a small program's output
  depend on timing.
- Closing every mailbox when `main` returns breaks work in progress: an actor
  finishing its last message can no longer send the result on.
- Node.js [exits when no work is left](https://nodejs.org/api/process.html).
  Akka goes further: the system
  [runs until it is terminated](https://doc.akka.io/libraries/akka-core/current/coordinated-shutdown.html),
  so a short program must stop it by hand.
- After a panic in `main`, finishing the queue could take forever, for example
  with a server actor, and the failure would never be reported.

## What the compilers do today

Checked 2026-12-31 on local development builds, with small programs.

| Case | Cranelift | .NET |
|---|---|---|
| `main` returns while actors still send to each other | finishes the mail | finishes the mail |
| `main` returns, one receive suspended for 3 seconds | waits, then `tear_down` | waits, then `tear_down` |
| three actors, stop order | newest first | newest first |
| an actor created by another actor's receive | child stops first | child stops first |
| `tear_down` sends mail to an older actor | delivered before that actor stops | delivered before that actor stops |
| `stop!` with one receive suspended and one message queued | finishes both | finishes both |
| `main` panics, one receive suspended for 3 seconds | ends at once, no `tear_down` | **finishes the receive**, `tear_down`, then fails |

So both follow rules 1, 3 and 5 in these cases, and neither follows rule 6
fully. LLVM's source uses the counter and stop order described here, but was not
run. Java was not run. Rule 7, repeating timers and the stop order after a
restart were not tested on any.

## Not settled here

- The time limit for `tear_down` in rule 6, and the exact failure status.
- What a failure that reaches the root supervisor after `main` returned does to
  the program's status.
- A call that ends the program immediately.
- Whether a `tear_down` may create an actor while the program is ending.
- Durable actors, whose stored mail outlives the process.
