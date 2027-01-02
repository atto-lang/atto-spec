# When a class stored in actor state changes: upgrades v1

Status: **proposal, not accepted.** Waiting for the language owner. No compiler implements it.
Extends [`upgrade from`](actor-upgrade-from-syntax-v1.md) and rule 16 of [chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md).

## Problem

An actor may keep `InvertedArray<Row>` in its state, and on some compilers a single object too. A hot upgrade carries such a field only if `Row` has exactly the same fields in both versions. If `Row` gains one field, it is another type and the upgrade is refused. A migration block can't help, because it may only take, copy, drop or start the whole array. So today the only way to add a field to stored rows is to stop the actor or lose the rows.

An actor's own fields don't have this problem: a new field with a literal initializer needs no code at all.

## Proposal

### 1. A new field with a literal is derived, also inside a stored class

```atto
// before
define inverted class Row as
  pub let int id;
  pub let int weight;
end

// after: nothing else is needed
define inverted class Row as
  pub let int id;
  pub let int weight;
  pub let int priority = 0;
end
```

Rule 16 then also applies to the classes in the state. Two versions of a class with the same name match when every old field has a field with the same name and type, and every other new field has a literal initializer. Old rows keep their values, and the new field starts from its literal in every row.

- The constructor doesn't run, just as `on_start` doesn't run for the actor.
- Adding, removing or changing methods never matters. Neither does the order of the fields.
- If a constructor assigns the new field, the literal is not what a row starts from. The upgrade is then refused and needs a block. This is the rule that already holds for actor fields that `on_start` assigns.
- A field that is removed, renamed or has another type is never derived.

### 2. A block may walk over the old rows

For every other change, the old class stays in the file and the new one gets another name. Enums whose cases changed already work this way.

```atto
define inverted class Row as pub let int id; pub let int grams; end
define inverted class Item as
  pub let int id; pub let double kilos;
  pub constructor(int id, double kilos) { self.id = id; self.kilos = kilos; }
end

define actor Store as
  state { let mut InvertedArray<Item> items = new InvertedArray<Item>() }

  upgrade from (InvertedArray<Row> rows) as |old, s| -> {
    for (const row of old.rows) { s.items.push(new Item(row.id, row.grams / 1000)); }
  }
  ...
end
```

- The loop is bounded by the rows that exist, so the rule against unbounded loops holds.
- The loop reads `old.rows`. That counts as reading the field, so it needs no `drop!`.
- Inside the loop, the block may read fields of the row, compute, use `if` and `match`, and push to an array of the state being built. Calls stay limited to what a block may call today, plus the constructor of the object that is pushed. That constructor may only assign its fields.
- Two loops may not fill the same array, and an array that a loop fills may not also be assigned.
- The same loop works over `Array<int>` and the other plain element types, for example to change `int` to `double`.
- The block still runs on a copy. If it fails or runs out of time or memory, the old state stays.

## Going back

With part 1, the old version can't read the new rows without losing `priority`. So there is no derived way back, as for the actor's own fields. Returning to the kept old state still works, with the loss of newer changes that it reports. An author who wants a rollback that keeps newer changes uses part 2: the two classes have different names, so a `downgrade to` block can walk over `cur.items`.

## Cost

| Change | Work |
| --- | --- |
| New field with a literal | one new column, filled once; the other columns are copied as they are |
| Loop in a block | one step per row, inside the time and memory limits of the upgrade |

## Alternatives

| Option | Why not |
| --- | --- |
| Only part 2 | adding a field is the most common change, and it would need a second class and a loop each time |
| Only part 1 | renaming or retyping a stored field would stay impossible |
| Write the old fields of `Row` in the block's header | needs new syntax, and the old rows would have no type name to use in `match` or a function |
| Derive removed fields too | data would be lost without the author saying so |

## Questions for the language owner

1. Accept part 1, a new field with a literal inside a stored class?
2. Accept part 2, a loop over old rows in a block?

If both are accepted, part 1 comes first on every compiler, because it needs no change in the grammar.
