# Event-sourced actor storage v1: the bytes every compiler shares

**Status: REPLACED (2026-12-31)** by [version 2](event-sourced-storage-v2.md), which
still uses sections 1 to 3 of this page. atto-source.java and atto-source.llvm wrote this
format before. No compiler writes it any more, and none can convert its files.

An event-sourced durable actor can be compiled by one Atto compiler today and by
another tomorrow. Its stored events must keep their meaning. This page fixes the
stored bytes, the order of the steps around them, and what may change in an actor
that already has data. [Event-sourced actors v1](event-sourced-actors-v1.md)
defines the semantics, and section 9 lists where this format falls short of it.

- Test vectors: [`vectors-v1.json`](../conformance/event-sourced-storage/vectors-v1.json)
- Obligations: [`event-sourced-storage-v1.json`](../conformance/event-sourced-storage-v1.json)

`MUST`, `MUST NOT` and `MAY` are used as in RFC 2119. All integers are big-endian.
Every digest is SHA-256. A digest stored as text is 64 lowercase hex digits.

## 1. Which actors this covers

```atto
define durable actor Counter implements EventSourced<int, int, int> as
  state { let int total = 0; }
  pure decide(int total, int change): Result<Array<int>, string> {
    if (change == 0) { return Ok([]); }
    return Ok([change]);
  }
  pure apply_event(int total, int change): int { return total + change; }
end
```

The three type arguments are the state, command and event types. Each is `int`,
`bool`, `string`, or a record or enum whose fields all have one of those three
types. A compiler MUST reject any other type. Lists, nested records, `double` and
optional fields have no encoding in v1.

## 2. Type text

Each type has one text form. Event types are stored in this form, so it never
changes:

| Type | Text (`\n` is one newline byte) |
|---|---|
| Scalar | `int`, `bool` or `string` |
| Record | `record\nbalance:int,closed:bool\n` |
| Enum | `enum\nDeposited{amount:int}\nClosed{}\n` |

- Fields are sorted by their text `name:type`, comparing ASCII bytes. A colon sorts
  after the digits, so `line1:int` comes before `line:int`. Source order does not matter.
- Enum cases keep their source order, because the position is stored.
- Names match `[A-Za-z_][A-Za-z0-9_]*`. Names are unique within their record, case or enum.
- A record or case has at most 64 fields, and an enum has 1 to 256 cases. A record
  has at least one field.
- The text has no spaces, and does not contain the name of the record or enum.

## 3. Values

| Type | Bytes |
|---|---|
| `int` | 8 bytes, two's complement |
| `bool` | 1 byte: `00` or `01` |
| `string` | 4-byte length in bytes, then that many bytes of UTF-8 |
| Record | The fields in type-text order, with nothing between them |
| Enum | 4-byte position of the case, counted from 1, then its fields |

A value has exactly one encoding. A reader MUST reject missing bytes, extra bytes,
other `bool` bytes, and UTF-8 that is invalid, overlong or encodes a surrogate. It
reports `CORRUPT_VALUE`, or `UNKNOWN_CASE` for a case position outside the type.
Strings are stored as given, without Unicode normalization.

## 4. Commands and their results

**Command bytes** identify a command, so that a retry can be recognized. Only their
digest is stored.

| Command type | Command bytes |
|---|---|
| `int` | The encoded value |
| `bool`, `string` | The type text encoded as a `string`, then the encoded value |
| Record | The text `record {balance:int,closed:bool,}` encoded as a `string`, then the fields |
| Enum | The text `enum Deposited{amount:int,}` encoded as a `string`, then the fields without the case position |

Every field in that text ends with a comma, including the last one. Because the text
names the case and its fields, reordering enum cases does not break an old retry,
and a command whose shape changed can never match an old one.

**Result bytes** are stored with each command:

1. the state after the command, encoded as in section 3;
2. the digest of the state's type text (32 bytes);
3. the *replay rules* (32 bytes).

The **replay rules** are a digest of everything that replay depends on: the state
type, the initial state and `apply_event`. They let an owner start from the last
stored state, without reading every event.

- If any of these could make replay give a different state, the replay rules MUST change.
- `decide` and the command type MUST NOT be part of them.
- The digest covers a compiler's own form of the code, so its input MUST start with
  a name used by that compiler alone and a version. Two compilers then never
  produce the same rules. Java uses `atto-replay-v2`.

Early Java versions wrote shorter results: 8 bytes (an `int` state), or 40 bytes
(an `int` state and replay rules). A reader MUST NOT start from these. It MAY use
their state when it answers a retry, if the state type is still `int`.

## 5. Tables

The store is one SQLite database with `journal_mode=WAL` and `synchronous=FULL`. A
writer MUST read both settings back and refuse to start if either is different. The
exact statements are in `schema` in the test vectors.

| Table | Key | Other columns |
|---|---|---|
| `fences` | `tenant`, `actor` | `epoch` |
| `command_v2_heads` | stream | `version` of the newest event |
| `command_v2_events` | stream, `version` | `op_id`, `schema`, `payload` |
| `command_v2_event_digests` | stream, `version` | `digest` |
| `command_v2_event_types` | stream, `schema` | `type` (type text) |
| `command_v2_receipts` | stream, `op_id` | `command_hash`, `first_version`, `last_version`, `event_count`, `result_bytes` |
| `command_v2_receipt_proofs` | stream, `op_id` | `events_digest`, `result_digest` |

A *stream* is (`tenant`, `actor`, `slot`). `actor` is the entity, such as
`account-42`. `slot` is the actor's declared name, a dot and its state field, such as
`BankAccount.account`. Renaming either one therefore starts a new, empty stream.

