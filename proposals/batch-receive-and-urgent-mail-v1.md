# Batch receive and urgent mail v1

**Status: TARGET, accepted 2027-01-01.** The language owner accepted the recommended answers in
section 7 ([decision](../decisions/2027-01-01-batch-receive-and-urgent-mail.md)). Sections 3 to 6 hold
the details, which the owner can still change. No backend has built this.

This page adds two things to the actor mailbox:

- **Batch receive:** a receive can take more waiting messages and handle them together.
- **Urgent mail:** an actor can name message variants that start before its other mail.

They are proposed together because both decide which message starts next. Restart and hot
upgrade depend on that order.

It builds on [chapter 05](../spec/05-actors-and-state.md) (mailboxes),
[chapter 18](../spec/18-runtime-guarantees.md) (commit, restart and order) and
[chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md) (hot upgrade).

## 1. Why

Large actor systems build both by hand.

| System | What it does |
| --- | --- |
| CouchDB | The database writer [takes the compatible writes](https://github.com/apache/couchdb/blob/d463712/src/couch/src/couch_db_updater.erl#L279) already in its mailbox and commits them together |
| EMQX | The subscription helper [collects waiting registrations](https://github.com/emqx/emqx/blob/b9b9079/apps/emqx/src/emqx_broker_helper.erl#L303) up to a batch size |
| RabbitMQ | [`gen_server2`](https://github.com/rabbitmq/rabbitmq-server/blob/2c0aae3/deps/rabbit_common/src/gen_server2.erl) is a copy of Erlang's `gen_server` that adds message priorities, among other changes. Its queues [handle acks before new messages](https://github.com/rabbitmq/rabbitmq-server/blob/2c0aae3/deps/rabbit/src/rabbit_amqqueue_process.erl#L1893), and the source notes that an ack should always reduce memory use |

An Atto actor cannot do either today. It handles one message per receive, and all DATA mail
waits in one line. CONTROL is separate, but it belongs to supervisors and is not for
application messages.

A queue actor shows the harm. When its mailbox is full of new messages, the acks that would let
it free memory wait behind them, or are refused as `Full`.

## 2. Example

```atto
define enum QueueMsg {
  Publish { id: int },
  Ack { id: int }
}

#[mailbox_capacity(1024), urgent_mail(QueueMsg.Ack, capacity: 64)]
define serial actor Queue receives QueueMsg as
  state {
    let int waiting: 0;
  }

  receive(ActorMail<QueueMsg> mail): void using state.read, state.write {
    val rest = mail.take_following(63, |next| -> true);
    val count = 1 + rest.length;
    val change = match mail.value over
      on QueueMsg.Publish { id } -> count,
      on QueueMsg.Ack { id } -> 0 - count
    end;
    self.handle_state(critical-write |s| -> { s.waiting = s.waiting + change; });
  }
end
```

- Acks start before waiting publishes, and 64 places are kept for them.
- `take_following` returns up to 63 more messages of the same kind of mail, so one receive
  handles up to 64. Here every message in `rest` has the same variant as `mail`, because each
  queue holds one variant.
- Senders do not change. They still call `queue.send(QueueMsg.Ack { id: 7 })`.

## 3. Batch receive

```text
mail.take_following(limit, |next| -> condition) -> Array<ActorMail<T>>
```

`mail` is the message the receive started with. The result does not include it.

1. **From the front only.** The runtime looks at the next waiting message in the same queue as
   `mail`. If the condition is true, it takes the message and looks at the next one. It stops at
   the first message that does not match, at `limit`, or when none is waiting.
2. **Never skips.** A message behind one that does not match stays where it is. This keeps
   order, and avoids searching a long mailbox.
3. **Never waits.** An empty result is normal. To gather more mail, an actor must use a timer.
4. **`limit` is a positive constant** known at compile time. It bounds the work of one receive.
5. **The condition is pure.** It borrows the message for reading. It cannot use actor state,
   send, spawn or `await`.
6. **Not inside `handle_state`.** The call changes the mailbox, so it stands outside the block,
   like a send.
7. **A taken message has started.** It leaves the mailbox exactly as if a receive had started
   with it. It keeps its own sender, `sequence` and reply. A request that is not answered settles
   with a typed failure, as it does today.
8. **Only delivered mail is visible.** A message whose sender has not committed is not in the
   mailbox yet.

The receive still has one commit rule: each step commits all its state changes and mail
together ([S-67](../spec/18-runtime-guarantees.md#commit)).

### When a batch fails

Chapter 18 says that the message that was running is not redelivered. The same rule
applies to every message in the batch:

- the failed step is undone;
- no message in the batch runs again;
- each waiting caller gets a typed failure, and the supervisor's record lists every lost message;
- mail that was not taken carries over in order.

So one bad message can lose up to `limit` messages. An actor that cannot accept that should use a
small limit, or check messages before it changes state. Section 7 (Q2) has the alternative that was not chosen.

## 4. Urgent mail

```text
#[urgent_mail(Variant, ..., capacity: N)]
```

The attribute goes on the actor. It names one or more variants of the enum the actor receives.

1. **Two queues.** Named variants go to the urgent queue and all others to the normal queue. The
   queue follows from the variant, and the sender cannot choose it.
2. **Urgent starts first.** When the actor can start a message, it takes the oldest urgent one.
   If there is none, it takes the oldest normal one.
3. **Normal mail is never starved.** While normal mail is waiting, at most 8 urgent messages in a
   row may start before one normal message does. Messages taken by `take_following` count, so it
   also stops there. The count continues after a restart or a hot upgrade. Otherwise an urgent
   message that keeps failing could hold back normal mail without limit. Normal mail that is held
   for an upgrade does not count as waiting (section 5). The number 8 is a starting point and has
   not been measured.
4. **A running receive is not interrupted.** An urgent message waits for the current step, or in
   a `serial` actor for the whole receive. A smaller batch limit means a shorter wait.
5. **Reserved room.** `capacity` is required, and is part of `mailbox_capacity`, not added to it.
   Above, normal mail can use 960 places and urgent mail 64. When a queue is full, a send to it
   returns `Full`. Neither queue borrows room from the other.
6. **Still DATA.** Urgent mail carries no authority and never passes CONTROL.

### What happens to order

Chapter 18 proposes that mail from one sender arrives in the order its turns commit. With this
attribute, that holds **within each queue**. Between queues, an urgent message may start before an
older normal one from the same sender.

That is safe for an ack, because the message it answers has already been handled. It is unsafe
for a message that depends on earlier normal mail. If a sender sends `Publish` and then `Cancel`,
an urgent `Cancel` can arrive before the `Publish` it refers to. Such an actor must handle that
case, or leave `Cancel` in the normal queue.

An actor without the attribute has one queue and behaves as it does today.

## 5. Restart, upgrade and other features

| Feature | Rule |
| --- | --- |
| Restart | Mail that had not started keeps its queue and its order |
| Hot upgrade, old mail (chapter 27, rule 19) | "The last old message" is found in each queue separately. Generation N handles each queue up to that message, using the rules above. Mail behind it waits for generation N+1, with one exception in the next row. Normal mail that waits for the switch does not count toward the limit of 8. If it did, more than 8 old urgent messages could never finish |
| Hot upgrade, urgent mail | While old mail is left in the normal queue, generation N keeps handling urgent mail, including urgent mail that arrives meanwhile. Generation N can read all of it, because other mail is refused during an upgrade. The limit of 8 keeps the wait finite. When no old mail is left in either queue, urgent mail waits for the switch |
| Hot upgrade, batches | `take_following` takes only messages that generation N may start |
| Hot upgrade, mail not committed yet | It counts as queued. If only generation N can read it, the switch waits until the sender's step commits it or fails |
| Hot upgrade with policy **cancel** | Old mail that is left is a reported loss in both queues. A runtime that recognises it by position needs one position for each queue |
| Finding out whether all mail is handled | Count the unfinished messages. The highest `sequence` handled is not enough, because urgent mail may finish before older normal mail |
| Hot upgrade that changes the attribute | At the switch, waiting mail is sorted into the new queues in the order it was delivered, so two messages of one variant never change places. If a queue is then over its capacity, nothing is dropped, and new sends get `Full` until there is room |
| `durable` actors | `take_following` is a compile error in v1. [Chapter 22](../spec/22-persistent-actors-and-storage.md) gives each message its own transaction, and [one transaction per step](durable-actor-step-transactions-v1.md) is not decided. The runtime may still write several commits to disk together, as chapter 22 allows. Urgent mail is allowed, and a stored message keeps its variant and so its queue |
| Ordinary actors with overlapping receives | The rules decide which message starts next. They do not decide which receive finishes first |
| Turn budget | A batch is one turn and has one turn's time budget |
| Deterministic replay | A trace must record how many messages each `take_following` returned, because that depends on when mail arrived |
| Hardware actors, and any target without support | Reject the program. Never ignore the attribute or the call |

### Ownership and memory

Each taken message moves into the receive's own frame, and is released when the receive ends
unless it is moved out with `take!`. Payload bytes stay charged to the actor until then. The
array holds at most `limit` entries, so a batch needs no unbounded allocation and no collector.

### Security

The receiver decides what is urgent. A hostile sender that floods the actor with urgent messages
can fill only the urgent places, and cannot stop normal mail because of rule 3 in section 4.

## 6. Errors and tests

Code names are proposed.

| Program | Result |
| --- | --- |
| `limit` is zero, negative or not a constant | `E_MAIL_BATCH_LIMIT` |
| The condition uses state, sends, spawns or awaits | `E_MAIL_BATCH_CONDITION` |
| `take_following` inside `handle_state`, or in a `durable` actor | `E_MAIL_BATCH_CONTEXT` |
| `urgent_mail` names something that is not a variant of the received enum, or the actor does not receive an enum | `E_URGENT_MAIL_VARIANT` |
| `urgent_mail` names every variant, or one twice | `E_URGENT_MAIL_VARIANT` |
| `capacity` is missing, not positive, or not below `mailbox_capacity` | `E_URGENT_MAIL_CAPACITY`. A spawn option that lowers `mailbox_capacity` too far is refused at spawn |

Every backend that claims support runs the same compiled programs. None of these has run.

| ID | Expected |
| --- | --- |
| BR01 | Waiting `A1 A2 B1 A3`, condition "is A", receive starts with `A1`: takes `A2` only. `B1` then `A3` follow |
| BR02 | Nothing waiting: empty result, without pausing |
| BR03 | More waiting than `limit`: exactly `limit` taken, and the rest keep their order |
| BR04 | Failure before the first `await`: no state change or mail from the step remains, all batch messages are reported lost, and the next message runs |
| BR05 | Failure after an `await`: the earlier step stays |
| BR06 | Each request in a batch gets its own reply. One left without a reply fails and the others succeed |
| BR07 | A sender's uncommitted message is not taken |
| UM01 | Urgent and normal mail waiting: urgent starts first, and each queue keeps its order |
| UM02 | A constant flow of urgent mail: a normal message starts after at most 8 urgent ones, with and without batches |
| UM03 | Normal queue full: a normal send gets `Full` and an urgent send is accepted. The reverse also holds |
| UM04 | Mailbox full: a supervisor's stop still arrives |
| UM05 | Restart: mail that had not started keeps its queue and order |
| UM06 | Upgrade with old mail in both queues: generation N handles each queue up to its last old message, and nothing is lost |
| UM07 | Upgrade that makes `Ack` urgent while acks are waiting: older acks still start before newer ones |
| UM08 | An urgent message that fails and restarts the actor, again and again, while normal mail waits: the limit of 8 still holds |
| UM09 | Upgrade with more than 8 old urgent messages and normal mail that is not old: the urgent ones all run on generation N, and then the upgrade completes |
| UM10 | Upgrade while a sender has not committed a message only generation N can read: the switch waits, and the message runs on generation N |
| UM11 | Upgrade with policy cancel, old normal mail left, and a new urgent message: the old mail is reported lost and never reaches generation N+1 |
| UM12 | Upgrade with old mail only in the normal queue: urgent mail that arrives meanwhile starts on generation N, ahead of the normal mail |
| UM13 | After an upgrade the actor fails, and a message only generation N can read is sent while it restarts: `send` returns an error and the restarted actor never gets it |

Chapters 05 and 18 and rule 19 of chapter 27 carry the matching rules.

**Model.** A [Rust model](https://github.com/atto-lang/atto-model-checker.rs/pull/8) tries every
order of sends, receives, batches, failures and one upgrade for a few messages. The rules on this page
hold there. It is a bounded search, not a proof, and says nothing about any backend.

**Grammar.** Nothing new is needed. `take_following` is an ordinary call and `urgent_mail` an
ordinary attribute, and `grammar/grammar.ebnf` accepts the whole example above. The formatter needs no
new rule.

## 7. Decisions

The owner accepted Q1 to Q6 on 2027-01-01. Q7 came up later the same day, and the owner said to go
ahead with the recommendation.

| # | Question | Decision | Alternative, not chosen |
| --- | --- | --- | --- |
| Q1 | How does an actor get a batch? | Call `take_following` inside the normal receive. Chapter 05 stays as it is: `receive` takes exactly one `ActorMail<T>` | A second form, `receive(ActorBatch<T> batch)`. The batch is visible in the signature, but unrelated messages arrive together and chapter 05 must change |
| Q2 | What happens to the other messages when a batch fails? | All are lost and reported, as for any running message | Put them back and run them one at a time, so only the bad message is lost. This loses less, but it reruns messages that had started, which chapter 18 rules out, and it costs a second restart |
| Q3 | How many levels of priority? | Two queues | Numbered levels. RabbitMQ's queues use several, from 0 to 9, but each extra level weakens order further |
| Q4 | Who decides what is urgent? | The receiving actor, by variant | The sender, for each message. This needs a permission, or every sender will mark its mail urgent |
| Q5 | How many urgent messages in a row? | 8 on every backend. Not measured yet | Let each actor set it |
| Q6 | Names | `take_following` and `urgent_mail` | `take_more`, `priority_mail` |
| Q7 | During an upgrade, does generation N keep handling urgent mail while old normal mail is left? | Yes. In the model, with ten normal messages waiting, an urgent one starts first. The upgrade takes longer, by at most 8 urgent messages for each old normal one | Hold it until the switch. The urgent message then starts after all ten |

## 8. Left out of v1

- Skipping over messages that do not match. CouchDB does this. With the rule here, mixed mail
  gives smaller batches.
- Waiting a short time for a batch to fill.
- Priority between actors. This page orders mail within one actor.
- Urgent mail for actors that do not receive an enum.
