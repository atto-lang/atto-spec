# Every `await` commits

**DECIDED 2026-12-31 by the language owner (S-67):** every `await` commits, for
ordinary and `serial` actors alike. [Chapter 18](../spec/18-runtime-guarantees.md#commit)
has the rule. This page gives the reasons and the details. Parts marked **WORKING
CHOICE** or **OPEN** can still change.

## The rule

An `await` splits a receive into steps. When a step ends, its `handle_state`
changes and its mail are committed together. If a later step fails, only that
step is undone.

```atto
define actor Orders as
  state { let int count = 0; let ActorRef<Log> log; }
  susp receive(ActorMail<int> mail): void using state.read, state.write {
    val log = self.handle_state(critical-read |s| -> s.log);
    self.handle_state(critical-write |s| -> { s.count = s.count + 1; });
    log.send(mail.value);
    val stock = await check_stock();
    if stock eq 0 do panic! new Error("out of stock"); fi
  }
end
```

The `await` commits the new count and delivers the message to `log`. The panic
undoes only what came after it, which here is nothing. If `check_stock` itself
fails, the count and the message stay too, because the error appears after the
`await`. The awaited expression is evaluated in the step that the `await` ends.

Every actor reads and changes state through `handle_state`, `serial` actors
included. A serial actor may need less locking for it, or none.

**The end of a `handle_state` block does not commit.** It only releases access to
the state. A block cannot contain an `await`, a send or a spawn
([rule](../language/explicit-concurrency-progress-v1.md)), so committing there
could keep a new count and lose the message that reports it.

## Stacks, execution contexts and continuations

This follows [chapter 25](../spec/25-receive-invocation-stacks.md). Each live
receive has its own logical stack and execution context. An `await` creates
neither. It is a resume point of the same stack, and a compiler may store the
paused frames as a state machine.

At an `await`:

1. The awaited expression is evaluated and the operation starts.
2. The step commits: state changes become current, and mail is delivered.
3. The receive pauses if the operation has not finished, and its thread is free.
4. The continuation resumes the same stack, once, possibly on another thread.
   It starts a new step.

Step 2 happens before the continuation can resume and before another receive can
use the state. A commit cannot fail halfway, because each send reserved its
mailbox room when it was made.

| | Lives in | At a commit | The step fails | The receive is cancelled while paused | The actor restarts |
|---|---|---|---|---|---|
| Parameters, locals, resume point, `defer` list | The receive's own frame | Not affected | Discarded | `defer` blocks run, then discarded | Discarded, for every receive of the old incarnation |
| Committed state | The actor's heap | Replaced by the new state | Kept | Kept | Kept, and loaded by the new incarnation |
| The current step's state changes | The actor's heap | Become current | Undone | None: a paused receive has nothing uncommitted | Undone |
| The current step's mail | Held by the runtime | Delivered | Dropped, and its reserved room released | None, as above | Dropped |
| Mail already delivered | The target's mailbox | - | Kept | Kept | Kept |

What follows from this:

- **A failure ends more than the step.** It restarts the actor. By default that
  also ends the actor's other receives, paused ones included. Their finished
  steps stay and their messages are not redelivered.
- **A panic inside an actor runs no `defer` blocks.** After a throw or raise they
  run on the failing receive's stack, as part of the failing step, so their
  state changes and mail are undone with it.
- **Locals can go stale.** A resumed receive must read state again.
- **A value moved out of state into a local is not put back.** If an `await`
  commits the move and a later step fails, the value is gone with the frame.

**OPEN:** what `defer` blocks may commit when a receive is cancelled.
Recommended: the cleanup is one step of its own, and commits if it completes.

## An `await` that does not pause

It commits as well. This follows from the decision that every `await` commits.
Committing only when the receive really pauses would let a failure undo more or
less depending on how fast something finished.

Neither compiler does this today. In a small test program, a receive changes
state, sends, awaits and then panics:

| Awaited operation | Cranelift | .NET |
|---|---|---|
| A timer of 5 ms | committed | committed |
| A timer of 0 ms | **undone** | committed |
| An actor that is already ready | **undone** | **undone** |

A commit does not need a pause, so an `await` on finished work can still continue
without giving up its thread.

## Receives that run at the same time

**WORKING CHOICE (S-70).** The language owner asked for a rule here and can change
this one. [Chapter 25](../spec/25-receive-invocation-stacks.md) lets several
threads run receives of one ordinary actor at once. `handle_state` stops two
blocks from overlapping, but a block's changes are not committed until its step
ends. In between, another receive could:

- read a change that is then undone, and commit or send something based on it
- change the same field between this step's read block and its write block, so
  that one of the two updates is lost

**Rule:** a receive never sees another receive's uncommitted state. A step of a
receive that may change state (`using state.write`) takes the state for itself at
its first `handle_state` and keeps it until the step ends. Steps of read-only
receives may share the state. Work before the first use, and work in receives
that do not use state, can run in parallel. Methods and child Tasks that use
state follow the same rule.

### Waiting and deadlock

A step that needs the state while another holds it waits in line, first come,
first served, so readers cannot starve a writer. While it waits:

- its thread is free to run other work
- nothing is committed, because waiting for the state is not an `await`
- a receive that is cancelled leaves the line, and its uncommitted mail is dropped
- if the holder fails, the actor restarts and the waiting receive ends with it

**This rule adds no deadlock**, within one actor or between actors, because a step
that holds the state never waits for another receive, Task or actor:

- Waiting for a reply, a Task, a channel or room in a full mailbox must be an
  `await`. The step commits and lets go of the state first. A plain send to a full
  mailbox reports `FULL` instead of waiting.
- Waiting for a `Mutex` with `lock_async` is already an
  [`await`](../language/mutex-async-lease-and-suspension-v1.md), even when written
  `using m.lock_async()`, so it commits. `lock()` never waits.
- A receive that may write takes the state for writing at once. Two receives that
  both start as readers and then ask to write would wait for each other forever.
- An actor's state is never visible to another actor, so no step can hold two.

A small model checks this over every schedule of every pair of receives with up
to four operations: [`step-state-ownership-model.test.mjs`](../tests/step-state-ownership-model.test.mjs).
Breaking the rule in three ways, by letting go of the state too early, by
upgrading, and by keeping it while waiting for a `Mutex`, fails there. The model is
hand written and is not evidence about any compiler.

Programs can still deadlock in ways that have nothing to do with this rule. Two
`serial` actors that each await a reply from the other wait forever, and so can
two that each await room in the other's full mailbox.

A step that never ends holds the state forever. The turn deadline in
[chapter 18](../spec/18-runtime-guarantees.md) covers that.

### Cost of the rule

The cost is that a long step holds the state. The simplest implementation is to
run one step of an actor at a time. The .NET runtime and the C++ runtime shared
by LLVM and Cranelift appear to do that, from reading their source. The other
option is a private copy for each step and a conflict check at the end, which
needs a rule for retrying.

## Cost, and whether commits can be delayed

**In memory, a commit cannot be delayed or debounced past its `await`:**

- a request would not leave, so its reply could never arrive
- other receives would see old state, or state that might still be undone
- a failure would undo a different amount of work depending on timing

**It can be made cheap instead**, without changing behavior:

- skip the commit when the step changed nothing and sent nothing
- keep the old value the first time a step changes a field. A commit then only
  forgets those old values, and a failure puts them back. The cost follows what
  changed, not the size of the state. .NET already keeps undo data and skips
  unchanged state; the shared C++ runtime goes through every field at each commit
- for large values, swap in a new version instead of copying

**Writing to disk is separate.** Plain actors never do it. For `durable` actors,
[chapter 22](../spec/22-persistent-actors-and-storage.md) already allows several
commits to be written together, as long as each reply and each outgoing message
waits until its own record is stored. A crash then loses only work that nobody
was told about.

A true debounce, which writes later and lets replies and mail go first, is
weaker. A crash of the process loses every commit since the last write, while
others may already have acted on them. It should be an explicit choice with a
stated limit on how much can be lost, never the default.

## Durable actors

This page covers actors that keep state in memory only. A `durable` actor stores
one transaction per message ([chapter 22](../spec/22-persistent-actors-and-storage.md)),
which does not fit mail that leaves at each `await`. That is proposed separately
and does not affect the rules here.

## Options considered

| | A. Commit at every `await` (chosen) | B. Commit only when the receive ends | C. B for `serial` actors, A for the rest |
|---|---|---|---|
| Failure after an `await` | Work before the `await` stays | All of it is undone | Depends on the actor |
| Ordinary actors | Overlapping receives share one committed state | Each receive needs its own copy, and a rule for two that change the same field | As A |
| Mail sent before the `await` | Delivered at the `await` | Held until the receive ends | Depends on the actor |
| Send a request, then await the reply | Works | Never finishes: the request is not delivered until the receive ends | Never finishes in a `serial` actor |
| Long receives | Progress is kept, and reserved mailbox room is released at each `await` | A slow `await` holds room in every target mailbox, so other senders see `FULL` | As B in a `serial` actor |
| Compiler and runtime work | Small: commit at an `await` that does not pause | A redesign of ordinary actors | Small for receives alone |

C could let a request leave early so that its reply can arrive. The other actor
would then have acted on work that may still be undone, and the language would
need a rule for which sends count as requests.

C also costs more than it first appears. A serial actor's independent methods
and child Tasks may run while its receive is suspended ([chapter 27](../spec/27-atomics-and-receive-only-serialization.md)).
Under C they would either see uncommitted state, or change the committed copy and be
overwritten when the receive ends. C also makes `serial` mean two things: one
receive at a time, and a different failure rule. Adding the word to a working
request/reply actor would hang it.

## Other systems

| | While a handler waits | After a failure |
|---|---|---|
| Akka | A handler does not suspend. An async result comes back [as a message](https://doc.akka.io/libraries/akka-core/current/typed/interaction-patterns.html), and other messages may be handled first | A restarted actor's [state is created from scratch](https://doc.akka.io/docs/akka/current/general/actors.html). The failing message is [not put back](https://doc.akka.io/docs/akka/current/general/supervision.html) |
| Erlang | A process waits in its own `receive`, and other messages stay queued | A supervisor starts a new process, which builds its state again. [Signals are sent asynchronously](https://www.erlang.org/doc/system/ref_man_processes.html), so earlier ones stand |
| Orleans | By default a grain finishes one request before the next, like `serial`. A reentrant grain [interleaves requests at each await](https://learn.microsoft.com/en-us/dotnet/orleans/grains/request-scheduling), like an ordinary actor | Stored state changes only where the code [calls `WriteStateAsync`](https://learn.microsoft.com/en-us/dotnet/orleans/grains/grain-persistence/) |

None of these undoes work across a wait by default. Atto already promises more:
each step is all or nothing.

## Advice to programmers

**State must make sense at the end of every step, and in an ordinary actor must
be read again after an `await`.** The proof rules in
[`lean/actors`](https://github.com/atto-lang/atto-spec/tree/main/formal/verification/lean/actors)
require exactly this, for both kinds of actor. The model runs one step of an
actor at a time, so it does not cover steps that overlap.

If all-or-nothing receives prove necessary, add them later as their own opt-in
that rejects awaiting a reply and independent methods.

## Not settled here

`select` and channel operations that wait must commit, or the deadlock argument
above fails. No compiler was checked for this.

## Related gap: message sequence numbers

Runtimes are adding `mail.sequence`. A send takes its number when it is
accepted, and the message arrives when the turn commits. A receiver can then see
a higher number before a lower one, and a failed turn leaves a gap. The
specification did not define `mail.sequence`, so nothing told programmers to
expect this. The rule proposed in chapter 18:

> `mail.sequence` identifies an accepted send to this mailbox. Numbers are never
> reused. They may have gaps, and mail from different turns may arrive out of
> number order. Do not use a gap to detect lost mail.

Alternatively, number messages when they are published. Order and gaps then
behave as readers expect, but `send` cannot return the number.

Mail from one sender to one mailbox arrives in the order the sender's turns
commit, and within a turn in the order it was sent. When one turn starts after
another has committed, its mail always arrives later. Two overlapping turns can
land in either order, and there is no order between senders or across mailboxes.
This is [proved for the actor model](https://github.com/atto-lang/atto-spec/tree/main/formal/verification/lean/actors),
which runs one step of an actor at a time. A backend that runs several in
parallel ([chapter 25](../spec/25-receive-invocation-stacks.md)) must publish
turns to a mailbox in the order they commit.

## Evidence

Programs were run on local development builds of the Cranelift and .NET backends
on 2026-12-31. LLVM and Java were not run.

- `await-commits` moves 10 between two fields with a 5 ms wait in between, then
  fails. Both printed a total of 10 before and 0 after.
- `failed-turn-send` finishes a `handle_state` block and a send, then fails with no
  `await`. Both undid both.
- `await-already-done` is the program behind the table for an `await` that does
  not pause. Both compilers fail it today.

All are in `fixtures/actor-turns` in `atto-platform-conformance`.
