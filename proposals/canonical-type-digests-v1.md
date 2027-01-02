# When is a type "the same" across an actor upgrade? v1

**Status: DRAFT proposal, trimmed 2026-12-31. NOT_EXECUTED; no backend implements it.**

A hot upgrade swaps one actor image for another. This page defines one check that the swap depends on. It adds no syntax and does not change the accepted [`upgrade from` / `downgrade to`](actor-upgrade-from-syntax-v1.md) design.

## Scope

This covers an actor's in-memory state and the mail queued in its in-memory mailbox during a hot upgrade. Durable state, durable messages, journals and snapshots are out of scope. They are matched by schema ID, version and stable field IDs under [durable typed protocols](../language/durable-typed-protocols-v1.md), not by the names used here.

## Problem

Two existing rules use "same type" without defining it:

- **State.** Fields with the same name and type are carried into the new version ([migration syntax](actor-upgrade-from-syntax-v1.md)).
- **Mail.** Queued mail is delivered to the new version only if its message type is unchanged ([chapter 27, section 3.4](../spec/27-actor-heaps-stacks-and-hot-upgrade.md#34-mail-across-an-upgrade)).

Comparing type names is not enough. Suppose the state holds `Money price`, and the new version changes the fields inside `Money`. Both versions still say `Money price`. Carrying the field would read old data as the new type.

## Rule 1: the same type means the same definition

Two types are the same across versions only if they have the same declared name and the same definition, all the way down:

- kind, generic arguments, and brands;
- field names, field types and ownership modes;
- enum variants, their payloads and their discriminants;
- the definition of every type stored inside it, by this same rule.

Notes:

- Comments, formatting, method bodies and field default values do not count.
- The order of an actor's own state fields does not count. This is a new rule proposed here. The migration syntax says only that order does not matter in an `upgrade from` header.
- `ActorRef<T>` compares `T` by declared name only, because a reference holds none of `T`'s data. Protocol compatibility is checked separately.
- A recursive type is compared once per declaration, so the comparison always ends.
- A backend that keeps the heap in place or copies raw bytes must also check that the physical layout is equal.

**State.** A field whose type differs under this rule is not carried automatically. Without a block that disposes of the old field and sources the new one, the upgrade is refused before the old state is touched. Matching a block's header against the previous version's schema uses this rule too.

The new source cannot name the old definition of `Money` once it has been edited. An author who needs to convert the data keeps `Money` as it was, adds a new type, and converts between them:

```atto
upgrade from (Money price) as |old, s| -> {
  s.price = MoneyV2.from_money(old.price);
}
```

Here the new version's state declares `let MoneyV2 price`.

## Rule 2: queued mail uses the same check

Each queued message is treated as having the type the receiving version accepted it under. The runtime takes that from its own actor image, never from the sender.

At the swap, a queued message is:

1. delivered, if the new version receives the same type under rule 1, or the enum rule below allows it;
2. converted, if a message migration for that type is declared;
3. otherwise handled by the old version before the swap ([chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md), rule 19). It is never dropped silently.

**Enum messages.** `receive` takes exactly one `ActorMail<T>` ([chapter 05](../spec/05-actors-and-state.md)), so an actor with several messages can make `T` an enum. Comparing the whole enum would reject all queued mail whenever a variant is added. For a queued enum message, compare only the variant that was queued. It is delivered if:

- the new version receives an enum with the same declared name, generic arguments and brands; and
- that enum has a variant with the same name and the same payload under rule 1.

Adding, removing or changing other variants does not matter. If the variant's discriminant changed, the runtime must give the message the new discriminant before delivery. It must never read the old number as a different variant.

This applies only to the message type `T` itself. An enum inside a payload or in actor state is compared whole, by rule 1. This is a deliberate reading of chapter 27's "message type is unchanged". It is part of the [owner decision on old mail](../decisions/2026-12-31-upgrade-old-mail-finishes.md).

Source syntax for a message migration does not exist yet and is not proposed here. Until it does, mail of a changed type finishes on the old version.

## How a backend checks it

The compiler knows both facts at build time, so it can emit a fingerprint of each state field type and each received message type into the actor image. An enum message type gets one fingerprint per variant. The swap compares constants. There is no runtime code lookup and nothing is hashed per function.

The fingerprint format is a backend detail, because both images in a swap come from the same backend. If an image has no fingerprint, or its format differs from the running one, the upgrade is refused. An equal fingerprint shows only that the types match. It does not authorize the upgrade.

## Conformance cases

HU17 to HU20 in [cbc-verified-hot-upgrade-v1](cbc-verified-hot-upgrade-v1.md). HU09 already covers a changed message type.

## What was removed

The first version defined portable SHA-256 schema and layout digests, digest-keyed migrations and rename anchors. The accepted migration syntax replaced most of that. The first version also required a migration for every layout change. The accepted syntax and chapter 27, section 3.3, instead carry matching fields without a block.
