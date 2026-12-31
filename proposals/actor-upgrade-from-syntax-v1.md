# Actor state migration syntax v1: `upgrade from`

Status: **accepted syntax design** (language owner, 2026-12-31). It is not in the grammar yet: that waits for the same source to run on the main backends. LLVM has a draft prototype for int fields; every conformance case is still `NOT_EXECUTED`.
Revised 2026-12-31 to match the rules merged since the first version (see [Changes](#changes-in-this-revision)).
Refines the placeholder syntax in [cbc-verified-hot-upgrade-v1](cbc-verified-hot-upgrade-v1.md) (CBC21) and gives a source form to the migration function that [chapter 27, section 3.3](../spec/27-actor-heaps-stacks-and-hot-upgrade.md) requires.

## Problem

A hot upgrade carries an actor's state only when the change can be derived: fields with the same name and type are kept, and new fields start from a literal. Everything else is refused, at compile time where the check exists and always at staging. So today nobody can rename, remove or retype a field, compute a new one, or roll back a schema change, because there is no way to say what should happen.

## Syntax

The new version of the actor says how to build its state from the old one:

```atto
define actor Counter as
  state {
    let int sum: 0
    let int average: 0
  }

  upgrade from (int total, int count, int scratch) as |old, s| -> {
    s.sum = old.total;
    s.average = if old.count eq 0 then 0 else Integer.div_trunc(old.total, old.count) fi;
    drop! old.scratch;
  }

  downgrade to (int total, int count, int scratch) as |cur, s| -> {
    s.total = cur.sum;
    s.count = 0;
    s.scratch = 0;
    drop! cur.average;
  }

  receive(ActorMail<int> mail): void {
    self.handle_state(critical-write |s| -> { s.sum += mail.value; });
  }
end
```

- The header lists the **complete** other schema as `Type name`, so the file can be checked on its own. Order does not matter, and `let` or `val` is not written.
- The first binder is the state being read and the second is the state being built. Their names are free. Both exist only inside the block, and neither can escape it.
- In `upgrade from`, the second binder has this actor's fields. In `downgrade to`, it has the fields in the header.
- Derivable upgrades need no block. When a block exists, same-name, same-type fields it does not assign are still carried.
- `downgrade to` is optional. Without it, rolling back after publication stays `ROLLBACK_UNAVAILABLE`.

## Rules

| Rule | Refusal | Case |
| --- | --- | --- |
| Every field being built is carried, assigned exactly once, or has a literal initializer | `E_UPGRADE_FIELD_UNSOURCED` | HU03 |
| Every field being read is carried, read, or dropped with `drop!` | `E_UPGRADE_FIELD_UNDISPOSED` | HU02 |
| An old linear field is moved exactly once or discharged by an authorized cleanup; `drop!` alone is not enough | `E_UPGRADE_LINEAR_FIELD_LOST`, `E_UPGRADE_STATE_DUPLICATED` | HU04, HU05 |
| The block has no I/O, `await`, sends, spawns or unbounded loops, and allocates only in the staged heap | `E_UPGRADE_MIGRATE_IMPURE` | HU06 |
| The header equals the previous version's schema | `E_UPGRADE_MIGRATE_MISSING` | HU02 |

- **Failure.** A trap inside the block, such as an overflow, aborts before publication and the old state stays live (HU07).
- **`on_start`.** A hot upgrade never runs `on_start`, so a new field that `on_start` assigns is refused today. A block that assigns the field gives it a source, and the upgrade is then accepted.
- **Several blocks.** One block covers one other schema. An actor may have several with different headers, so an actor can skip versions. Two blocks in the same direction with the same header are refused.
- **Access.** The block runs as one CONTROL turn after the drain, with no other turn live. It therefore needs no `self.handle_state` and no `using` clause, and `self` is not in scope.

### Rolling back

A `downgrade to` block follows the same rules and runs as a fresh upgrade (HU08). It is compiled into the **new** version, because the old image was built before the new schema existed.

The [deployment API](../architecture/actor-deployment-api-v1.md) forbids discarding acknowledged writes. A field that cannot be restored is therefore never lost silently: the author must write `drop!` for each current field that is not carried back, and must assign each old field that has no source. In the example, the average is dropped and the count restarts at 0, and both are visible in the source. An author who cannot accept that omits the block and rolls forward.

## Why this spelling

- **Not `migrate`.** `migrate! actor, destination` already means moving an actor to another place ([actor-lifecycle-bang-v1](../language/actor-lifecycle-bang-v1.md)).
- **Inside the actor, not a separate `upgrade Counter from v1 to v2` declaration.** The block needs the actor's private fields, and a version cannot ship without its own migration.
- **Schema in the header, not a version number.** Version names would need a registry. The schema is what the runtime already compares.
- **Two named binders.** `s.sum = old.total` shows which side each field belongs to. The first version used bare names for one side, which breaks the rule that sealed state is reached only through a binder.
- **An explicit `drop!`.** A forgotten field is then an error rather than silent data loss.

## Alternatives

| Option | Gain | Cost |
| --- | --- | --- |
| `renamed from total` on a field | shortest form for the most common change | covers renames only, so a block is still needed |
| Separate `upgrade ... from ... to ...` declaration, as sketched in CBC21 | groups forward and reverse | needs version names and access to private fields |
| `code_change(old_revision, snapshot)`, as in [OTP behaviours](https://github.com/atto-lang/atto-common-source/blob/main/docs/OTP_BEHAVIOURS_V1.md) | familiar from Erlang | the old schema is not in the source, so the file cannot be checked on its own |
| No syntax; the host supplies a migrator function | no grammar work | the compiler cannot check it, so the upgrade is not correct by construction |

## Changes in this revision

| First version | Now | Reason |
| --- | --- | --- |
| Bare actor fields | `state { }` and named binders | [sealed state](../language/actor-attached-state-and-lifecycle-v1.md) |
| `pub fnc on_message(int amount)` | `receive(ActorMail<int> mail)` | [chapter 05](../spec/05-actors-and-state.md), #1204 |
| `total: int` in the header | `int total` | field declarations are type first |
| `old.total / old.count` | `Integer.div_trunc(...)` | the example must not depend on how `int / int` is typed; every main compiler now has `div_trunc` |
| `drop old.scratch` | `drop! old.scratch` | [ownership vocabulary](../language/ownership-vocabulary-v1.md) |
| Reverse block could lose fields silently | each lost field needs `drop!` | deployment API |
| `on_start` not mentioned | a block can source a field `on_start` assigns | atto-source.llvm #2671, atto-source.java #4097 |

## Decisions

Confirmed by the language owner on 2026-12-31.

1. `upgrade from (...) as |old, s| -> { }` and `downgrade to (...) as |cur, s| -> { }` are the accepted forms.
2. An actor may have several `upgrade from` blocks in v1, since fleets can skip versions.
3. `renamed from` as shorthand is deferred until the block works on the main backends.

## Next steps

1. Merge the LLVM prototype, atto-source.llvm #2689. Its gate runs HU02, HU03, HU07, HU08 and HU15 on int-only fields. HU06 is covered only by refusing impure blocks at compile time, and the linear-field rule cannot be exercised there yet.
2. Repeat on Cranelift, Java and .NET from the same source.
3. Record the results in the conformance evidence, then admit the grammar.

One trap for every backend: a rename keeps the number of fields, so a shape check cannot tell the old layout from the new one. After a failed block the runtime must refuse code for the new layout until the actor is routed back to its old schema.
