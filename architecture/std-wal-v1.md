# std.wal v1: one durable log for a node

**Status: PROPOSED / NOT_EXECUTED (2026-12-31).** Library contract only. No
grammar, keyword or compiler change, and no claim that an implementation exists.

**Owner direction (2026-12-31).** Atto programs hold state, and they will often
be part of a replicated or distributed system. The write-ahead log (WAL) must
serve that, and may serve several purposes. The rest of this page is a proposed
reading of that direction.

## 1. Purpose

A node that hosts durable actors, votes in Raft groups and takes part in
transactions has many things to make durable. With a separate log for each, it
pays for several disk syncs per change, and after a crash the logs can disagree.

`std.wal` is one ordered log that they share:

| Use | What it writes | Who reads it back |
|---|---|---|
| Durable actor turns | State or events, consumed message ID, receipt, outbox | Recovery; the new owner after a handoff |
| Ownership fences | The highest accepted `owner_epoch` of a stream | Recovery, before any append is accepted |
| Raft storage | Entries, term and vote, for many groups at once | Raft restart and follower catch-up |
| Transactions | Prepared participants and coordinator decisions | Recovery of in-doubt transactions |
| Replication | Nothing extra: committed records are sent to followers | `owner-plus-k` followers, object-store upload |
| Change feeds | Nothing extra: readers follow committed records | Outbox dispatch, projections, subscribers |

The first four write to the log. The last two reuse what is already there.

## 2. Place in the libraries

| Layer | Knows about |
|---|---|
| `std.wal` | Bytes, streams, positions, checksums, disk sync, retention |
| `std.distributed` ([page](std-distributed-v1.md)) | Epochs, operation IDs, receipts, quorums, transactions |
| `std.theatre.persistence` | Actor state, replay, activation |

Each layer may use the ones above it in this table, never the ones below.
`std.wal` is a flat `std` unit under the
[library layering rules](../language/core-alloc-std-libraries-v1.md). It needs
no actor runtime, network or cluster, so a command-line program can use it.

Most programs should use the journal or a durable actor, not `std.wal` directly.

## 3. Contract

Shape only; not accepted Atto syntax:

```text
open(log_id, limits)             -> Log | CorruptHistory | Unavailable
append(log, batch)               -> Position | Full | Failed
sync_through(log, position)      -> Durable(position) | OutcomeUnknown
read(log, stream, after, limit)  -> Records | Trimmed(first_available) | CorruptHistory
retain(log, reader, position)    -> Retained | Trimmed(first_available)
trim(log)                        -> Trimmed(first_available)
```

- A **batch** holds records for one or more streams. It is written as one frame
  and is the unit of atomicity: after a crash all of it is present or none is.
- A **stream** is one logical history, such as an actor, a Raft group or a
  coordinator. Streams share the file and are otherwise independent.
- A **position** orders frames in one log on one node.

Each frame carries a format version, `log_id`, its position, its length, the
highest position known to be synced when it was written (`synced_through`), and
a checksum over all of these and the payload. The checksum detects accidental
damage. It does not detect tampering.

## 4. Rules

### Durability

1. **Append is not durable.** A caller may report success only after
   `sync_through` returns `Durable` for its position.
2. **Group commit.** One disk sync may cover many waiting batches. Each caller
   waits for its own position. Waiting suspends the caller and never blocks a
   scheduler thread. The log starts no thread of its own.
3. **A failed sync is final for that open log.** Every batch not yet durable
   becomes `OutcomeUnknown`, and later appends return `Failed`. Calling sync
   again and trusting its success is forbidden, because an operating system may
   already have dropped the unwritten data.
4. **Opening does not trust the file cache.** A new process cannot know whether
   the last sync failed. Every open therefore copies the valid records that
   nothing proves durable to a new file and syncs it before serving.

### Recovery

5. **Damaged end.** Recovery stops at the first invalid frame and never shortens
   or changes an existing file. If it stops before syncing a shortened file, a
   power loss can bring the old end back. The new file from rule 4 gets its real
   name only when it is complete and synced. From its first position on, it
   replaces what older files hold.
6. **Damaged middle.** If a later valid frame, or any other durable record,
   shows that the invalid position had been synced, the result is
   `CorruptHistory` and nothing is removed.
7. **Limit of detection.** If the last synced frames are lost and nothing later
   mentions them, the segment alone cannot establish the loss.

### Optional guarded local recovery

A guarded installation records its mode outside the segment directory.
For an advancing sync, flush data first, then write and flush a complete
versioned marker with the log identity, inclusive synced position and
checksum. Replace the previous marker atomically and persist the directory
before acknowledging. An error poisons the writer and leaves the result
unknown. A crash before the reply can leave either complete marker.

Require evidence on every guarded reopen. Missing or damaged evidence,
wrong identity, and a valid prefix ending below the watermark stop recovery
before publication. Apply the same ordering to any additional whole batches
made durable on reopen. The marker establishes a floor only. Rollback of
the entire directory still requires independent evidence. Never downgrade
a guarded log to a writer unaware of the marker.

