# `set a <- b` borrows, and `set a <- take! b` moves

Date: 2026-12-31. Status: **owner decision; TARGET, backends NOT_EXECUTED**.
Replaces the transfer rule of the
[2026-11-27 ownership arrow](../language/copyable-ownership-v1.md#explicit-binding-ownership-arrow-owner-decision-2026-11-27),
where the arrow itself transferred ownership.

A **value** below means a `string` or a scalar (`int`, `bool`, `double`, `char`
and the other numeric types), as in
[returning a field through a borrowed receiver](2026-12-31-returning-fields-from-a-borrow.md).
Everything else, such as a class instance, an array or a mutable collection, can
change and has one owner.

## Locals

`let a <- ...;` declares a local and `set a <- ...;` gives an existing writable
local a new value. Both treat the right side the same way:

| Right side | Effect | `b` afterwards |
| --- | --- | --- |
| `b`, a value | `a` gets its own value | Usable, with no limits |
| `b`, anything else | `a` borrows `b`, read-only. Same as `borrow! b` | Usable, but see the limits below |
| `take! b` | Moves the value into `a` | An error to use, until it is given a new value |
| `copy! b` | `a` owns a checked shallow copy | Usable |
| `new T()`, a literal, or a call that returns an owned value | `a` owns the new value | — |

Ordinary arguments and read-only locals already work this way: a plain name
lends, and `take!` transfers. See
[argument borrowing](../language/implicit-argument-borrow-v1.md) and
[read-only local binding](../language/implicit-local-borrow-v1.md).

```atto
let Parcel b = new Parcel();
let Parcel a <- b;     // a borrows b; both can be read

set a <- new Parcel(); // the loan ends, and a owns a new Parcel
set a <- take! b;      // a owns what b had; reading b is now an error
set b <- new Parcel(); // b has a value again

let string t = "x";
let string s <- t;     // s has its own value
set t <- "y";          // fine; s is still "x"
```

### Limits while `a` borrows `b`

- `b` may be read, and lent again read-only.
- `b` may not be changed, set, moved or dropped.
- `a` may not be used after `b` goes out of scope.
- `a` is read-only, and `take! a` is an error, because `a` does not own the
  value.

The loan ends when `a` is set again or goes out of scope. A compiler may end it
at the last use of `a` if it proves this on every path.

```atto
let Parcel a = new Parcel();
if ready do
  let Parcel b = new Parcel();
  set a <- b;      // error: a is read after b is gone
fi
inspect(a);        // write `set a <- take! b;` above
```

### The arrow needs `let` or `set`

`a <- b;` is not a statement. Write `let` for a new local and `set` for an
existing place, also in the step of a loop.

| Statement | |
| --- | --- |
| `set a <- b;`, `set self.f <- take! b;`, `for (let i = 0; i < n; set i <- i + 1)` | Legal |
| `a <- b;`, `self.f <- take! b;`, `for (let i = 0; i < n; i <- i + 1)` | **Error**: write `set` |

A compiler must not read `a <- b;` as the comparison `a < -b` and drop the
result: a forgotten `set` would then lose the update without an error. Inside an
expression, as in `if a <-1 do`, it is still a comparison. The arrow before a
function name, as in `int <- twice(int x)`, gives the return type and takes no
`set`.

This rule is not new. [Ownership arrow](../language/copyable-ownership-v1.md#explicit-binding-ownership-arrow-owner-decision-2026-11-27)
already rejects a bare arrow.

## Fields

A field can outlive the local it was set from, so a field write never borrows
implicitly. For anything that is not a value, the write must say what happens:

| Statement | Effect |
| --- | --- |
| `set self.f <- take! b;` | Moves `b` into the field |
| `set self.f <- copy! b;` | The field owns a checked shallow copy |
| `set self.f <- new T();`, a literal, or a call that returns an owned value | The field owns the new value |
| `set self.f <- b;`, `b` is a value | The field gets its own value |
| `set self.f <- b;`, `b` is anything else | **Error** |

The same holds for a field of any other object, as in `set shelf.item <- b;`.
`share! b` is allowed where the field's type is a shared owner.

[Method receivers and field writes](2026-12-31-method-receivers-and-field-writes.md)
still decides which fields may be written. The `self.f = p;` form that gives a
field its first value in a constructor is not changed here.

## What backends must do

- Evaluate the right side once. If it fails, the destination keeps its old
  value.
- After it succeeds, drop the old value exactly once if the destination owned
  it. If the destination held a loan, end the loan and leave the lender's value
  alone.
- Track whether a local owns or borrows on every path. Where paths join, allow
  only what is legal for all of them. A local that borrows is never dropped as
  an owner.
- Reject an unproved loan before emitting an artifact. Never turn `set a <- b` into
  a move, a copy or a shared owner without saying so.
- For a field write without an operator, name `take!` and `copy!` in the error.
- Keep rejecting `set a <- a;` and `set a <- take! a;` as self-moves. A
  shadowing `let a <- a;` follows the table for locals.
- Give a string the same treatment as an `int`. An implementation may share the
  bytes, because a string never changes. `take! t` on a string is still allowed
  and still ends the use of `t`.
- `set self.f <- b;` for a generic `T` is an error, because `T` is not assumed
  to be a value.

## Migration

This changes the meaning of `let a <- b;` and `set a <- b;`, and rejects
`set self.f <- b;`, for everything that is not a value.

- Code that relied on the move must say `take!`.
- Code that changes `b`, or lets it go out of scope, while `a` is still in use
  must say `take!` or `copy!`.

## Backend status

Observed on 2026-12-31 with small programs; this is not conformance evidence.

| Program | Java | LLVM (`atto-llvm`) |
| --- | --- | --- |
| `set s <- t;` on strings, then read or change `t` | Runs | Rejected as not supported yet |
| `set shelf.label <- t;` on a string | Runs | Not tried |
| `set a <- b;` on objects, then read `b` | Rejected | Rejected: moves `b` |
| `set a <- take! b;`, strings and objects | Runs; reading `b` is an error | Does not parse |
| `set a <- borrow! b;` | Rejected | Does not parse |
| `set prev <- take! cur; set cur <- "c";` on strings | Rejected | Not tried |
| `set a <- a;` on an int | Runs; must be an error | Not established |
| `let a <- b;`, strings and objects | Rejected: takes only an int or bool literal | Not tried |
| `set shelf.item <- take! b;` on objects | Runs | Not tried |
| `set shelf.item <- b;` on objects | Runs; must become an error | Not tried |

Java was atto-source.java #4141 at 0f33bc057e with #4123, #4127 and #4115 merged
in. .NET, Cranelift and Rust were not tried.

## Conformance

`contracts/arrow-borrow-v1.json` in atto-platform-conformance lists the required
programs, and the five older cases in `ownership-arrow-v1.json` that it replaces.
