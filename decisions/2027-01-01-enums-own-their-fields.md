# Decision 2027-01-01: an enum owns its fields

**Status:** Normative from 2027-01-01. The language owner asked for a rule taken
from modern languages. This closes "enums that contain themselves" in
[type arguments of a generic enum's variant](2027-01-01-generic-enum-variants.md#not-decided-here).

A **value** below means a `string` or a scalar, as in
[`a <- b` borrows](2026-12-31-arrow-borrows.md). Everything else, such as a class
instance, an array or a mutable collection, can change and has one owner.

## Source

```atto
define enum Tree<T> {
    Leaf,
    Node { left: Tree<T>, value: T, right: Tree<T> }
}

fnc total(Tree<int> tree): int {
    return match tree over            // lends: tree is still usable
        on Leaf -> 0,
        on Node { left, value, right } -> total(left) + value + total(right)
    end;
}

fnc insert(mut Tree<int> tree, int key): Tree<int> {
    return match take! tree over      // takes: the arm owns left and right
        on Leaf -> Tree<int>.Node { left: Tree<int>.Leaf, value: key, right: Tree<int>.Leaf },
        on Node { left, value, right } -> key < value
            ? Tree<int>.Node { left: insert(take! left, key), value: value, right: right }
            : Tree<int>.Node { left: left, value: value, right: insert(take! right, key) }
    end;
}
```

## Rule

1. **What an enum is.** An enum whose fields are all values, or enums of values,
   is a value itself. Any other enum **owns** something, so it has one owner, like
   a class instance. This follows from the declared fields and does not depend on
   the variant that a value holds: `Tree<int>.Leaf` has an owner too.
2. **Building a variant takes the fields.** A field that is not a value needs an
   owned one: `new T()`, a literal, a call that returns an owned value, `take! b`
   or `copy! b`. A plain name is an error, as in a
   [field write](2026-12-31-arrow-borrows.md#fields). In a returned variant a plain
   local name is enough, because `return p` already moves `p`. `Some`, `Ok` and
   `Err` have the same exception.
3. **`match x` lends.** The arms read the fields through `x`. While an arm uses
   them, `x` may be read and lent again, but not set, changed or moved. A binding
   cannot be taken, changed, or kept after `x` ends.
   A field that is a value, or an `ActorRef`, is copied out. An arm that binds only
   such fields holds nothing, so it may take, set or change `x`.
4. **`match take! x` takes.** The arm owns what it binds. Fields that the pattern
   does not name are dropped. `x` is gone in every arm, also in `on _`. A match on
   a fresh value, such as the result of a call, takes it as well.
5. **Guards only look.** `when` reads the bindings. It cannot take them, because a
   later arm may still need them.
6. **Dropping** an enum drops the fields of its active variant, each exactly once,
   in the [order of other owned values](2026-12-22-drop-cleanup-ordering.md).
   Dropping a long chain must not overflow the stack.
7. **An enum may contain itself,** directly, through other enums, or inside an
   `Array`, `Option` or class. No keyword or box type is written. The compiler
   stores the nested value behind a handle.
8. **A value must be possible.** If every variant needs another value of the same
   enum, as in `define enum Bad { A { next: Bad } }`, the declaration is an error.
9. **`Option` and `Result` follow rules 3 to 6,** because they are enums.

Being generic changes nothing: `Poll<int>` is a value and `Poll<Box>` has an owner.

## Why

| Language | Payload | `match` on a variable | Recursion |
| --- | --- | --- | --- |
| [Rust](https://doc.rust-lang.org/reference/patterns.html#binding-modes) | Owned by the enum | `match x` moves, `match &x` lends | Needs [`Box`](https://doc.rust-lang.org/book/ch15-01-box.html) |
| Swift, [noncopyable types](https://github.com/swiftlang/swift-evolution/blob/main/proposals/0432-noncopyable-switch.md) | Owned by the enum | `switch x` lends, `switch consume x` takes | [`indirect case`](https://docs.swift.org/swift-book/documentation/the-swift-programming-language/enumerations/) |
| [Pony](https://tutorial.ponylang.io/reference-capabilities/consume-and-destructive-read.html) | An `iso` field has one owner | Moving out is always written: `consume x` | Nothing to write |
| [Scala](https://docs.scala-lang.org/scala3/book/types-adts-gadts.html), [Gleam](https://tour.gleam.run/everything/) | Shared and immutable, kept by a garbage collector | Reads | Nothing to write |

All three languages with ownership let the enum own its payload. For `match`,
AttoLang follows Swift, because its own rule is already the same everywhere else:
a plain name lends, and `take!` transfers. Rust's default would make
`match tree over` end the use of `tree` without a word at the call site.

Scala's and Gleam's sharing needs a garbage collector or reference counts, which
the [zero-GC rule](2026-12-22-aot-zero-gc-invariant.md) excludes. Their way of
writing recursion, with no `Box` or `indirect`, costs nothing and is kept.

## What must be rejected

| Program | Reason |
| --- | --- |
| `Shape.One { box: b }` where `b` is a local object | write `take! b` or `copy! b` |
| `take! box` in an arm of `match s over on One { box }` | the match only lends |
| `set s <- ...` or `take! s` in an arm that uses a lent field | `s` is lent |
| `h.clear()` in an arm of `match h.shape`, when `clear` changes `h` | the arm still reads a field of `h` |
| `box.grow()` on a lent field, when `grow` changes the object | the loan is read-only |
| Returning a lent field of an enum parameter | the callee does not own it |
| Reading `s` after `match take! s` | `s` was moved |
| `match take! s` in a loop that does not give `s` a new value | moved twice |
| `define enum Bad { A { next: Bad } }` | no value can exist |

## Boundaries

- **Actors.** The [plain-data rule](2026-12-31-plain-data-enums-in-actors.md) is not
  widened. Whether an owning enum may be a message or actor state follows the rules
  for the objects inside it. A backend that cannot move one refuses the program.
- **Equality.** `eq` [compares every level](2026-12-31-equality.md). A backend that
  cannot do this yet for an owning enum refuses it, and never compares identity.
- **Resources.** A field that must be closed, joined or awaited needs a drop that
  does so. Without one, a backend refuses the field.

## Not decided here

- Changing a field in place through a match, such as `match borrow! mut x`. Today a
  program takes the value and builds a new one.
- Reading a field with `as` in a match that takes the value.
- Limits on how deeply a value may be nested.

## Conformance obligations

- Build, lend twice, and take a variant that holds an object and one that holds an
  array.
- Run a recursive generic enum, two enums that contain each other, and one that
  contains itself inside an `Array` and an `Option`.
- Take a variant with a field that the pattern does not name, in a loop that would
  run out of memory if the field stayed.
- Reject every program of the table above before an artifact is written.

## Support

| Backend | State |
| --- | --- |
| Cranelift | Done ([#1340](https://github.com/atto-lang/atto-source.cranelift/pull/1340), [#1358](https://github.com/atto-lang/atto-source.cranelift/pull/1358)) |
| LLVM | Done ([#2906](https://github.com/atto-lang/atto-source.llvm/pull/2906), [#2942](https://github.com/atto-lang/atto-source.llvm/pull/2942)) |
| rs (WebAssembly, `nominal/`) | Done ([#2578](https://github.com/atto-lang/atto-source.rs/pull/2578), [#2592](https://github.com/atto-lang/atto-source.rs/pull/2592)) |
| .NET | Done ([#1472](https://github.com/atto-lang/atto-source.net/pull/1472)) |
| Java | Done ([#4307](https://github.com/atto-lang/atto-source.java/pull/4307)). An arm of a match on a local `Option` may still take the value, which uses up the option |
| Graal | Done ([#107](https://github.com/atto-lang/atto-source.graal/pull/107)), with the same `Option` gap as Java |
| rs (browser compiler, `src/`) | Done ([#2600](https://github.com/atto-lang/atto-source.rs/pull/2600)). Not yet in class fields, actors or suspending functions, or as the result of a ternary |
| C | Enums without fields |
| Others | No enums with fields |

Every backend refuses `eq` on an enum that owns something. None can change a field in place through a match.
