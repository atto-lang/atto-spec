# Decision 2026-12-31 — Function type spellings, and `async fnc` means `susp fnc`

**Status:** Normative from 2026-12-31. Decided by the language owner. Java
implements the function types in
[atto-source.java#4136](https://github.com/atto-lang/atto-source.java/pull/4136).
No other backend has been checked against this page.

## Function types

These all name the same type. The spelling never affects type identity,
overloads, effects, ownership or generated code.

| Spelling | Note |
| --- | --- |
| `fnc(int, int) => int` | |
| `fnc(int, int) -> int` | |
| `(int, int) => int` | |
| `(int, int) -> int` | Not directly after a result `:`, see below |
| `(int, int). => int`, `(int, int). -> int` | |
| `\|int, int\|. => int`, `\|int, int\|. -> int` | `\|\|. => int` has no parameters |
| `Fnc<int, (int, int)>` | Result first. `.(int, int)` and `(\|int, int\|)` also work as the list |

The owner listed these forms and ended the list with "etc". `fnc(A) -> R` and
`(A) -> R` were not on the list by name. They are included because this grammar
already had them.

**Result position.** After the `:` of a function or lambda, `(A, B) -> body`
keeps its meaning: a tuple result, then the body. A function type there needs
`fnc(A, B) -> R`, `=>` or a dotted form.

**`Fnc` with a parenthesized last argument** is always result first. This closes
the compatibility question in
[lambda return types](../language/lambda-return-types-v1.md) and
[unit, tuple and record](../language/unit-tuple-record-v3.md). The older
`Fnc<A, B, R>` without a parenthesized list stays a compatibility form with the
result last.

## `async fnc`

`async` is a source alias of `susp`, exactly like `suspends`:

- `async fnc f(): int` has the suspension effect. A call evaluates to `int`, not
  to a `Future<int>`. Use `task { }` to get a `Future`.
- `async` is legal wherever `susp` is, and follows the same rules. Combining it
  with another marker (`async susp`) is a duplicate-modifier error.
- `susp` is the preferred spelling. The formatter rewrites `async` to `susp`.

This supersedes the rejection of `async fnc` in chapter 21.

**Migration.** Java gave `async fnc` a different meaning: a call started a task and
returned its `Future`. Code that keeps that `Future` must use `task { }`, or an
ordinary `fnc` that returns `Future<T>`. A formatter must not rewrite `async` to
`susp` for a compiler that still has the old meaning.

## Conformance obligations

- Every spelling in the table compiles as a parameter, a local type, an alias and
  a type argument, and accepts the same function.
- A function of the wrong type is rejected before guest code runs, for every
  spelling.
- `Fnc<int, (string)>` takes a `string` and returns an `int`.
- `async fnc` and `susp fnc` versions of one program give the same result, or the
  same rejection.
