# Decision 2027-01-01 — Batch receive and urgent mail

**Status:** Normative from 2027-01-01. Resolves S-77 and S-78. The language owner was asked six
questions and accepted the recommended answer to each. Those answers are the rulings below. The
details were chosen to complete them, and the owner can change them.

## Rulings

1. **A receive can take more waiting messages.** It calls `mail.take_following(limit, condition)`.
   `receive` still takes exactly one `ActorMail<T>`; there is no batch form of it.
2. **A failed batch is not redelivered.** Every message in it counts as the message that was
   running. All are lost and reported, including the ones that did nothing wrong.
3. **An actor has at most two mail queues,** urgent and normal. There are no numbered levels.
4. **The receiving actor decides what is urgent,** by naming variants of the enum it receives. A
   sender cannot choose.
5. **At most 8 urgent messages in a row** may start while normal mail is waiting, on every
   backend. The number has not been measured, and a measurement may change it.
6. **The names** are `take_following` and `urgent_mail`.

```atto
#[mailbox_capacity(1024), urgent_mail(QueueMsg.Ack, capacity: 64)]
define serial actor Queue receives QueueMsg as
  receive(ActorMail<QueueMsg> mail): void {
    val rest = mail.take_following(63, |next| -> true);
    handle_batch(take! mail, take! rest);
  }
end
```

## Details

Sections 3 to 6 of the [proposal](../proposals/batch-receive-and-urgent-mail-v1.md) give the full
rules, the compile errors and the tests. The ones that matter most:

- `take_following` takes messages from the front of the same queue, stops at the first that does
  not match, and never waits.
- Urgent mail has its own places inside `mailbox_capacity`. Neither queue uses the other's.
- Mail from one sender keeps its order within a queue, and not between queues.
- The count of urgent messages in a row continues after a restart and after a hot upgrade. It counts
  only while normal mail is able to start.
- In a hot upgrade, each queue finishes its old mail separately. While old normal mail is left, the old
  code also keeps handling urgent mail. The owner was asked about this after a model showed the cost
  of the other answer, and said to go ahead with the recommendation.
- A `durable` actor cannot call `take_following` yet, because its messages are stored one
  transaction at a time.

## Why

Large actor systems build both by hand. Without them, an actor cannot commit waiting work
together, and a full mailbox can hold up the very messages that would empty it. The proposal has
the sources and the alternatives.

Ruling 2 follows [chapter 18](../spec/18-runtime-guarantees.md), which does not rerun a message
that had started, because it may be what caused the crash. The cost is that one bad message can
lose up to `limit` messages.

## Conformance obligations

- Accept and run BR01 to BR07 and UM01 to UM07 from the proposal as compiled programs.
- Reject each program in its table of errors before any code is emitted.
- A backend without support rejects the call and the attribute. It never ignores them.

No backend has built this. Host-only models are not guest evidence.
