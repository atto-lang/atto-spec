# std.distributed v1: distributed-systems primitives, separate from Theatre

**Status: PROPOSED / NOT_EXECUTED (2026-12-31).** Library layout and ownership
only. No grammar, keyword or compiler change. Merging this records a direction,
not an implementation.

**Owner direction (2026-12-31).** `atto.distributed` is for distributed-systems
work; Atto Theatre is like Erlang/OTP. They overlap, and they stay separate.
The import name is `std.distributed`. Everything else on this page is a proposed reading of that direction and is
open to change.

## 1. The two libraries

| | `std.distributed` | `std.theatre` |
|---|---|---|
| Question it answers | How do machines agree, and who may write? | How are actors run, supervised and found? |
| Comparable to | A Raft library, etcd, a lock service | Erlang/OTP |
| Works on | Resources, epochs, logs, transactions | Actors, supervisors, groups, topics |
| Needs an actor runtime | No | Yes |

**Dependency rule.** `std.theatre` may use `std.distributed`.
`std.distributed` must not import `std.theatre` or any `actor` unit, directly
or through another import. A program without actors can use a distributed lock.

**Name.** The import name is `std.distributed` (owner decision, 2026-12-31). It
follows [static imports v2](../language/static-imports-v2.md), which spells
built-in libraries `std.<name>`.

## 2. Contents

Proposed modules of `std.distributed`:

