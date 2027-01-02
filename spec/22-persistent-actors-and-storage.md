# 22 — Durable actors, mutable state and storage adapters (v1)

> **Owner decision (2026-12-26).** Runtime-managed storage is spelled `define durable actor`. `define persistent actor` means developer-supplied `load_state` and `save_state` hooks, as in [actor persistence v1](../language/actor-persistence-v1.md). Earlier revisions of this chapter used `persistent` for the runtime-managed form. The semantics below are unchanged and apply to `durable` actors. The file name is kept so existing links work.

**Status: TARGET (language decision).** The declaration is `define durable actor Name as ... state {} ... end`. It is an **actor** modifier, not a separate actor species, superclass requirement, alternate heap model, or permission to bypass ownership checks. This chapter fixes semantics; it does not claim cross-backend executable support. Java PR [atto-source.java#1515](https://github.com/atto-lang/atto-source.java/pull/1515) (opened 2026-11-10 in the predecessor repository, merged 2026-11-28) parses the earlier `define persistent actor` spelling to a distinct protected AST node and adds a real host-side SQLite store. The parser intentionally refuses compiled guest lowering; seven focused SQLite integration tests passed on [private JDK21 carrier run #42904280840](https://github.com/scintilla-run/scintilla-e2e/actions/runs/42904280840).

## Canonical surface

```atto
define durable actor Counter as
  state {
    let int count: 0;
  }

  increment(int delta) -> int ::
    return self.handle_state(critical-write |s| -> {
      s.count = s.count + delta;
      return s.count;
    });
  end
end
```

An empty `state {}` is valid; a durable actor still requires **one** state container. `state {}` is actor-private, **mutable** storage and survives durable deactivation by serialization of its values. It is not an immutable/persistent data collection. Fields are restored **before** normal message handlers run; initializers run only on first provisioning, not on every recovery. The compiler must guarantee no direct references to state escape `critical-read` or `critical-write` loans. Ordinary actors retain their existing non-durable behavior.

The `durable` modifier is contextual in declaration position. It must not reserve the identifier for unrelated value expressions. The canonical modifier order is `define [pub] durable actor`. Actor methods remain `snake_case`. No general persistence statement or second actor ownership keyword is introduced.

## Runtime architecture and standard adapter interface

The runtime, not guest code, selects a `PersistenceStore` for an actor through supervisor/deployment configuration or an unforgeable typed capability. The guest cannot choose an arbitrary SQLite file path or issue raw SQL as a persistence side effect. A storage provider may implement SQLite, PostgreSQL, an embedded key-value store, or a remote durable service, but all providers obey the same contract.

Logical key: `(tenant_id, workflow_id, run_id, actor_id)`. A physical process ID, actor arena pointer and activation incarnation do not define the persistent identity. A `StorageKey` is not an authorization capability; the runtime must bind it to the authenticated tenant and controlling supervisor.

```text
PersistenceStore
    bootstrap(key, initial_state)          -> Result<Created, PersistenceError>
    activate(key)                          -> Result<Activation, PersistenceError>
    enqueue(key, delivery)                 -> Result<Admitted, PersistenceError>
    commit_turn(key, epoch, expected_version,
                delivery_id, next_snapshot,
                outbox_intents)             -> Result<CommittedVersion, PersistenceError>
    hibernate(key, epoch)                  -> Result<void, PersistenceError>
    acknowledge(key, epoch, intent_id,
                receipt_id)                -> Result<Receipt, PersistenceError>
```

These names are the **AttoLang snake_case contract**. Existing Java host methods use the equivalent camel-case SPI in `DurableActorStore`. A provider also advertises capabilities (transactions, durable inbox, outbox, snapshot sizes, optional event logs and timers), not guest-authorized mutable connection objects. A provider that cannot implement the mandatory atomic turn transaction cannot advertise support for a durable actor. A simple `save_snapshot` function is insufficient.

## Mandatory transaction invariant

> **PROPOSED 2026-12-31, not decided:** a receive that uses `await` would have one transaction per step instead of one per command. See [durable actors: one transaction per step](../proposals/durable-actor-step-transactions-v1.md). Until then this section stands.

For each command handled by a durable actor, the single writer executes:

1. Acquire/verify the actor-wide execution lease, logical identity, active storage fencing epoch and expected committed state version.
2. Load a private mutable state view and compute the next state and **intent-only** external outputs. No irrevocable external effect may run during a speculative turn.
3. In **one atomic durable transaction**, consume the inbox delivery ID, advance exactly one state version, save the next snapshot, and insert uniquely keyed outbox intents. (For event-sourced mode, append events and update timers in the *same* transaction.)
4. Only **after** the transaction returns confirmed success may the actor publish the new state or reply with **durable success**. A failed/unknown commit must not be acknowledged. For an unknown outcome, reconcile by delivery/operation ID against committed storage.
5. Dispatch intents outside the transaction, retry with stable idempotency keys, and persist receipts separately. Delivery can be at-least-once: exactly-once external effects are **not** implied.

Unsuccessful speculative mutation is discarded or rolled back before another command enters; a poisoned actor cannot continue with a locally advanced state that is absent from storage. Durable actors preserve supervision/CONTROL and mailbox fairness; a failed storage adapter is a typed supervision event, not a panic that silently loses a message.

## Crash, recovery and lifecycle

`ABSENT -> PROVISIONED -> ACTIVATING -> ACTIVE -> QUIESCING -> DORMANT`, with `FAILED`/`QUARANTINED` paths. On activation, storage atomically increments an epoch; every stale writer, stale hibernate and stale receipt must be rejected, including after supervisor crashes or a supervisor-of-supervisor takes over. Repeated ingestion of a delivery ID may not replay a committed transition.

Recovery: acquire a new fenced epoch -> verify snapshot checksum, state schema and code generation -> decode into fresh actor-owned arena -> (optional) replay committed post-snapshot events -> reconcile pending outbox/timers -> publish ready -> admit commands. No host pointer, socket, active lock, live stack, borrow, file descriptor, or raw capability is serialized. Restore capabilities using current supervisor authorization, not bytes saved in `state {}`.

Default durability mode: **commit-before-successful-reply per actor turn**. Batching/group commits are allowed if each acknowledgment waits for its own committed record. Checkpoint-only or event-sourced modes require explicit policy and different conformance claims. Snapshot digests detect accidental corruption; authenticity, encryption, backups, migrations and multi-process access policies belong to the storage deployment.

## Schema, codec and migration

The compiler derives a stable, versioned schema for `state {}` (or requires an explicit schema declaration if reflection-free derivation is unavailable). Serializable data must have deterministic wire encoding and bounded depth/size. Live `Channel<T>`, open OS resources, `Pointer<T>`, borrowed references and mutable references into another actor's heap are disallowed. Symbol identity must use a portable stable symbol representation; userland process-local symbol identities cannot silently become shared across recoveries.

Schema or code changes are not automatically accepted. Runtime requires a reviewed migration from a specific source schema version to a target schema version, validates the result, and commits migration under an exclusive active epoch. Unknown schema, invalid digest, missing key, unsupported driver capability, or failed migration => quarantine; never deserialize optimistically and continue.

## SQLite adapter (first implementation)

A SQLite provider uses a file selected by the trusted host, WAL, `synchronous=FULL` where power-loss durability is required, parameterized SQL, transactional compare-and-swap of `state_version` and `activation_epoch`, unique per-actor inbox delivery IDs and outbox idempotency keys. A single SQLite writer can be a throughput bottleneck: multiple actors can batch safe transactions through an owner/router, but the per-actor linearization and commit-before-reply invariants remain intact.

## Status (2027-01-01)

Nothing in this section is a rule.

- **Event-sourced actors** (`define durable actor Name implements EventSourced<...>`) compile on Java and LLVM. See [event-sourced actors](../architecture/event-sourced-actors-v1.md).
- **A durable actor with a `state` block and a `receive`**, the form this chapter describes, compiles on Java and .NET (atto-source.java#4304, atto-source.net#1479). The host runs it, one actor per key, with `AttoDurableKeyedActorsV1`. It never runs in memory only: `spawn` does not compile, and the other host APIs refuse it with `E_PERSISTENCE_IO`. LLVM has a fixed counter and a state codec for it.
- **The same table also runs an ordinary compiled actor as a durable one**. Both backends use the same SQLite tables and bytes, so either can continue an actor that the other saved. The rest of this section is about this table.

| | Java | .NET |
|---|---|---|
| Inbox, state and outbox in one transaction, fenced by the epoch | yes | yes |
| State fields | `int`, `bool`, `String`; enums of these only in an actor without the word `durable` | `int`, `bool`, `String`, enums of these, arrays of `int`, `bool` and plain enums |
| Messages and outputs | `int`, `double`, `bool`, `String` | `int`, `bool`, `String` |
| `await` in a receive | yes, it holds no thread | yes, it holds no thread |
| Code changed by `atto-deploy` | yes | only for actors whose `receive` takes an `int` |
| Killed with SIGKILL at random moments in tests | yes | yes, also as NativeAOT |
| Timers, records in state | no | no |

Both run the same `ledger.atto` and `gauge.atto` (enums) unchanged and check the same stored schema, state and message bytes (atto-source.java#4241 and #4292, atto-source.net#1442 and #1470).

Saved state of another version is converted by the rules of [chapter 27](27-actor-heaps-stacks-and-hot-upgrade.md) (atto-source.java#4175, atto-source.net#1392):

- A key is converted when its first message on the new version runs, and the result is committed with that message. Until then the stored state is the old version's, and the old version can still continue it.
- To go back, the host starts the earlier version and gives it the later one, whose `downgrade to` block converts the keys it saved.
- A key whose state cannot be converted stops with the reason. Its state and messages stay as they are.
- Before a deploy, the host can list every stored state schema and message type and see which of them a version would stop on.

Both hosts can also change the code while the table runs:

- Two versions can run at once. Each shard of keys runs on one of them, so a key never mixes versions. A rollout can start with some shards and continue or go back automatically, based on failed messages.
- An operator does this with `atto-deploy`, where the table allows it, using the same commands as for actors whose state is only in memory. `stage` refuses a version that would stop an actor or from which the actors could not come back.
- A promoted version can be stored, and a restarted process then starts on it (atto-source.java#4265, atto-source.net#1460). If the process dies between the promotion and storing it, it starts on the version it was built with, and the keys stop until the version is promoted again.
- One process owns the table. Nothing yet decides which of several processes owns a shard, or notices that an owner has died.

## Conformance gates for every supported backend

- Parse a durable actor with empty and typed mutable `state {}`, reject missing/duplicate containers and duplicate state fields.
- Reject all unguarded external state accesses, state loans across illegal suspension/serialization, and direct guest SQL/file capability spoofing.
- First-provision initialization, recover without re-initializing, and reject incompatible schema/code versions.
- Crash before commit leaves delivery pending and state unchanged; crash after commit leaves state advanced exactly once and outbox retryable.
- Duplicate delivery, out-of-order delivery, duplicate outbox keys, unknown commit outcome, stale epoch, stale supervisor and two-writer races must never double-transition.
- Corrupt snapshot, wrong tenant, invalid serialization and exhausted resource quotas fail closed.
- Run actual compiled guest actor tests plus host storage tests under Java/GraalVM, LLVM, .NET, WASM and Forge; no backend can claim parity based solely on host DTO tests.

## Candidate lifecycle barrier extension

[Durable actor lifecycle barriers](durable-lifecycle-barriers-v1.md) defines proposed suspension, cancellation, fork and fenced handoff rules. The transaction and ownership requirements above continue to apply.
