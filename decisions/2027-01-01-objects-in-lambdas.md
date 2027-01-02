# Decision 2027-01-01 — What a lambda does with an object from outside

**Status:** Normative from 2027-01-01. Claude proposed the rule, and the language
owner told Claude to settle the question; the owner can change it. What each
compiler does is in [Support](#support).

## The question

May a lambda that outlives the function that made it keep an object?

- [Canonical lambdas](../language/canonical-lambdas-and-closures-v1.md) says that
  a compiler must not move an owned value implicitly to satisfy a closure. The
  ownership operators are
  [written at call sites only](2026-12-31-ownership-operators-call-site-only.md),
  so a program has no way to ask for the move either.
- The shared library needs it. `std/stream` returns lambdas that keep the stream
  they read from, and `std/observable` and `std/timer` build on `std/stream`.
- The Java ownership checker moves such an object into the lambda. Cranelift,
  LLVM and .NET refuse it.

## Rule

1. **A lambda that is only lent borrows.** This is a lambda written directly as
   the argument for a parameter that the callee does not keep. It may read
   objects from outside. The loan ends when the call returns.
2. **Any other lambda owns what it uses from outside.** That is a lambda that is
   returned, stored in a field or a local, or given to a parameter that takes
   ownership. What happens is decided where the lambda is written:

   | From outside | Effect | The name afterwards |
   | --- | --- | --- |
   | A copyable value that nothing in the lambda sets | Copied in | Usable |
   | A variable that the lambda sets | Moves in | An error to use |
   | An object that the function owns | Moves in | An error to use |
   | An object that is only lent to the function | **Error** | — |

3. **A lambda may be called many times, so its body may not give away an object
   that it keeps.** The body may read the object and lend it. `take!` on it,
   returning it, or moving it into a lambda inside is an error. The lambda drops
   the object once, when the lambda itself is dropped.
4. **To use one object from two places, share it explicitly**: capture a
   `Shared<T>`. It is frozen, so this is for objects that no longer change. A
   compiler never shares on its own.
5. **A call of a suspending lambda borrows the lambda until the call finishes.**
   The body may therefore read and lend what the lambda keeps across an `await`.
   Until then the lambda cannot be dropped or moved. It cannot be called again
   either, unless everything that it keeps is copyable and nothing sets it.

```atto
fnc titles(rebind Shelf shelf): fnc(int) => string {
    return |int n| -> shelf.title(n);   // shelf moves into the lambda
}

fnc wrong(Shelf shelf): fnc(int) => string {
    return |int n| -> shelf.title(n);   // error: shelf is only lent to wrong
}
```

Rule 2 replaces "do not implicitly … move" in canonical lambdas for these cases
only. Implicit cloning and sharing stay forbidden. A move without an operator is
not new: `return p` moves `p`, and a task
[moves the non-copyable values it captures](../language/generic-callables-v1.md#the-sendable-bound-owner-decision-2026-12-31).
A name used after the move is a compile error, so the move cannot go unnoticed.

## What it means for the shared library

- Functions that return a lambda over a stream mark the parameter `rebind`, and
  their callers write `take! source`. A callback that the lambda keeps is marked
  `rebind` too, because a function value
  [owns what it captured](../language/callable-owned-closure-abi-v1.md#ownership).
- `filter_stream`, `skip_stream` and the right side of `zip_stream` give the same
  stream to a future that continues later, which rule 3 refuses. `Shared<T>` is no
  way out: it is frozen, and reading a stream changes it. The stream has to hold a
  [suspending function](../language/susp-effect-shorthand-v1.md) instead,
  `susp fnc() => Step<T>`. Its body borrows the source while it waits, and an
  ordinary loop takes the place of the chained futures:

  ```atto
  fnc filter_stream<T>(rebind Stream<T> source, rebind (fnc(T) => bool) keep): Stream<T> {
      return new Stream<T>(susp || : Step<T> -> {
          while true {
              val step = await source.next();
              match step.item over
                  on Some(v) -> { if keep(v); do return yielded<T>(v); fi }
                  on None -> { return ended<T>(); }
              end
          }
      });
  }
  ```

- The shared library is written this way since 2027-01-01, so a compiler can
  enforce rules 2 and 3 without refusing it.

## Alternatives not chosen

- **A capture list**, such as `[take! source] || -> ...`. The move is visible
  where it happens, but it adds syntax to every compiler and to most lambdas in
  `std/stream`.
- **Keep refusing objects.** Nothing changes in the specification. `std/stream`
  is rewritten with a class for each operation in place of a lambda, and user
  code has to do the same.

## What backends must do

- Decide copy, move or loan before emitting an artifact, and name the lambda in
  the error when a moved name is used.
- Drop what a lambda keeps exactly once, last captured first, on every exit,
  including a panic while the lambda is being created.
- Keep the existing limits: actor state is never captured, and a task still
  accepts only a [`Sendable` function](2026-12-31-sendable-functions.md).

## Model

[lambda-object-capture-v1.smt2](../formal/lambda-object-capture-v1.smt2) follows
one object from the function into the lambda. It proves, for any number of calls,
that a call always finds the object, that the object is never dropped twice or
during a call, that it is dropped before the lambda is gone, and that a lent
object is never kept. It also shows a failure when the function may still drop an object that the lambda keeps, and when the
body may give the object away. It adds the handover to the
[closure lifecycle](../language/closure-lifecycle-induction-v1.md) model, which
covers the environment. The start and the end of a call are separate steps, so
the model also covers a call that waits (rule 5), with one call at a time. The model is not evidence for any compiler.

## Conformance

Programs are needed for each row of the table, for a lambda called twice, for the
three errors in rule 3, and for a count of drops after the lambda is returned,
replaced and never called.

## Support

Checked with the suite [`objects-in-lambdas-v1`](https://github.com/atto-lang/atto-platform-conformance/tree/main/fixtures/objects-in-lambdas-v1),
on 2027-01-01 on Java, Graal and .NET, and on 2027-01-02 on Cranelift and LLVM. It has
10 programs that must run and 14 that must be refused. Java and Graal pass all 24.
Cranelift and LLVM pass the same 20.

| Case | Java and Graal | Cranelift and LLVM | .NET |
| --- | --- | --- | --- |
| Rule 2: a copied value, an owned object and a variable that the lambda sets | Works | Works | Compiles; not run |
| Rule 2: the old name used afterwards | Refused, `E_MOVED` | Refused | Refused |
| Rule 2: an object that is only lent | Refused, `E_BORROW` | Refused | Refused |
| Rule 3: the body lends a kept object, or reads a kept `Option` | Works | Works | Not recorded |
| Rule 3: the body reads the objects in a kept `List` | Works | Not supported, and refused | Not recorded |
| Rule 3: `take!`, return, `throw!`, or a move into a lambda inside | Refused, `E_BORROW` | Refused | Refused |
| Rule 3: the same through `match` on an `Option` that the lambda keeps | Refused, `E_BORROW` | Refused | Refused |

Variables that a kept lambda sets have a suite of their own,
[`lambda-variables-v1`](https://github.com/atto-lang/atto-platform-conformance/tree/main/fixtures/lambda-variables-v1).
Java, Graal, Cranelift and LLVM pass all 16 programs. It includes a suspending lambda
that keeps its variables across an `await`.

The first suite also checks places that are not lambdas, because the object has an
owner there too:

- An object that `match` reads out of a field cannot be taken or thrown while
  something else holds the object around the field: `self`, a caller that lent it,
  or a lambda that keeps it. An `Error` that is only lent cannot be thrown. All of
  these compilers refuse this.
- If the function owns the whole object around the field, it may take the value
  out. That uses up the whole object, so a second take is `E_MOVED`. Java and
  Graal do this. Cranelift, LLVM and .NET refuse every such take.
- A function that owns an `Option<Error>` may throw the error in it. Java and Graal
  do this. Cranelift and LLVM refuse it. It was not recorded for .NET.

Not checked: how often an object is dropped, the rest of rule 5, and the Rust
compiler.
