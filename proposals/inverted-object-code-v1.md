# Ordinary object code over inverted storage v1

**Status: proposal, with working implementations.** The language owner agreed to merge it on 2027-01-01. It doesn't change a normative document yet; the last sections list what should change. Authored by Claude (Claude Opus 5.6, through Claude Code) from a request to make `inverted` work with ordinary classes, structs, `impl` and actors.

[Chapter 27](../spec/27-inverted-structs-classes-aot-jit.md) defines the storage. This proposal says which ordinary object code must work on it, and lists places where current documents disagree.

## Proposed rules

**1. The declaration decides the storage, not the code.** For an `inverted` class or struct `T`, `InvertedArray<T>` keeps one array per field. Code that uses a row is written as if the row were an object.

```atto
define pub inverted class Particle as
  pub let int x;
  pub let int v;
  pub constructor(int x, int v) { self.x = x; self.v = v; }
  pub step(int dt): void { self.x = self.x + self.v * dt; return; }
end

pub fnc main(): int {
  const mut ps = new InvertedArray<Particle>();
  ps.push(new Particle(1, 2));
  for (borrow! mut p of ps) { p.step(10); }
  return ps[0].x;
}
```

**2. A row is a scoped borrow.** `ps[i]` and a loop variable over `ps` borrow one row. A row supports:

- reading and writing fields, under the usual visibility and mutability rules;
- methods declared in the class, in an `impl` block, or outside it;
- being an argument to a function that borrows a `T`.

Visibility is the same as for any object. This is rejected, just as reading `n` from an ordinary `Secret` object outside the class is:

```atto
define pub inverted class Secret as
  let int n;
  pub constructor(int n) { self.n = n; }
end

pub fnc main(): int {
  const mut s = new InvertedArray<Secret>();
  s.push(new Secret(1));
  return s[0].n;   // rejected: n is private
}
```

The column forms `s.get(0, n)` and `s.set(0, n, 3)` follow the same rule.

**3. A row cannot outlive its borrow.** Returning, storing, capturing or moving a row is an error. So is holding one across a suspension, or changing the store's length while one is borrowed. `snapshot()` gives a detached object.

**4. The answers do not change.** A program gives the same result as with an `Array` of the same type declared without `inverted`. Operands are evaluated once and in the same order. Bounds failures happen at the same points.

**5. Actors own stores; actors are not rows.** An actor may keep an `InvertedArray<T>` in its state, under the existing state rules. A row borrowed from that state ends with the state access. `define inverted actor` stays a syntax error, as [chapter 10](../spec/10-dop-and-realtime.md) already says. Putting many actors' states into shared columns would break the rule that each actor has its own heap.

**6. No `inverted` on actor state.** `define inverted state on actor A` and an `inverted { ... }` block inside a state declaration were considered and are not proposed. An actor has one state, so its columns would have one row each and no loop would gain. Columns help an actor that owns many objects, and there the marker belongs on the element type:

```atto
define state on actor World as {
  int tick;
  InvertedArray<Particle> ps;
}
```

Grouping the busy fields of one state so that they share cache lines is a separate layout question.

**7. Methods that move rows.** `push(row)` adds a row at the end, and `erase_swap(i)` removes row `i` by moving the last row into its place. Three more methods keep or make an order:

| Method | Effect | Failure |
| --- | --- | --- |
| `rows.insert(i, row)` | The new row gets index `i`; row `i` and the later ones move up by one. `i` may be `rows.size`. Takes the same arguments for the row as `push` | `i < 0` or `i > rows.size`: fails like `rows[i]` out of bounds, and nothing changes |
| `rows.remove_at(i)` | Row `i` is destroyed; the later rows move down by one. Returns nothing | `i < 0` or `i >= rows.size`: fails like `rows[i]` out of bounds, and nothing changes |
| `rows.sort_by_key(key)` | The rows are put in ascending order of `key(row)`. Returns nothing | An error in `key` leaves the rows as they were |

```atto
define pub inverted class Task as
  pub let int id;
  pub let String title;
end

pub fnc main(): int {
  const mut tasks = new InvertedArray<Task>();
  tasks.push(1, "write");
  tasks.push(2, "plan");
  tasks.insert(0, 3, "test");
  tasks.sort_by_key(|t| -> t.title);   // plan, test, write
  tasks.remove_at(1);
  return tasks[0].id * 10 + tasks[1].id;   // 21
}
```

All three need an array that may change, and none may run while a row is borrowed.

