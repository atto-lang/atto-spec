# Cleanup of an actor's other receives before it restarts

Status: **IN USE** since 2027-01-01. The owner was asked about the choices below and
left them to the implementers, so the compilers follow this page. The owner can
still change any of it.

An ordinary actor can have several receives waiting at once. When one of them
fails, the actor restarts. This page says what happens to the others.

## What already holds

- A panic inside an actor runs no `defer` and no `finally` in that actor (owner,
  2026-12-27).
- Cancelled code runs its `defer` and `finally`.
- A restart is a new incarnation. Nothing of the old one runs in it
  ([chapter 13](../spec/13-supervisor-hierarchies.md)).
- State and mail that a turn committed stay committed.

## The rule

**1. After an uncaught `throw!` or `raise!`, the other receives clean up
first.** The turn that failed is undone. The actor begins no new receive. Its
other receives are cancelled where they wait, so their `defer` and `finally`
run, and so do those of the tasks that they started. When all have ended, the
actor restarts. An actor that fails too often and is not restarted does the same
before it ends.

**2. After a panic, no other receive cleans up.** They are dropped with the
actor's memory. Exhausting the stack counts as a panic.

**3. Mail that waits in the mailbox is kept** for the restarted actor.

**4. A cleanup that already runs goes on to its end.** A receive may be in its own
`finally` or `defer` when another one throws. That cleanup is not cut short, as
[the unwind rules](../language/defer-recover-unwind-v1.md) already say. After it,
the receive stops at its next wait. The same holds for a task that is cancelled,
and when the program ends.

## Three choices

Something had to happen in these cases, and the implementations chose this.

| | Chosen | The alternative |
|---|---|---|
| **A. What the cleanup writes and sends** | It counts. State that a cleanup writes is there after the restart, and its messages are delivered. | Undo it all. Then a cleanup could not release a seat in the actor's own state or tell another actor that it gave up. |
| **B. A panic in such a cleanup** | It ends the rest of the cleanup of that actor, and the actor restarts. | The other receives still clean up. That contradicts "a panic runs no cleanup in that actor". |
| **C. Time** | The cleanup before one restart has 5 seconds. What still waits then is dropped, and the actor restarts. | No limit. Then one cleanup that never ends keeps the actor from ever restarting. |

Chapter 13 already asks for a bounded cleanup, and says that what does not finish
is marked `cleanup_incomplete`. Choice C gives the bound a number.

## When `main` fails or the process is told to stop

[What happens to actors when `main` ends](program-end-after-main-v1.md), rule 6,
says that suspended receives are cancelled and that `tear_down` then runs, newest
first, under a time limit. Three details were open:

- **SIGTERM does the same as a failed `main`.**
- **No `tear_down` begins before every actor's receives have ended.** A `tear_down`
  can therefore rely on the cleanup of its own actor and of its children.
- **The limit is 5 seconds for everything together**: the cleanup of all receives
  and tasks, and all `tear_down` hooks. So if one cleanup uses up the time, no
  `tear_down` runs. Giving `tear_down` a limit of its own would avoid that, and
  would make a stuck program take up to twice as long to end.

A cleanup may start tasks and wait for them, also while the program ends. Those
tasks are not cancelled with the rest.

## What the compilers do

Checked 2027-01-02 with the same programs on each. Graal does the same as Java.

| | Cranelift and LLVM | .NET | Java |
|---|---|---|---|
| Others clean up after a throw | atto-source.llvm#2912 | yes | atto-source.java#4338 |
| Nothing cleans up after a panic | yes | yes | yes |
| `tear_down`, newest first, when `main` fails | atto-source.llvm#2912 | yes | atto-source.java#4371 |
| A cleanup that already runs goes on | atto-source.llvm#2912 | yes | atto-source.java#4338 |
| `on_start` and `tear_down` may wait | atto-source.llvm#3055 | yes | atto-source.java#4428 |
| `get_done()` fails, and says why, when the actor failed for good | atto-source.llvm#3064, atto-source.cranelift#1474 | atto-source.net#1593 | atto-source.java#4487, atto-source.graal#193 |
| Exit status after an actor has failed for good and `main` returned | 2 | 2 | the value of `main` |

A saved actor on LLVM does not restart. When it throws, its tasks clean up, and
then nothing of the turn is saved. atto-source.rs has neither restarts, `finally`
in actors nor `tear_down`, and refuses such programs.

## What a failed actor tells those who wait for it

`get_done()`, `get_ready()` and `await spawn` fail when the actor has failed for good.
The error can be caught like any other, for example with `trap!`, and its message names
the actor and the original error:

| What happened | Message |
|---|---|
| The last restart was used up, or `tear_down` failed | `actor Worker failed: no 4` |
| `init` or `on_start` failed | `actor Worker failed to start: no start` |
| The cause was not an error of the program | `actor Worker failed` |
| It was stopped before it was ready | `actor Worker stopped before it was ready` |
| It was cancelled with `cancel()` (Java and Graal) | `actor Worker was cancelled` |

A cause is quoted only if the program itself threw it, raised it or gave it to
`panic!`. The text of an error inside the runtime is for its host, not for the program.

## Hooks that wait

`susp on_start` and `susp tear_down` may wait, and may start tasks. Every compiler
with actors in the table does this, except that an `init` with arguments cannot wait
on Java.

- While such a hook runs, the actor takes no mail and no upgrade.
- `spawn` starts the actor at once, also when nothing is sent to it or waits for it
  (on Java since atto-source.java#4517).
- The actor is ready when `on_start` has ended. If it fails, the actor never becomes
  ready and ends.
- A stop is graceful, and `stop! worker` and `worker.stop()` mean the same: an
  `on_start` that still waits gets to its end, the accepted mail is handled, and then
  `tear_down` runs, so READY succeeds only when `on_start` really ended. On Java and Graal
  `worker.stop()` does this since atto-source.java#4517 and atto-source.graal#202; LLVM
  has only `stop! worker`.
- Only `worker.cancel()` or the end of the program cancels an `on_start` that waits.
- A wait ends a step here too: what the hook wrote is kept, and its messages go out.
- A stop does not wait for `tear_down`. `await actor.get_done()` does.

## Not settled here

- **The exit status after an actor has failed for good.** The compilers differ, see
  the table. Status 2 is proposed here: with the value of `main`, a program that
  lost an actor looks like a success.
- Whether a program can set the 5 seconds, per actor or for the whole program.
- Supervisors that stop several children for one failure (`#one_for_all`,
  `#rest_for_one`).
