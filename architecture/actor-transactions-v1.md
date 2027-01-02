# Transactions over several actors v1

**Status: PROPOSED (2027-01-01).** The owner approved the form of `transaction.commit`
and `BankAccount.ref_for(key)` (section 1) on 2027-01-01. The rest of this page is a proposal. What exists is in section 8.

A transfer changes two accounts. This page says how a program changes several event-sourced
actors together, so that all of them change or none does, also after a crash. It uses the
actors of [event-sourced actor storage v2](event-sourced-storage-v2.md) and adds no syntax
to the language. `MUST`, `MUST NOT` and `MAY` are used as in RFC 2119.

## 1. For programs

```text
import transaction from std.distributed.transaction;

const alice = BankAccount.ref_for("alice");
const bob = BankAccount.ref_for("bob");

const result = await transaction.commit("transfer-17", [
  alice.command(Command.Withdraw({ amount: 5 })),
  bob.command(Command.Deposit({ amount: 5 })),
]);
```

- **The actors stay as they are.** `decide` and `apply_event` do not know whether a command
  is part of a transaction.
- **`ref_for(key)`** names an actor, as in [keyed actors](../language/actor-registry-v1.md).
  It does not wait, and it does not say that the actor exists.
  That page has it as a method of a directory. `BankAccount.ref_for(key)` is short for the
  directory that the runtime has for this actor type, in the tenant and namespace of the program.
- **`command(value)`** pairs the actor with one command. It does nothing else. The commands
  of one transaction can be for actors of different types.
- **`commit(operation_id, commands)`** waits until the answer is stored.
- **`submit(operation_id, command)`** is the same for one command. It stores exactly what a command
  of a host program stores (storage v2), and nothing of section 3.
- **The operation ID makes a repeat safe.** After a lost answer, the program calls `commit`
  again with the same ID and the same commands. They are then not done a second time.
- **Where the actors are does not change the program.** The runtime uses one commit if
  it can, and otherwise the steps in section 4.

A transaction MUST NOT be started in `decide`, `apply_event` or `effects`, which are pure.

## 2. Results

| Result | Meaning | Stored | Same ID again |
|---|---|---|---|
| Committed | Every actor has changed | Yes | The same answer, and no change |
| Refused | At least one `decide` returned `Err`. No actor has changed. | Yes | The same refusal, also if it would be accepted now |
| Conflict | The ID was used with other commands or other actors | No | |
| Fault | A command is invalid, a function overflowed, or a limit was exceeded | No | Decides again |
| Unavailable | An actor cannot be reached, or belongs to a new owner | No | Decides again |
| OutcomeUnknown | Nobody can say yet whether it is stored | Maybe | Gives the answer |

- A refusal says which actors refused, and gives the reason of each.
- If the runtime fails after it has passed the commands to the journal, and it does not know
  what the journal did, the result MUST be `OutcomeUnknown` and not `Unavailable`.
- Every actor decides, also after another one has refused. So the list of reasons is complete.
- The order of the commands has no meaning. A repeat can have another order.
- The same actor twice is a fault, and so are no commands or more than 64. The limits of one
  command (storage v2, section 7) hold for the whole transaction.

In a program, the result is an enum of `std.distributed.transaction`:

```text
define pub class Refusal as
  pub val int index;      // which command it was, counted from 0
  pub val String reason;
end

define pub enum CommitResult {
  Committed,
  Refused { refusals: Array<Refusal> },
  Conflict,
  Fault { reason: String },
  Unavailable { reason: String },
  OutcomeUnknown
}
```

## 3. One file, or one group of nodes

If all actors are in one journal, the transaction is **one** append to all of them. It needs
one flush to disk, or one Raft entry. No reader of the journal sees only a part of it.

For each actor, the append stores the same rows as a command of this actor alone, with the
transaction's operation ID. Two fields are different:

