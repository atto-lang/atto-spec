# Methods of enums

Status: **PROPOSED** 2027-01-02 (S-83). The language owner agreed that enums should
have methods in every compiler. The rules below are for the owner to confirm.

[Chapter 02](../spec/02-types-and-patterns.md#classes-records-structs-enums-adts) says
that enum methods are intended, and the
[decision on generic enums](../decisions/2027-01-01-generic-enum-variants.md#not-decided-here)
left them open. No text says how one is written or what it may do with the value.

## Source

```atto
define enum Poll<T> {
    Ready { value: T },
    Pending,

    is_ready(): bool {
        return match self over on Ready { value } -> true, on Pending -> false end;
    }
    or_else(T other): T {
        return match self over on Ready { value } -> value, on Pending -> other end;
    }
}

define enum Tree {
    Leaf,
    Node { left: Tree, value: int, right: Tree },

    total(): int {
        return match self over
            on Leaf -> 0,
            on Node { left, value, right } -> left.total() + value + right.total()
        end;
    }
}

pub fnc main(): int {
    val a = Poll<int>.Ready { value: 40 };
    let Poll<int> b = Poll.Pending;
    return a.or_else(0) + b.or_else(2);   // 42
}
```

## Rule

1. **Place.** Methods stand in the body of the enum, after its variants, in the
   braces form and in the `as … end` form. They are written like the methods of a
   class. A name followed by `(` starts a method.
2. **`self` is the whole value.** Its type is the enum with its own type parameters,
   here `Poll<T>`. A method reads the fields of a variant with `match self`.
3. **A method only reads.** `self` is lent to it, like the receiver of a class method
   that changes nothing. It cannot `set self`, change a field, or use `take! self` or
   `match take! self`. `(self)` and `(this)` may be written. `(mut self)` is an error.
4. **Ownership follows the enum.** If the enum is a value, a field is copied out. If
   it owns something, the [match rules](../decisions/2027-01-01-enums-own-their-fields.md#rule)
   apply: an arm of `match self` may read a lent field, but not keep or return it.
   So `or_else` above is an error for a `T` that has an owner, and the error names
   the type that it was used with.
5. **Type parameters.** A method sees those of its enum, with their bounds, and may
   have its own. Each set of types gets its own compiled copy.
6. **Calls.** `a.or_else(0)` is chosen at compile time from the type of `a`. There is
   no dynamic dispatch. The type arguments of the enum must be known before the call:
   `Poll<int>.Pending.or_else(2)` is valid, `Poll.Pending.or_else(2)` is not, because
   an argument of a later call is
   [not evidence](../decisions/2027-01-01-generic-enum-variants.md#rule) for `T`.
7. **Names.** A variant and a method of one enum cannot have the same name. Methods
   overload by argument count, as in a class.
8. **Visibility** is that of a class method.
9. **Actors.** Methods do not change whether an enum is
   [plain data](../decisions/2026-12-31-plain-data-enums-in-actors.md). They are code,
   not part of a message or of saved state, so changing one does not change the
   contract of an actor. An actor that calls one counts as changed code.

## Why

| Language | Where methods stand | May a method change the value? |
| --- | --- | --- |
| Rust | In a separate `impl` block | Yes, with `&mut self` |
| Swift | In the body of the enum | Yes, if marked `mutating` |
| Scala 3 | In the body of the enum | No, cases are immutable |
| Gleam | No methods, only functions | No |

AttoLang already writes the methods of a class in its body, so the enum does the same.
Only reading is the smallest useful step: it needs no new ownership rule, and allowing
more later breaks no program. A function that takes the value,
`fnc insert(rebind Tree<int> tree, int key)`, covers the other cases today.

## What must be rejected

| Program | Reason |
| --- | --- |
| A variant `Ready` and a method `Ready()` in one enum | two meanings for one name |
| `(mut self)`, `set self <- …` or `take! self` in an enum method | a method only reads |
| `match take! self` | the same |
| Returning a lent field: `on One { box } -> box` where `box` is an object | the method does not own it |
| `Poll.Pending.or_else(2)` | `T` is unknown |
| A variant after the first method | variants come first |
| `a.missing()` | no such method |

## Not proposed here

- Methods that change or take the value.
- Static methods, and constants in an enum.
- Enums that implement an interface.
- Derived methods, such as `map`.

## Support on 2027-01-02

From reading the sources, not from running programs.

| Backend | State |
| --- | --- |
| Java, Graal | In the `as … end` form, for enums that are not generic. Not in the braces form |
| rs (browser compiler) | Refused with a message that says so |
| Cranelift, LLVM, rs (`nominal/`), .NET | None: an enum holds only variants |

## Checks for every backend

- Run the program above, with both forms of the declaration.
- Run a method on a generic enum with two different types, one that calls another
  method, and one on an enum that contains itself.
- Call a method on a local, a parameter, a field, an array element and a fresh value.
- Import an enum with methods from another file.
- Use an enum with methods as the mail and the state of an actor.
- Refuse every program of the table above before an artifact is written.
