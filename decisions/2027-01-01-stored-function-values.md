# Decision 2027-01-01: where a function value may be kept

**Status:** Normative from 2027-01-01. Decided by the language owner, on a proposal
by Claude. The owner confirmed the main rule; Claude wrote the details. Support is
recorded per backend below.

## The question

May a function value be kept in an object field, in an array or another
collection, or stand for a type parameter?

- [Unit, tuple and record](../language/unit-tuple-record-v3.md) already lets
  `Option`, `Result`, records, tuples, arrays and maps hold function values, under
  the normal ownership rules. It does not say what those rules are for a function.
- [Objects in lambdas](2027-01-01-objects-in-lambdas.md) already speaks of a lambda
  that is stored in a field.
- [Callable and owned-closure ABI v1](../language/callable-owned-closure-abi-v1.md)
  refuses object captures and a closure inside a closure. That reads as a rule of
  the language, but it is the limit of one ABI version.
- The shared library depends on the answer. `std.stream`, `std.timer` and
  `std.observable` keep functions in fields.

## Rule

**A function value may be kept wherever a class instance may be kept**, with the
same ownership rules. It is a value with one owner, and it is not copyable.

1. **Places.** Locals, fields of classes and structs, `Option`, `Result`, records,
   tuples, arrays, lists, the values of a map, and the captures of another lambda.
2. **Putting one in.** A lambda written in place, and a function named by its
   declaration, need no operator. A variable or parameter that holds a function
   needs `take!`, and cannot be used afterwards. A parameter that is kept is marked
   `rebind`.
3. **Calling one.** `self.on_event(x)` calls the function in the field `on_event`,
   and `handlers.get(i)(x)` calls an array element. The place is borrowed until the
   call finishes. Until then the function cannot be replaced, moved or dropped,
   also not by its own body.
4. **Names.** A class may not declare a method and a field of function type with
   the same name, so `self.f(x)` has one meaning.
5. **Taking one out** follows the rules for an object in the same place. A plain
   read lends it. A function that is only lent cannot be kept.
6. **Dropping.** The place owns the function, and the function owns its captures.
   Dropping or replacing the value in the place drops both exactly once.
7. **Type parameters.** A function type may be the argument for a type parameter
   without a bound, as in `Box<fnc(int) => int>`. Function values have no equality,
   order, hash or text form, so a parameter that needs one is refused with
   `E_GENERIC_BOUND`. A function type cannot be a map key or a set element.
8. **Tasks.** An object or collection that holds an ordinary function value is not
   `Sendable`, because what the function captured is not part of its type. One that
   holds only [`Sendable` functions](2026-12-31-sendable-functions.md) can be.
9. **Actors.** Nothing changes. A message, a snapshot, an event and saved state may
   not contain a function value at any depth. Any other actor state that holds one
   follows the hot upgrade rule in
   [closure placement](../language/closure-placement-u32-v1.md).

```atto
define pub class Button as
    let (fnc(int) => int) on_press;

    pub constructor(rebind (fnc(int) => int) on_press) {
        self.on_press = take! on_press;
    }

    pub fnc press(int times): int { return self.on_press(times); }
end

fnc twice(int n): int { return n * 2; }

fnc example(): int {
    val Button a = new Button(twice);              // a declared function
    val int step = 3;
    val Button b = new Button(|int n| -> n + step); // a lambda that copies step
    return a.press(10) + b.press(19);              // 20 + 22 = 42
}
```

## Why

- **The same rule as for objects.** Programmers already know who owns an object in
  a field or an array. A separate rule for functions would be one more thing to
  learn, and a compiler already has to drop the object correctly.
- **Callbacks need it.** Without it, a button, a timer or a stream needs a class
  for each operation.

## Alternatives not chosen

- **Fields only.** `Option<fnc() => void>` and a list of listeners are as common as
  a single callback, and `Option` and arrays were already allowed.
- **Copyable when everything captured is copyable.** The captures are not part of
  the type, so a compiler could not check it after the value has been stored.
- **Shared ownership by default.** Two places would silently share what the
  function captured. `Shared<T>` stays explicit.

## What backends must do

- Refuse a place they do not support with a diagnostic that names it, before any
  output is written. A limit of one ABI version, such as captures that are numbers
  only, is a limit of that backend and not a rule of the language.
- Keep the code of every stored function in the ahead-of-time program. Storing one
  may not need a JIT, an interpreter or a tracing collector.

## Conformance

A program is needed for each of these:

- Call a function kept in a field, an `Option`, an array and a generic class.
- Replace a stored function, and count the drops of what the old one captured.
- Keep a function inside a lambda, and that lambda in a field.
- Refuse: a name used after `take!`, a lent function that is stored, a method and
  a function field with one name, a function type as a map key or for a parameter
  with a bound, an object with a function value captured by a task, a message with
  a function value, and a function that replaces itself during its call.

## Support

Checked on 2027-01-01 in the interpreter and on atto-source.java and atto-source.graal
([#4320](https://github.com/atto-lang/atto-source.java/pull/4320),
[#98](https://github.com/atto-lang/atto-source.graal/pull/98)), and on 2027-01-02 on
Cranelift and LLVM
([#1467](https://github.com/atto-lang/atto-source.cranelift/pull/1467),
[#2999](https://github.com/atto-lang/atto-source.llvm/pull/2999)). Java and Graal give
the same results, and so do Cranelift and LLVM. Most of the programs are in the
conformance suites
[`stored-function-values-v1`](https://github.com/atto-lang/atto-platform-conformance/tree/main/fixtures/stored-function-values-v1)
and, for functions that may wait,
[`susp-function-values-v1`](https://github.com/atto-lang/atto-platform-conformance/tree/main/fixtures/susp-function-values-v1).

| Case | Java and Graal | Cranelift and LLVM |
| --- | --- | --- |
| Call from a field, an `Option`, an array and a `Box<T>` | Works | Works |
| A lambda that keeps a function or an object, kept in a field | Works | Works |
| Replace the function in a field | Works. The drops were not counted | Works. The drops were not counted |
| A `susp fnc` in a field, an `Option` and an array, and as a result | Works | Works |
| A name used after `take!`, and storing a variable without `take!` | Refused | Refused |
| A method and a field with one name | Refused | Refused |
| A task that captures an object with a function | Refused | Refused, but the message says that the name is unknown |
| A function that replaces itself during its call | Refused | Refused |
| A waiting function that is called without `await` | Not refused: the call runs at once and gives the result | Refused |
| Values of a map | Not supported, and refused | Not supported, and refused. So is a `Map<int, int>` |
| A callee that keeps a function that it was only lent | Refused | Refused |
| `==` between two functions, or values that contain them | Refused. `eq` on two objects with a function field is not checked | Refused, also for two objects with a function field |

The Cranelift and LLVM results are for `emit-hosted-nominal-object-v1` and
`--emit-nominal-llvm-v1`. Other commands of these compilers, and the Rust compiler,
were not checked again. .NET runs `alloc.callable`,
where a lambda keeps two functions
([atto-common-source#662](https://github.com/atto-lang/atto-common-source/pull/662)).
Other cases were not checked on .NET.