Recovery may bound segment count, record count and aggregate stream key
bytes independently of append limits. Count duplicate keys and overlapping
segments. Report a resource limit before publishing a partial index. A
smaller new append budget does not invalidate a previously valid record.
See [handoff and recovery](durable-actor-handoff-v1.md) for the boundary
between local durability and actor acknowledgement.

### Replication

8. **Durable is not committed.** The log reports only that this node's disk has
   the data. Whether a change is committed is decided above it, by a Raft
   majority or by the level in the
   [durability ladder](fleet-ownership-and-actor-storage-profiles-v1.md#5-durability-ladder-for-replicated-profiles).
9. **Positions are local.** They must not be compared between nodes. Replicated
   records are identified by `(stream, owner_epoch, sequence)` or
   `(group, term, index)`.
10. **Readers see only committed records.** The owner of a stream gives feeds
    and followers a commit bound. A locally durable record that is not committed
    may be sent to a follower as a proposal, but must not reach a subscriber.
11. **Never rewrite.** When Raft replaces an uncommitted suffix, the replacement
    is a later record that supersedes the earlier ones. Old bytes stay as they are.
12. **Do not log twice.** When Raft replicates a journal, the Raft entry is the
    synced copy. Applied state need not be synced per entry if the log keeps
    every entry that is not yet durably applied. Applied state still changes
    atomically with its applied index.
13. **A lost log is a lost vote.** A voter whose log is missing, corrupt or
    restored from an older copy must not vote under its old identity, because it
    may vote twice in one term. It rejoins as a new member.

### Sharing and retention

14. **One log per commit.** Records that must commit together go in one batch of
    one log. Two logs need a transaction, not two syncs.
15. **SQLite keeps its own log.** A provider built on SQLite commits through
    SQLite's transaction and does not also write to `std.wal`.
16. **At least one log per tenant.** Tenants share a process but never a log
    file. Guest code never sees a file path or another stream's records. A
    deployment may split one tenant's streams over several logs.
17. **Trim only what nobody needs.** Recovery, prepared transactions, Raft groups
    and registered readers each hold a position. Trimming stops at the lowest.
    Journal events must be in their permanent storage before their frames go.
18. **A slow reader cannot fill the disk.** Each feed has a retention limit. Past
    it the feed gets `Trimmed` and must resynchronize. Recovery and prepared
    transactions are never dropped this way; new appends are refused instead.
19. **Everything is bounded:** frame size, batch size, waiting callers and disk
    use. `Full` means nothing was written.

## 5. What the file API must add

[Async file I/O v1](../spec/26-bytes-and-async-tcp.md#async-file-io-v1) already
has append, sync, positioned read and truncate, so the log can be written in
Atto. Chapter 26 lists it as implemented on Java only. These parts are missing:

| Gap | Why the log needs it |
|---|---|
| Sync of a directory | A new or removed segment file may vanish or return after power loss |
| Meaning of a failed `sync_async` | Rule 3 |
| Which failures a sync survives | On macOS an ordinary sync can leave data in the drive's cache; the provider must use the full flush or declare that it survives a process crash only |

Until directory sync exists, an implementation must not claim that segment
rotation survives power loss.

## 6. What exists today

Read on 2026-12-31. Only the first two were run.

- [atto-wal.rs #3](https://github.com/atto-open-infra/atto-wal.rs/pull/3) is a
  first log in Rust. It has group commit, recovery and trimming on one node. Its
  calls block, so rule 2 is only partly met. It has no retention limits, and no
  Raft group or transaction uses it yet.
- [atto-eventlog.rs](https://github.com/atto-open-infra/atto-eventlog.rs) keeps
  events in SQLite, on one node or on five replicas through Raft.
- [atto-transactions.rs](https://github.com/atto-open-infra/atto-transactions.rs)
  keeps its own journal, one file per transaction.
- [atto-inbox-outbox.rs](https://github.com/atto-open-infra/atto-inbox-outbox.rs)
  commits state, message ID and outbox in one SQLite transaction.
- [atto-consensus](https://github.com/atto-cluster/atto-consensus) stores each
  voter's Raft state in its own database.

SQLite stays the first provider, as
[chapter 22](../spec/22-persistent-actors-and-storage.md) says. `std.wal` is the
second, for nodes where many actors and Raft groups should share a disk sync. It
should replace the others only after it passes the same tests and is measured to
be faster.

It is not faster so far. When SQLite also puts waiting callers in one transaction,
SQLite wins every round of the
[first comparison](https://github.com/atto-open-infra/atto-wal.rs/blob/main/docs/CONTRACT.md#compared-with-sqlite)
on Linux, and neither is ahead on a Mac. The gain comes from sharing the sync, so
a SQLite provider should do that first.

## 7. First proof

1. One log, three kinds of stream: a durable actor, two Raft groups and a
   transaction participant.
2. Stop the process at every write and sync, and cut the file at every byte of
   the last frame. Recovery keeps every record that was reported durable.
3. Make a sync fail. No waiting caller is told it succeeded.
4. Damage a synced frame in the middle. Recovery refuses to open the log.
5. Run many actors at once. Syncs are fewer than commits, and no caller is told
   early.

Obligations: [`../conformance/std-wal-v1.json`](../conformance/std-wal-v1.json).
