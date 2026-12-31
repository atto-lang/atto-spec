# Durable actors: one transaction per step

**PROPOSED 2026-12-31.** Not decided, and not built by any backend. It would
change the transaction rule in [chapter 22](../spec/22-persistent-actors-and-storage.md).

## The problem

Chapter 22 handles each message of a `durable` actor as one storage transaction.
That works for a receive with no `await`. Actors now commit at every `await`
([atto-spec#1212](https://github.com/atto-lang/atto-spec/pull/1212)), so mail
leaves before the message is finished. If the process then crashes, the message
is still pending in storage. It runs again and sends that mail twice.

Holding the mail until the end of the receive does not help. A receive that sends
a request and awaits the reply would wait forever.

## The rule

A **step** runs from the start of a receive, or from its last `await`, to the next
`await` or the end of the receive. **Each step of a durable actor is one storage
transaction.**

| Transaction | Records |
|---|---|
| First step | The message is started, plus the new state and the step's outgoing mail |
| Each later step | The new state and the step's outgoing mail |
| Last step | Also that the message is finished, and its reply |

A receive with no `await` has one step, which is first and last. It works exactly
as chapter 22 says today.

1. Each transaction checks the activation epoch and the expected state version,
   and moves the version forward by one, as chapter 22 requires.
2. It is identified by the delivery ID and the step number. If the outcome is
   unknown, the runtime looks that up instead of running the step again.
3. Until storage confirms it, no mail or reply leaves, the awaited work does not
   start, the receive does not resume, and no other receive sees the new state.
4. If storage reports that it failed, the step is undone and the supervisor is
   told.
5. Only state is stored. A paused receive's locals and resume point never are.

## After a failure

| What happened | State and mail | The message |
|---|---|---|
| The process crashes before the first step is stored | Unchanged | Runs again from the start |
| The process crashes later | Everything stored so far stays, and its mail is still delivered | Does not run again. Its remaining steps are lost |
| The actor fails, by a panic or an uncaught error | The failed step is undone | Marked as failed, and does not run again |

When a message was started but not finished, recovery marks it interrupted, gives
a waiting caller a typed failure, and tells the supervisor. This matches how an
ordinary actor restarts
([chapter 18](../spec/18-runtime-guarantees.md#restarting-a-failed-actor)).

Mail from a stored step may still be **delivered** more than once, because a crash
can hit between delivery and its receipt. It keeps the same ID, so the receiver
can drop the repeat, as chapter 22 says. What this rule prevents is new mail, with
a new ID, for work that was already done. Work outside the actor, such as an HTTP
request, still needs its own idempotency key.

## Writing work that must finish

A crash loses the rest of a message, so work that must survive one should not
sit after an `await`. Store the stage in state and send the actor its own next
message. Both are in the same transaction, so the next stage is never lost:

```atto
define durable actor Order as
  state { let int reserved = 0; }
  // 1 reserves the stock, 2 charges the customer.
  susp receive(ActorMail<int> mail): void using state.write {
    if mail.value eq 1 {
      self.handle_state(critical-write |s| -> { s.reserved = 1; });
      self.send(2);
    } else {
      await charge_once();
    }
  }
end
```

This shows the shape and has not been compiled. The charge can still be
interrupted while it waits, so that stage needs a retry or a timer.

## Cost

A receive with N awaits needs up to N + 1 durable writes instead of one.

- A later step that changed nothing and sent nothing needs no write. The first
  and last always need one.
- Steps of many actors can be written together, as chapter 22 already allows. Each
  still waits for its own record.
- The state stays taken until storage confirms a step, so a slow disk slows an
  actor with several receives.

## Alternatives

| | Per step (proposed) | Per message, mail held to the end | Reject `await` in durable receives | Record and replay |
|---|---|---|---|---|
| Send a request and await the reply | Works | Never finishes | Not possible | Works |
| Same work done twice after a crash | No | No | No | No, if the replay is exact |
| Crash partway through a message | The rest is lost, and reported | The whole message runs again | The whole message runs again | Continues where it stopped |
| What it demands | More writes | - | Splitting every flow into messages | Every receive must be repeatable: clocks, random numbers and all outside results must be recorded |

Record and replay is how workflow engines such as
[Temporal](https://docs.temporal.io/workflows) continue after a crash. It could be
added later as its own opt-in.

## What would change

- **[Chapter 22](../spec/22-persistent-actors-and-storage.md):** the transaction
  invariant and `commit_turn` apply to a step. `commit_turn` also takes the step
  number and whether the message is finished. "Crash after commit" gains the
  interrupted case.
- **[Actor persistence v1](../language/actor-persistence-v1.md):** managed
  checkpoints may also happen between steps, where no state is borrowed. That page
  says only between messages. `persistent` actors, whose developers write the
  hooks, stay as they are.
- **[Durable lifecycle barriers](../spec/durable-lifecycle-barriers-v1.md):** no
  change. Hibernation and handoff still wait until no receive is paused.

## Tests a backend would need

Stop the process before and after each step's transaction, and during an unknown
outcome. Check that the state and the outgoing mail match exactly the steps that
were stored, that a started message never runs again, and that its caller and
supervisor hear about it. As a control, keep the old per-message transaction with
mail leaving at each `await`, and check that the test catches the second mail.
