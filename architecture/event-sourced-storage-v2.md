# Event-sourced actor storage v2: one journal for one disk or five nodes

**Status: PROPOSED (2026-12-31).** atto-source.llvm, atto-source.java and
atto-source.cranelift write this format on one disk. Actors from LLVM and Cranelift also run
on five nodes. The journal under it is
[atto-eventlog.rs](https://github.com/atto-open-infra/atto-eventlog.rs).

**Owner decisions (2026-12-31).** A refusal is final for its operation ID (section 1).
Actors send messages after a commit through an interface named `Publishes` (section 6).
The rest of this page is a proposal.

[Version 1](event-sourced-storage-v1.md) has its own tables, and its section 9 lists
what it lacks: a digest chain, the writer's epoch, an outbox and stored refusals. The
journal in atto-eventlog.rs has all four, and already runs on one disk or on five
nodes through Raft. Version 2 therefore stores actors **in that journal** and adds no
table to it. An actor then moves from one disk to five nodes without a new format.

- Test vectors: [`vectors-v2.json`](../conformance/event-sourced-storage/vectors-v2.json)
- Obligations: [`event-sourced-storage-v2.json`](../conformance/event-sourced-storage-v2.json)

Sections 1 to 3 of version 1 (types, type text and values) and its *command bytes*
apply unchanged. `MUST`, `MUST NOT` and `MAY` are used as in RFC 2119. Integers are
big-endian and digests are SHA-256.

## 1. What changes for a program

| | Version 1 | Version 2 |
|---|---|---|
| `decide` returns `Err` | Not stored. A retry decides again. | Stored. A retry gets the same refusal. |
| `decide` returns no events | Not stored | Stored |
| Retry of an accepted command | Version and old state | Version only (section 5) |
| Sending something after a commit | Not possible | `effects` (section 6) |
| Who wrote an event | Unknown | The owner's epoch is stored and covered by the chain |

**A refusal is final for its operation ID.** To try again, for example after a
deposit, the caller uses a new ID. This costs one disk write for each refusal, and the
receipt is kept forever.

**A fault is not a refusal.** If `decide`, `apply_event` or `effects` overflows,
panics or exceeds a limit, nothing is stored. The same ID can succeed once the program
is fixed.

## 2. The journal

The [journal contract](https://github.com/atto-open-infra/atto-eventlog.rs/blob/main/docs/CONTRACT.md)
gives the rules for epochs, appends and receipts. A file on one disk is a SQLite
database with `user_version=1`, `journal_mode=WAL`, `synchronous=FULL` and
`fullfsync=ON`. A writer MUST read these back and refuse to start if one is different.
The exact statements are in `schema` in the test vectors. A file that is one of several
journals has `user_version=16` ([transactions, section 4](actor-transactions-v1.md)).

| Table | One row for each | What it holds |
|---|---|---|
| `streams` | actor | Owner's epoch, version of the newest event, its digest |
| `events` | event | Epoch, operation ID, `kind`, `schema`, payload, digest |
| `operations` | command | Digest of the request, version after it, number of events, reply |
| `outbox` | effect | Payload, and whether its receiver has confirmed it |
| `snapshots` | actor | The newest saved state |
| `prepared` | actor that waits for a decision | The change that it has promised, in a [transaction between journals](actor-transactions-v1.md) |

Writers add `prepared` and its trigger to files that do not have them. The trigger refuses a new
event for an actor that waits, also from a program that does not know the table. Both are in the
[source of the journal](https://github.com/atto-open-infra/atto-eventlog.rs/blob/main/src/prepared.rs)
and not yet in `schema`.

A replicated journal has the same tables and two more. Only its Raft node may write
that file. An owner sends the node commands instead.

**Stream.** `id` is the byte `01`, then the tenant, the Atto namespace and the actor
type, each encoded as a `string`, then the byte `01` and the key as a `string`. The
actor type is the declared name, a dot and the state field, such as
`BankAccount.account`. The key names the entity, such as `account-42`. Each part is
limited to 128 bytes and follows the rules for names in version 1, section 5.

**The source file MUST name the namespace**, with `use namespace a.b;`. A compiler MUST
refuse an event-sourced actor without it. Elsewhere the folder gives the default, but here
moving the file would then give the actor another ID, and it would start empty.

**Digests.** Each digest covers a name, one zero byte, and then its parts. Every part
has an 8-byte length in front of it.

| Name | Parts |
|---|---|
| `atto-journal-genesis-v1` | stream |
| `atto-journal-request-v1` | request |
| `atto-journal-request-to-all-v1` | digest of the request, then every stream, sorted. For [transactions](actor-transactions-v1.md). |
| `atto-transaction-v1` | for each actor, sorted by stream: stream, digest of its command bytes. For transactions. |
| `atto-journal-event-v1` | previous digest, version, epoch, operation ID, `kind`, `schema`, payload |
| `atto-journal-snapshot-v1` | digest of the event it follows, version, epoch, `schema`, state |

Versions and epochs have 8 bytes, `kind` and `schema` have 4. The digest before the
first event is the genesis digest, so each event's digest depends on the stream and on
every event before it. This finds damaged, missing and reordered events. It does not
find an old copy of the whole file, and it does not stop someone who can recompute the
chain.

## 3. Events

| Field | Value |
|---|---|
| `kind` | 0 for a type declaration. Otherwise the position of the enum case, counted from 1, or 1 if the event type is not an enum. |
| `schema` | The number of the newest type declaration, counted from 1 |
| Payload | The encoded value, without the case position |

**Type declarations.** Before an owner stores the first event of a type, it stores an
event with `kind` 0, the next `schema` number, and the type text as its payload. It
does this in the same append. It declares again whenever its event type differs from the
newest declaration, also if the stream used that type before.

The declaration is an event so that it is in the chain, reaches every replica, and
reaches a reader before the first event that needs it. It also takes a version, so the
first command of a new actor ends at version 2. Callers MUST NOT count commands by
version.

## 4. Commands

One append stores a command:

| Field | Value |
|---|---|
| Operation ID | The caller's, 1 to 128 bytes |
| Request | The 32-byte digest of the command bytes |
| Expected version | The version that `decide` saw |
| Events | Declaration if needed, then the events. None for a refusal. |
| Reply | `01` if accepted. `02` and the text of `Err`, encoded as a `string`, if refused. `03` if only another actor of the same transaction refused. |
| Outbox | The effects, in order |

An owner handles a command in this order:

1. Look up the operation ID. If it is stored with the same request, answer from the
   reply. A different request is `CONFLICT`.
2. Call `decide`.
3. For each event, call `apply_event` and then `effects`, in memory.
4. Append. If the outcome is unknown, repeat the same append until one succeeds. Until
   then, the owner MUST NOT take another command. It MAY stop instead, and then answers
   that the outcome is unknown.
5. Change its own state, then answer.

An owner MAY skip step 1 and let the append find the stored operation, because
`decide` changes nothing. If `decide`, `apply_event` or `effects` then faults, it MUST
look the ID up before it answers with the fault.

**After a commit that failed**, finding nothing proves nothing. SQLite may have written the
commit to its log without a flush, and it can come back after a crash. Only a later commit
that succeeds settles it. If the repeated append finds the command stored, this attempt
stored it only if the stored version is the expected version plus the events of this
append. Otherwise it was stored long before, and the answer is a duplicate.

## 5. Starting

An owner:

1. Takes the stream with a new epoch, and only then reads. On one disk, one transaction
   reads the stored epoch and stores the next one, so that two owners cannot get the
   same. On five nodes, Raft gives the epoch.
2. Starts from the snapshot if its replay rules and state type are the owner's own.
   Otherwise it starts from the initial state at version 0.
3. Reads every later event, checks the chain up to the stored head, and applies it.
4. Checks each declaration. Its number is one higher than the last, which the snapshot
   gives if the start used one. Its type text is the
   owner's, or one of the two continues the other with more enum cases. Otherwise the
   owner stops with `EVENT_TYPE_CHANGED`.
5. Checks each other event. Its `schema` is the newest declaration's. If its `kind` is
   not a case of the owner's type, the owner stops with `UNKNOWN_CASE`.

It accepts commands only after all of this. It never skips an event.

**Snapshots.** `schema` is 1. The state bytes are:

1. the replay rules (32 bytes);
2. the digest of the state's type text (32 bytes);
3. the number of the newest declaration (4 bytes) and the digest of its type text (32 bytes);
4. the encoded state.

The replay rules are those of version 1, section 4, and MUST also change when the event
type does. An owner MAY save a snapshot at any time after the first event. It is only a
shortcut: a start with and without it MUST give the same state. A start from a snapshot
does not check older events.

**The state after an old command** is not stored. The events up to that version give it.

## 6. Effects

An actor that sends something after a commit also implements `Publishes`:

```text
interface Publishes<State, Event, Effect> {
  pure effects(State after, Event event): Array<Effect>;
}
```

The stream's owner calls it once for each new event, with the state after that event. It never calls it during replay.
The effect type follows the same rules as an event type. An outbox payload is the
effect's type text encoded as a `string`, then the encoded value.

**Delivery.**

- Only the current owner delivers, and only after the commit. A new owner continues with
  the effects that are not confirmed.
- Delivery can repeat. An effect is confirmed when its receiver has stored it.
- Effects are sent oldest first. One that fails does not hold back the others, so a
  receiver MUST NOT depend on the order.

**Effect ID.** Each effect has an ID: the digest named `atto-effect-v1` over stream,
operation ID and position (8 bytes), as 64 lowercase hex digits. Positions in a command
start at 0. When the receiver is an event-sourced actor, the sender MUST use the effect
ID as the operation ID. The receiver then changes its state once, however often the
effect arrives. Its refusal is a stored answer too, and confirms the effect.

Two accounts can thus transfer money without a lock: the first stores `Withdrawn` and an
effect, and the second stores `Deposited` under the effect's ID. If the second refuses,
the sender receives that answer and needs a command that returns the money. The
runtime does not do that by itself.

## 7. Limits

| Item | Limit |
|---|---|
| Events in one append, with declarations | 256 |
| Effects in one append | 256 |
| One event, effect, reply or snapshot | 64 KiB |
| One append in total | 1 MiB |
| One append on five nodes, in total | 4,096 bytes today |

The last limit comes from atto-consensus. It also applies to type text, so an actor with
a large event type cannot move to five nodes yet. A command beyond a limit is a fault.

## 8. From version 1

A version 2 owner MUST NOT open the version 1 tables. A separate program copies one
actor: it reads each version 1 command in order, and appends its events under the same
operation ID with reply `01`. The stored command digest, as 32 bytes, is the request, so
old retries are still recognized. Versions change, because declarations take one.

## 9. What this does not decide

- **Who may take a stream.** The caller brings the epoch on one disk. On five nodes, a
  lease only holds other owners back; the epoch decides who can write.
- **Retention.** Nothing is ever removed.
- **Transactions over several actors** at one moment. [Actor transactions v1](actor-transactions-v1.md)
  proposes them. Effects give a sequence of separate commits, and others can see the state
  between them.

## 10. Evidence

The Rust journal stored the rows in the test vectors.
`tests/event-sourced-storage-v2.test.mjs` computes the same rows from this page with
separate code.

atto-source.llvm and atto-source.java run compiled actors through the same steps and compare
every row. They have also taken turns on one file, with each other and with the Rust
journal. Both survive killed processes and cut power on Linux without losing or repeating a
command.

atto-source.cranelift uses the runtime of atto-source.llvm and passes the same tests. Its
actors gave the same results as those of LLVM on millions of random values.

Actors from LLVM and Cranelift also passed the killed-process tests on five nodes
(ESSTORE2-15). Actors from LLVM passed them when power and network cables were cut too. All
five nodes were on one computer there, each with its own virtual disk and network address.