| Field | Value |
|---|---|
| Request | The digest `atto-transaction-v1`. For each actor, sorted by stream, its parts are the stream and the 32-byte digest of its command bytes. |
| Reply | `01` if accepted. In a refused transaction, `02` and the reason for an actor that refused, and `03` for each other one. |

The journal stores the request as the digest `atto-journal-request-to-all-v1`. Its parts are
the digest `atto-journal-request-v1` of the request, and then all streams in sorted order.
So each receipt belongs to exactly these actors, and it cannot be taken for the receipt of
one command.

The order of the steps is that of storage v2, section 4, each for all actors before the next.
In a refused transaction there are no events and no effects, for any actor.

If a journal has the receipt of some of the actors but not of all, it is damaged, and the
owner MUST stop.

## 4. Several files or groups

Two-phase commit, without a separate coordinator. One actor of the transaction is its
**home**: the first one by the number of its journal, and then by the bytes of its stream.
So transactions over the same actors have the same home, and two transfers in opposite
directions cannot wait for each other.

1. All actors decide. The others store their change as a promise (`prepare`), with the name
   of the home. A promise is not visible. Until the decision, this actor takes no other command.
2. If all have promised, the home appends its own change. **This is the decision.**
   If one actor refused or could not promise, the home stores a cancellation instead.
3. The others follow what the home has stored.

- **The home's receipt is the decision**, and receipts are permanent. So there is nothing
  else to store, to replicate, or to recover. A home in a Raft group is as reliable as a
  coordinator in a Raft group.
- **Who has promised never decides alone**, however long the home is silent. A new owner of
  that actor finds the promise, asks the home, and then follows.
- **Anyone who owns the home can end an open transaction** by storing the cancellation. If the
  home has already committed, this is refused.
- Several actors in one journal are one participant, with one promise for each of them in
  one commit.
- **Nobody waits for another transaction.** If an actor has promised something else, the
  one who needs it ends that other transaction first: it asks the home, and cancels there if
  there is no decision. It MUST NOT keep promises of its own in the meantime.
- **The answers are those of section 2**, as if all actors were in one journal. In particular,
  an operation ID that one of the actors has used for something else is a `Conflict`.

**Open transactions end by themselves.** If a program dies between steps 1 and 3, nobody may ever
ask for the actors that have promised. So every running program looks for such actors in its
journals, from time to time, and then does what a new owner does. It cannot know if the program
that started the transaction is still there. So it MUST leave an actor alone that it has not
found waiting for the same transaction in an earlier look, at least 5 seconds before. If that
program was only slow, it gets `Unavailable` and can try again.

**A cancellation is for good, but `Unavailable` is not.** A program that gets `Unavailable`
can send the same operation ID again, and it can then commit. So the home stores why it has
cancelled, and a cancelled try is not the end of the operation:

| Reply of the home | Meaning | Same ID again |
|---|---|---|
| `04`, then the stream and the reason of each actor that refused, each with its length | Refused | The same refusal |
| `05` | This try was given up, and nothing has changed | The next try |

The first try has the operation ID itself. Try `n` has the ID `attempt ` followed by the digest
`atto-transaction-attempt-v1` of the operation ID and `n`, as 64 lowercase hexadecimal digits, so
that the longest operation ID can be tried again too. Its request is the digest
`atto-transaction-attempt-v1` of the request in section 3, the operation ID and `n`. A new try
MUST NOT start before the home has cancelled the one before.

**Every actor has to know the operation ID.** An actor that could not promise has not stored it,
and would accept the same ID for something else. So before a later try, each of the others
stores a cancellation with the operation ID itself and the reply `05`. And before a refusal is
reported, also one that was stored earlier, each of the others stores one with the reply `03`.
Until that is done the answer is `Unavailable`. If one of them has used the ID for something
else, that came first, and the answer is `Conflict`.