Tenant, actor, slot and operation ID are 1 to 128 bytes of NFC-normalized UTF-8.
They MUST NOT be blank or contain control characters. An implementation that cannot
check normalization MUST refuse non-ASCII text.

**Digests:**

- `command_hash` is the digest of the command bytes.
- `result_digest` is the digest of the result bytes.
- `events_digest` is the digest of the ASCII text `[schema,["event","event"]]` without
  spaces. `schema` is decimal, and each event is padded standard base64.
- An event's `digest` covers these parts in order. *Prefixed* means a 4-byte length first.

| Part | Form |
|---|---|
| `atto-command-v2-event-v1` | prefixed |
| tenant, actor, slot, operation ID | each prefixed |
| version | 8 bytes |
| schema | 4 bytes |
| payload | prefixed |

These digests find damaged data. They do not stop someone who can write to the
database, because that person can also replace the digests.

**Event types.** `schema` counts the event types that a stream has used, from 1 to at
most 1024. The type is stored before the first event that uses it, in the same or an
earlier transaction. A stream that has events but no stored type holds `int` events
with `schema` 1. Rows in `command_v2_event_types`, both digest tables and
`command_v2_receipts` are never changed or deleted.

## 6. Order of steps

**To store a command**, one transaction does all of this or none of it:

1. Check that the epoch in `fences` is the writer's own. Otherwise: `STALE_EPOCH`.
2. Look up the operation ID. The same command returns the stored result and writes
   nothing. A different command: `OP_ID_CONFLICT`.
3. Check that the head is the version the owner decided on. Otherwise: `VERSION_CONFLICT`.
4. Write the events with the next versions, their digests, the head, the receipt
   and its proof.

**To handle a command**, an owner:

1. looks up the operation ID before it calls `decide`;
2. calls `decide`;
3. calls `apply_event` for every new event, in memory. If this fails, the command is
   refused and nothing is stored. A stored event that cannot be applied would stop
   every later start;
4. stores the events and the new state as above;
5. changes its own state, and only then replies.

One command has at most 256 events. Its command bytes, events and result bytes
together are at most 1 MiB. A refused command, and a command without events, are not
stored, so a retry runs `decide` again.

**To start**, an owner:

1. stores a higher epoch than any earlier owner. It does this before it reads;
2. checks the event type (section 7);
3. reads the newest command and checks its digests. If the last 64 bytes of its result
   are the owner's own state type digest and replay rules, it starts from that state;
4. otherwise starts from the initial state and applies every event, from version 1;
5. accepts commands.

An owner MUST NOT start if an event, type, receipt or digest that it reads is missing,
damaged or out of order. A start from stored state reads only the newest command, so
damage to older events is found by the next full replay. Events may be read in pages,
so a long stream can still start.

## 7. Changing an actor that has data

| Change | What happens |
|---|---|
| `decide`, or the command type | The stored state stays valid. No replay. |
| `apply_event`, the initial state or the state type | The next start applies every event again, with the new code. |
| New enum cases at the end of the event type | Allowed. The next stored event gets a new `schema`. |
| Any other change to the event type | The owner does not start: `EVENT_TYPE_CHANGED`. |
| The actor's name or its state field's name | A new, empty stream. The old events stay where they are. |

- **Events are read with the current type.** This is safe because a type can only grow
  at the end, so every old position and field means the same.
- **Going back to an older version** works if its event type is one the stream already
  used and no newer case was stored. Otherwise the owner stops with `UNKNOWN_CASE` and
  does not skip the event.
- **A retry of an old command** after the state type changed is still answered as
  committed. The old state cannot be read, so the reply has no state and says
  `STATE_TYPE_CHANGED`.

There are no upcasters in v1. To change an event, add a new case and keep the old one.

## 8. Moving an actor to another compiler

The new owner takes a higher epoch and starts as in section 6. Its replay rules
differ, so its first start applies every event. After its first stored command it
starts from stored state again. Moving back works the same way.

This is correct only if both compilers give the same result for `apply_event`. Integer
overflow is therefore an error and never wraps, and `apply_event` cannot use `double`,
time, random values or any other input.

A compiler that does not implement this page MUST NOT open these tables. The
`native_command_v2_*` tables in atto-source.llvm are an older, separate format, and
neither format reads the other.

## 9. Where this falls short of event-sourced actors v1

| Requirement | In this format |
|---|---|
| Section 5: each event's digest includes the previous one | Missing. Each event has its own digest, and versions have no gaps, but there is no chain. |
| Section 5: the writer's epoch is stored with each event | Missing. The epoch is checked at the write but not kept. |
| Section 6: outbox rows in the same transaction | Missing. |
| Section 4: a rule for commands without events | Defined in section 6: they are not stored. |
| Section 10: event type IDs are not just source names | Met. The stored ID is a position, and the recorded type fixes its meaning. |
| Section 10: upcasters | Not offered. |

[Version 2](event-sourced-storage-v2.md) proposes the chain, the epoch and the outbox,
in the tables of an existing journal. It does not change the `command_v2_*` tables.

## 10. Evidence

In atto-source.java, [#4144](https://github.com/atto-lang/atto-source.java/pull/4144),
[#4153](https://github.com/atto-lang/atto-source.java/pull/4153) and
[#4156](https://github.com/atto-lang/atto-source.java/pull/4156) implement this format.
Their tests kill the owner process at random moments.
[#4163](https://github.com/atto-lang/atto-source.java/pull/4163) simulates power loss on
Linux.

The Java runtime produced the test vectors. `tests/event-sourced-storage-v1.test.mjs`
computes the same bytes and rows with separate code. That checks this page against one
compiler. It does not show that a second compiler follows it.