| Module | Responsibility | Existing work to build on |
|---|---|---|
| `consensus` | Raft groups, voters, terms, committed log | [atto-cluster/atto-consensus](https://github.com/atto-cluster/atto-consensus), [atto-open-infra/atto-consensus.rs](https://github.com/atto-open-infra/atto-consensus.rs) |
| `fencing` | Ownership epochs and the check made at the write | [atto-fencing.rs](https://github.com/atto-open-infra/atto-fencing.rs) |
| `lease` | Acquire, renew, release, expire | [atto-leases.rs](https://github.com/atto-open-infra/atto-leases.rs) |
| `lock` | Mutual exclusion that returns a fenced guard | [atto-locks.rs](https://github.com/atto-open-infra/atto-locks.rs) |
| `transaction` | Prepare, decide, recover | [atto-transactions.rs](https://github.com/atto-open-infra/atto-transactions.rs), [Theatre transactions v1](theatre-transactions-v1.md) |
| `journal` | Fenced append-only event log, receipts, outbox | [atto-eventlog.rs](https://github.com/atto-open-infra/atto-eventlog.rs), [atto-inbox-outbox.rs](https://github.com/atto-open-infra/atto-inbox-outbox.rs) |
| `delivery` | Rules for sending one operation to another process: routes, resending, duplicates, unknown outcomes | [atto-common-source](https://github.com/atto-lang/atto-common-source) `stdlib/core/distributed/delivery.atto` |

These modules expose one contract over existing providers. They do not add a
second consensus engine.

**The log underneath.** `consensus`, `fencing`, `transaction` and `journal` all
need durable storage. They share one node-wide log, [std.wal v1](std-wal-v1.md),
or one SQLite database, instead of keeping a log each. `std.wal` is a separate
library because a program with no cluster can use it too.

**What moves.** The candidate path `std.theatre.transaction` becomes
`std.distributed.transaction`. It was never one of the 17 agreed
[Theatre paths](atto-theater-v1.md), and those 17 do not change.

**What stays in Theatre.** `ensemble.sharding`, `ensemble.placement`,
`cluster` and `persistence` are about actors, so they stay. They take their
epochs and authority from `std.distributed`. Theatre cluster membership (which
nodes can host actors) is not consensus voter membership (which nodes vote).

**Proxy actors.** A proxy actor is a local actor that stands in for an actor in
another process or on another machine
([cross-process proxy IPC v1](../proposals/CROSS_PROCESS_PROXY_ACTOR_IPC_V1.md),
[acknowledgements v1](../proposals/PROXY_ACTOR_ACK_AND_DELIVERY_V1.md)). It belongs to
Theatre, because it is an actor. Three rules tie it to this library:

1. **Theatre owns the actor, `delivery` owns the rules.** `delivery` only decides. It
   has no sockets, clocks or actors, so other programs can use the same rules.
2. **A route comes from committed ownership.** It names the `owner_epoch` and the
   incarnation. A proxy never goes back to an older epoch, and an owner that has heard
   of a later one runs nothing more.
3. **A lost connection is not a failure.** The caller gets one of three outcomes:
   processed, refused (it did not run) or `OutcomeUnknown`. The proxy may send a call
   again to the *same* incarnation, which drops duplicates. It may send one to a *new*
   owner only if no earlier write can have run, or if every owner that got it keeps its
   calls and answers in one journal. The `operation_id` is then the sender, its session
   and the number of the call.

## 3. Where event sourcing fits

Event sourcing uses both libraries:

| Part | Owner |
|---|---|
| Ordered event storage, append check, receipts, outbox | `std.distributed.journal` |
| `decide`, `apply_event`, replay, activation, passivation | `std.theatre.persistence` |
| Purity of `decide` and `apply_event` | The compiler |

The semantics remain those of
[event-sourced actors v1](event-sourced-actors-v1.md). This page adds the
following rules.

1. **One epoch.** The `owner_epoch` from the
   [ownership authority](fleet-ownership-and-actor-storage-profiles-v1.md) is
   the writer epoch the journal checks. The journal checks it in the same
   atomic step as the append. A Raft term is a different number and must not
   be used in its place.
2. **A lock is not a fence.** Holding a lock or lease never authorizes an
   append by itself. A paused former owner can wake up and still try to write.
3. **Fence, then replay.** A new owner makes the journal refuse older epochs
   before it reads any events. Reading first can miss a late write.
4. **A Raft log is not an event journal.** Raft discards old log entries after
   a snapshot and adds entries of its own. If a journal is replicated with
   Raft, applying one committed command must store its events, receipt, outbox
   entries and applied index atomically. Event sequence numbers are separate
   from Raft indexes. Compacting the Raft log must not delete events.
5. **No lock for an actor's own stream.** Ownership already gives it one
   writer. Locks protect resources that several actors share.
6. **No distributed calls in pure functions.** `decide` and `apply_event` must
   not acquire a lock, renew a lease, propose to a group or start a transaction.
7. **Changes across streams** use `std.distributed.transaction` or an explicit
   saga. A saga must not be presented as an atomic transaction.
8. **Acknowledgement is named.** A `#committed` reply means the declared
   durability level was reached. If it cannot be reached, the append fails or
   is unknown; it never falls back to a weaker level silently.

### Journal contract

Shape only; not accepted Atto syntax:

```text
fence(stream, owner_epoch)                    -> Fenced(head) | StaleEpoch | Unavailable
read(stream, after_sequence, limit)           -> Events | CorruptHistory | Unavailable
append(stream, owner_epoch, expected_sequence,
       operation_id, request_digest,
       events, receipt, outbox)               -> Committed(receipt) | Rejected(reason) | OutcomeUnknown
resolve(stream, owner_epoch, operation_id,
        request_digest)                       -> Committed(receipt) | Aborted | Pending | Conflict | StaleEpoch
```

`append` is all or nothing. After `OutcomeUnknown` the caller uses `resolve`
with the same operation ID, and must not retry under a new one. `Pending` means
a late commit is still possible, so it does not permit a different operation.
`Aborted` means it did not commit and no longer can; the caller may submit it
again under the same ID. `resolve` checks the epoch so that a replaced owner
cannot act on an old receipt.

An append covers one message, or one step of it if the proposal for
[one transaction per step](../proposals/durable-actor-step-transactions-v1.md) is
accepted. The `operation_id` then holds the delivery ID and the step number, and
the journal itself does not change.

### Which commit to use

Use the first row that covers the change:

| The change touches | Commit with |
|---|---|
| One actor or stream | One `append`. No transaction protocol. |
| Several streams in one store on one node | One local transaction of that store |
| One Raft group | One committed entry of that group |
| Several stores or Raft groups | Two-phase commit: every participant prepares, then a coordinator replicated by Raft records the decision |
| Long work, or systems outside Atto | A saga with compensating steps; not atomic |

- **Idempotency is not a property of the log.** It comes from storing the
  `operation_id`, the change, the receipt and the outbox in one atomic commit.
- **Look up before deciding.** An owner calls `resolve` for the `operation_id` first
  and decides only if there is no receipt. After recovery the state already
  includes the change, so deciding again can refuse a command that succeeded.
- **A prepared participant never decides alone.** If it cannot reach the
  coordinator it stays `InDoubt` and keeps its reservations.
- **Three-phase commit is not offered.** It can commit on one side of a network
  partition and abort on the other. Replicating the coordinator removes most of
  the blocking it was meant to solve, without that risk.
- **Calls to outside systems are at-least-once.** They carry the outbox ID so the
  receiver can drop duplicates.

### Where the journal runs

Deployment configuration chooses this, never guest code:

| Profile | Who owns the stream | Where events are stored |
|---|---|---|
| Local | One process or node | Local journal on SQLite first, `std.wal` later; no consensus service needed |
| Fenced store | An ownership authority, which may be Raft | A journal store that checks the epoch |
| Replicated journal | A Raft group | Applied state on a majority of voters |

*Fenced store* is the proposed default for fleets with many actors, because
consensus is needed for ownership changes and not for every event.

That an actor is event sourced should be visible in its source, so the
compiler can check rule 6 and purity. The proposed form is in section 7.

## 4. Shared words

| Use | Meaning | Also written today as |
|---|---|---|
| `owner_epoch` | Fencing number of the current owner | writer epoch, activation epoch, fencing epoch |
| `operation_id` | Stable ID of one request, kept across retries | command ID |
| `OutcomeUnknown` | The caller does not know if it committed | unknown outcome |
| `InDoubt` | A transaction participant is prepared but has no decision | unknown response |

`OutcomeUnknown` and `InDoubt` are different states and both names are kept.

## 5. What exists today

Read from merged code and pull requests on 2026-12-31. Nothing was run for this
page.

- atto-consensus replicates actor deliveries across five Raft voters. An Atto
  guest function computes each new state
  ([#17](https://github.com/atto-cluster/atto-consensus/pull/17),
  [#28](https://github.com/atto-cluster/atto-consensus/pull/28)).
- Actor assignments are fenced by committed leadership term
  ([atto-registry #7](https://github.com/atto-cluster/atto-registry/pull/7)).
- Raft state is checkpointed and compacted every 64 applied entries
  ([#13](https://github.com/atto-cluster/atto-consensus/pull/13)), which is why
  rule 4 matters.
- atto-consensus.rs has etcd-backed locks that check the grant in the same
  transaction as the write, with durable receipts for batches
  ([#5](https://github.com/atto-open-infra/atto-consensus.rs/pull/5),
  [#8](https://github.com/atto-open-infra/atto-consensus.rs/pull/8)).

This is a replicated reducer, not event sourcing. It stores messages and
current state, not domain events. The guest function takes and returns integers,
and there is no `decide` step, event schema or event history. No
`std.distributed` import resolves on any compiler.

## 6. First proof

One `BankAccount` actor on one backend, using the local profile first and then
the replicated journal:

1. Commit a withdrawal and kill the owner before it replies.
2. Start a new owner with a higher epoch. It fences, then replays.
3. Retry the same `operation_id`. It returns the original receipt and adds no event.
4. Wake the old owner. Its append is refused.
5. Compact the Raft log, restart every voter and replay the full history.

Code for these steps is in
[atto-eventlog.rs](https://github.com/atto-open-infra/atto-eventlog.rs):

- **Steps 1 to 4, with actors.** Two accounts are Atto actors, compiled by the
  Cranelift backend and run on the native actor runtime
  ([#7](https://github.com/atto-open-infra/atto-eventlog.rs/pull/7)). A host
  process carries lines between them and the journal, because these actors
  cannot open connections yet.
- **Step 5, without actors.** A Rust host plays the part of the actor and calls
  `decide` and `apply_event` in compiled Atto
  ([#4](https://github.com/atto-open-infra/atto-eventlog.rs/pull/4),
  [#5](https://github.com/atto-open-infra/atto-eventlog.rs/pull/5)).
- **The journal.** It runs on one host
  ([#3](https://github.com/atto-open-infra/atto-eventlog.rs/pull/3)), or as five
  processes that use Raft over TLS
  ([#6](https://github.com/atto-open-infra/atto-eventlog.rs/pull/6)).
- **Who owns a stream.** An owner renews a lease, and a standby can take the stream
  only when the lease ends or is released
  ([#8](https://github.com/atto-open-infra/atto-eventlog.rs/pull/8)). The Raft leader
  keeps leases in memory. As rule 2 says, a lease never permits an append.
- **Snapshots.** An owner starts from the last snapshot and reads the later events
  ([#9](https://github.com/atto-open-infra/atto-eventlog.rs/pull/9)).
- **Replacing nodes.** An administrator adds and removes nodes while owners keep
  writing, for groups of 3 to 7
  ([#10](https://github.com/atto-open-infra/atto-eventlog.rs/pull/10),
  [atto-consensus #31](https://github.com/atto-cluster/atto-consensus/pull/31)).
  The change is a journal command, so a new leader continues it. A new node copies
  the history before it votes. Node IDs are never used again.
- **Updating nodes.** The leader refuses a kind of command that some node is too old
  to read, and names that node
  ([#11](https://github.com/atto-open-infra/atto-eventlog.rs/pull/11)). A leader
  from before this check does not ask.
- **Backup and restore.** One node's history can be saved to a file, and five new
  nodes can go on from it
  ([#12](https://github.com/atto-open-infra/atto-eventlog.rs/pull/12)). The new group
  continues at a much higher log index and takes every stream from its owner, so no
  epoch is issued twice. What came after the backup is lost.

The tests run all processes on one machine and only simulate power loss. Not
tested: separate machines, real networks and real power cuts. The actor is not a
`define durable actor`. No obligation is claimed as passed.

On Java, [atto-source.java #4128](https://github.com/atto-lang/atto-source.java/pull/4128)
covers steps 1 to 4 for one node with the real actor runtime on SQLite. It kills
the owner process with SIGKILL, including at random moments. `decide` and
`apply_event` are compiled Atto; the order of steps is host code. It covers a
process crash, not power loss.

**Proxy actors.** Not part of the proof above. In
[atto-theatre](https://github.com/atto-cluster/atto-theatre) two Atto actors in one
process call an Atto actor in another through proxies, with the rules of `delivery`.
The actors are compiled by the Cranelift backend. A Rust host process on each side
carries lines over mutual TLS, because Atto actors cannot open outgoing connections
yet. Five Raft voters in the test decide who owns the remote actor. The tests kill,
pause and replace owners and break connections at random
([#6](https://github.com/atto-cluster/atto-theatre/pull/6)). That remote actor is in
memory, so a call in doubt stays `OutcomeUnknown` after its owner dies.

A second remote actor keeps its state and its calls in the journal
([#8](https://github.com/atto-cluster/atto-theatre/pull/8)). The next owner answers a
call in doubt, and an owner that was replaced without hearing of it can save nothing.
This version does not follow rule 1 of section 3 yet: the directory and the journal
each have an epoch of their own. The directory's epoch only decides where calls go, and
the journal's decides who can save. Not tested in either: other backends. Separate
machines are in [#7](https://github.com/atto-cluster/atto-theatre/pull/7).

Obligations: [`../conformance/std-distributed-v1.json`](../conformance/std-distributed-v1.json).

## 7. Choices made here

- **Import name:** `std.distributed` (owner decision, 2026-12-31).
- **Consensus provider (proposed):** atto-cluster/atto-consensus, because it
  already replicates Atto state. atto-consensus.rs supplies the etcd-backed
  lock provider.
- **Durable log (proposed):** one shared log per node, [std.wal](std-wal-v1.md),
  under both libraries. SQLite is the first provider.
- **Commit protocol (proposed):** two-phase commit, only for changes that span stores or
  groups. This page first proposed a Raft-replicated coordinator.
  [Actor transactions v1](actor-transactions-v1.md) proposes to let one of the participants
  decide instead, because its receipt is already permanent and replicated.
- **Transactions for programs (owner decision, 2027-01-01):** the form of
  `transaction.commit` in [actor transactions v1](actor-transactions-v1.md), section 1.
- **Journal contract (proposed):** one contract, the one in section 3, for both
  atto-cluster/atto-storage and atto-eventlog.rs.
- **Source form (proposed):** a `define durable actor` that implements the
  existing target interface `EventSourced<State, Command, Event>`. No new
  keyword. atto-source.java compiles this form
  ([#4144](https://github.com/atto-lang/atto-source.java/pull/4144)).
- **Stored format (proposed):** [event-sourced actor storage v1](event-sourced-storage-v1.md),
  so that every compiler can read the same stream. [Version 2](event-sourced-storage-v2.md)
  puts the same actors in the journal, on one disk or five nodes.