`sort_by_key` is the key-based variant that [Checked comparison protocol v1](../language/checked-comparison-protocol-v1.md#standard-natural-sorting-v1-owner-requested-convenience-target) leaves open. It follows the sorting rules there:

- The sort is stable: rows with the same key keep their order.
- A key is an `int`, `double`, `bool` or `String`. `false` comes before `true`. Text is ordered by code points. For `double`, -0.0 comes before 0.0 and NaN comes last.
- The key function borrows one row. It cannot wait, and it cannot change the row or a variable outside it.
- `key` runs once per row, in row order, and every key is known before a row moves.

**8. Structs take type parameters, like classes.** This holds for ordinary and inverted structs. A literal names the type arguments, as `new Box<int>(…)` does for a class; `Entry { … }` without them is an error that shows how to write it.

```atto
define pub inverted struct Entry<K, V> as
  pub let K key;
  pub let V value;
end

pub fnc main(): int {
  const mut es = new InvertedArray<Entry<String, int>>();
  es.push("a", 1);                                          // the array gives K and V
  es.push(Entry<String, int> { value: 2, key: "b" });
  return es[0].value * 10 + es[1].value;   // 12
}
```

Each set of type arguments has its own columns, so every field must be a column type for the arguments that are used (chapter 27).

## Decisions needed

| Question | Choice made by the implementations below |
| --- | --- |
| May `InvertedArray<T>` hold an ordinary class or struct? | Yes, when written explicitly |
| Is `Array<T>` allowed for an inverted `T`? | No. Chapter 27 forbids changing its layout silently, so it is an error that names `InvertedArray<T>` |
| Does `push` take field values in declaration order, as the conformance fixtures do? | Yes, besides `push(new T(...))` and struct literals |
| Can `String` be a column? | Yes, as a column of handles. Chapter 27 limits its first ABI to scalars |
| What does `push` return for an inverted class? | Nothing. Chapter 27 returns a generational handle, which no implementation has for this source form |
| Can an inverted type be generic? | Yes, a class and a struct, as in `InvertedArray<Entry<String, int>>` (rule 8) |

## Documents that disagree

1. **Grammar.** `grammar/grammar.ebnf` accepts `inverted struct` but has no `inverted class`; chapters 10 and 27 have both.
2. **Mutable bindings.** Chapter 27 and the `dop-inverted-v1` fixtures in atto-platform-conformance declare the store with a plain `let`, and the fixtures then push to it. [Local binding mutability v1](../language/local-binding-mutability-v1.md) requires `mut` to change the object. The implementations require `mut`, so they reject those fixtures as written.
3. **Unmarked fields.** Chapter 27's `move_by` assigns to `f32 x` and `f32 y`, which have no `let`. Under [field binding defaults v2](../language/class-field-binding-defaults-v2.md) they are read-only.

Suggested fixes: add `inverted` to the class grammar, write `let mut` in chapter 27 and the fixtures, and mark the example's written fields `let`. This proposal changes none of them.

## Implementation evidence

| Compiler | Classes | Structs and `impl` | `double` columns | `InvertedArray` in actor state |
| --- | --- | --- | --- | --- |
| Cranelift | [#1223](https://github.com/atto-lang/atto-source.cranelift/pull/1223) | same frontend | [#1291](https://github.com/atto-lang/atto-source.cranelift/pull/1291) | yes, with `String` columns since [#1389](https://github.com/atto-lang/atto-source.cranelift/pull/1389) |
| LLVM | [#2720](https://github.com/atto-lang/atto-source.llvm/pull/2720) | same frontend | [#2808](https://github.com/atto-lang/atto-source.llvm/pull/2808) | yes, with `String` columns since [#2980](https://github.com/atto-lang/atto-source.llvm/pull/2980) |
| .NET | [#1431](https://github.com/atto-lang/atto-source.net/pull/1431) | [#1485](https://github.com/atto-lang/atto-source.net/pull/1485) | [#1496](https://github.com/atto-lang/atto-source.net/pull/1496) | [#1438](https://github.com/atto-lang/atto-source.net/pull/1438), with `String` columns since [#1516](https://github.com/atto-lang/atto-source.net/pull/1516) |
| Java | [#4279](https://github.com/atto-lang/atto-source.java/pull/4279) | [#4327](https://github.com/atto-lang/atto-source.java/pull/4327) | yes | yes, since [#4388](https://github.com/atto-lang/atto-source.java/pull/4388) |
| Graal | [#87](https://github.com/atto-lang/atto-source.graal/pull/87) | [#101](https://github.com/atto-lang/atto-source.graal/pull/101) | yes | as on Java |

| Compiler | `insert`, `remove_at` | `sort_by_key` | Structs with type parameters |
| --- | --- | --- | --- |
| Cranelift | [#1511](https://github.com/atto-lang/atto-source.cranelift/pull/1511) | [#1516](https://github.com/atto-lang/atto-source.cranelift/pull/1516) | [#1521](https://github.com/atto-lang/atto-source.cranelift/pull/1521) |
| LLVM | [#3127](https://github.com/atto-lang/atto-source.llvm/pull/3127) | [#3127](https://github.com/atto-lang/atto-source.llvm/pull/3127) | not yet |
| .NET | [#1611](https://github.com/atto-lang/atto-source.net/pull/1611) | [#1618](https://github.com/atto-lang/atto-source.net/pull/1618) | [#1623](https://github.com/atto-lang/atto-source.net/pull/1623) |
| Java | [#4534](https://github.com/atto-lang/atto-source.java/pull/4534) | [#4537](https://github.com/atto-lang/atto-source.java/pull/4537) | [#4547](https://github.com/atto-lang/atto-source.java/pull/4547) |
| Graal | [#213](https://github.com/atto-lang/atto-source.graal/pull/213) | [#213](https://github.com/atto-lang/atto-source.graal/pull/213) | [#219](https://github.com/atto-lang/atto-source.graal/pull/219), open |

Cranelift and LLVM share one frontend, and Graal uses Java's. So there are three independent implementations of the rules, not five. Each compiler has its own tests of compiled programs; atto-platform-conformance has shared fixtures for this source form in `inverted-objects-v1`; they do not cover rules 7 and 8 yet.

Not implemented anywhere: generational handles, concurrent borrows of disjoint fields or row ranges, and explicit vectorised loops.
