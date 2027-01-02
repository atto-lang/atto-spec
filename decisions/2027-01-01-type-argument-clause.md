# Decision 2027-01-01: `with <...>` is the clause for compile-time arguments

**Status:** Accepted by the language owner on 2027-01-01 for literals. Derived
bundles use the same clause and change with them.

## Rule

```atto
const Array a = [1, 2, 3] with <type=int, size=3>;
const Array<infer X from Base> b = [1, 2, 3] with <size=infer>;
type X = T with <size=6>;
```

1. After a literal and in a derived bundle, the compile-time clause is written in
   angle brackets. Its keys, values and checks are those of
   [parametric bundles](../language/parametric-bundles-inference-v1.md).
2. The earlier spelling in braces, `[1, 2, 3] with {type=int, size=3}` and
   `T with {size=6}`, is an error. A diagnostic SHOULD name the new spelling.
3. Everything else with `with` stays: `[1, 2, 3] with T`, `[1, 2, 3] as <type=int>`,
   the copy-update `value with {age: 31}`, and options in braces after `spawn` and
   `thread.create`.

## Why

`<...>` now always means compile-time arguments: in a type, in a generic call, after
[a variant of an enum](2027-01-01-generic-enum-variants.md), after a literal and in a
bundle. Braces after `with` always hold values of the running program. Before, only
`=` or `:` inside the braces told a type argument from a changed field.

## What it replaces

- The braces in rules 11 and 12 of the
  [grammar corpus decision](2026-12-31-grammar-corpus-gaps.md).
- The last paragraph about the clause in the
  [variant decision](2027-01-01-generic-enum-variants.md), which left literals as
  they were.

## Support

| Backend | State |
| --- | --- |
| rs | Had `with {size=infer}` and `with {size=N}` after a list for fixed-size struct arrays. It changes with this decision |
| LLVM, Cranelift, Java, Graal, .NET | No clause after a literal or in a bundle yet |

No shared library program or conformance program outside this repository uses the
old spelling.