**Where an actor lives.** A program names its journals in a fixed order. The number of an
actor's journal, from 0, is the digest `atto-journal-place-v1` of its namespace, its actor type
and its key, of which the first 8 bytes are a number, modulo the number of journals. Each
journal stores its own place and their number, and the program MUST NOT start with another order
or another number. Moving actors to more journals is not decided.

A program that knows only one journal would start an actor again that lives in another one. So
a file that is one of several has `user_version=16`, and such a program refuses it. A file that
already has actors MUST NOT become one of several. A group of computers cannot tell, so every
program that uses it has to know this section first.

[std.distributed v1](std-distributed-v1.md) proposed a coordinator with its own Raft group for
this case. This page proposes to replace that. Three-phase commit is still not offered.

**What others can see.** Between steps 2 and 3, one actor has changed and another has not
yet. A program that must not see this reads both accounts in a transaction.

## 5. Effects

An effect of a transaction is stored with it, and is sent only after the commit. Its ID is that
of storage v2, section 6, so it is different for each actor. In section 4, an actor's effects
become visible in step 3.

## 6. Owners

Every actor in the transaction needs an owner, and each append checks the epoch of each of
them. If one actor has a new owner, the whole transaction is refused. The other actors go on.

After an unknown outcome, no actor of the transaction may take another command until the
outcome is known.

## 7. Not decided

- Who opens the actors of a transaction that are on other computers, and how long it waits.
- Reading several actors at one moment without changing them.
- Actors that are saved as a state and not as events.

## 8. What exists

Read or run on 2027-01-02.

- **The journal.** atto-eventlog.rs commits to several streams of one file or one group
  ([#20](https://github.com/atto-open-infra/atto-eventlog.rs/pull/20),
  [#22](https://github.com/atto-open-infra/atto-eventlog.rs/pull/22)), and between files and
  groups as in section 4 ([#23](https://github.com/atto-open-infra/atto-eventlog.rs/pull/23)).
  A test with two groups of five nodes stops a transfer at every step
  ([#28](https://github.com/atto-open-infra/atto-eventlog.rs/pull/28)).
- **LLVM** has sections 1 to 4 for Atto programs: one file ([#3010](https://github.com/atto-lang/atto-source.llvm/pull/3010)), several
  computers ([#3059](https://github.com/atto-lang/atto-source.llvm/pull/3059)), and several files or groups
  ([#3060](https://github.com/atto-lang/atto-source.llvm/pull/3060)). Every running program ends open transactions that it finds
  ([#3103](https://github.com/atto-lang/atto-source.llvm/pull/3103)). For groups, the nodes need a change that is still a draft
  ([atto-eventlog.rs#39](https://github.com/atto-open-infra/atto-eventlog.rs/pull/39)).
- **The library file** is [atto-common-source#710](https://github.com/atto-lang/atto-common-source/pull/710).
- **Cranelift** runs the same programs ([#1501](https://github.com/atto-lang/atto-source.cranelift/pull/1501)). There, an open transaction
  is finished only when someone uses one of its actors.
- **.NET.** A C# program can do section 3 with `CommitAsync`
  ([#1564](https://github.com/atto-lang/atto-source.net/pull/1564)), through the C interface of the LLVM runtime. That interface can
  also do section 4 for files ([#3120](https://github.com/atto-lang/atto-source.llvm/pull/3120)), and a draft uses this from C#
  ([#1614](https://github.com/atto-lang/atto-source.net/pull/1614)). Atto programs cannot do it there yet.
- **Java.** Atto programs can do section 3 for one file, in a draft
  ([#4530](https://github.com/atto-lang/atto-source.java/pull/4530)). Section 4 is missing.

Shared rows: [`transaction-vectors-v1.json`](../conformance/event-sourced-storage/transaction-vectors-v1.json),
stored by the Rust journal. `tests/actor-transactions-v1.test.mjs` computes them from this page.
Obligations: [`actor-transactions-v1.json`](../conformance/actor-transactions-v1.json).
