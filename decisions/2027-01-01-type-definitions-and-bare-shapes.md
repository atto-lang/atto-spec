# Decision 2027-01-01: `define type X = T`, and a bare `{x: int}` type is closed

**Status:** Accepted by the language owner on 2027-01-01. Rule 2 holds "for now",
so a later decision may change it. TARGET in the grammar; no backend has been
verified against it.

## Rule

```atto
define type Scores = Map<string, int>;
define type Id as int | string;

fnc exact({x: int} p): int { return p.x; }
fnc at_least(~{x: int} p): int { return p.x; }
```

1. **Both spellings define a type.** `define type X = T;` and `define type X as T;`
   mean the same. `declare type X = T;` and `denote type X = T;` keep `=` only, and
   the forms with an inline `interface` or `trait` keep `as` only.
2. **A bare shape is closed.** `{x: int}` as a type admits a value whose accessible
   fields are exactly the named ones, in any order. A value with another accessible
   field is a compile error.
3. **A marked shape is open.** `~{x: int}`, `structural {x: int}` and
   `struct{x: int}` admit more fields. A diagnostic for rule 2 SHOULD name `~`.

Both kinds of shape are read-only. An empty shape `{}`, an optional field
`{x?: int}` and a wildcard field `{x: _}` stay errors in a type.

## Why

- The `=` form was already in the grammar and in
  [unified define declarations](../language/unified-define-declarations-v1.md).
  [Type declarations](../language/type-declarations-v1.md) called it an error.
- [Chapter 17](../spec/17-primitives-and-core-types.md) listed `{a: int}` as closed.
  [Anonymous structural shapes](../language/anonymous-structural-shapes-v1.md), a
  proposal, called it open. `~` already says "open", so the bare form can mean
  something else, and it now agrees with `Record<{x: int}>`, which is closed too.

## What must be rejected

| Program | Reason |
| --- | --- |
| `exact(p)` where `p` has fields `x` and `y` | the shape is closed; write `~{x: int}` |
| `define type X as \| int;` | a union needs a type on both sides |
| `declare type X as int;`, `denote type X as int;` | these take `=` |

## Support

| Backend | State |
| --- | --- |
| rs (WebAssembly) | The [single-field slice](../language/readonly-single-field-shape-abi-v0.md) treats `{foo: int}` as open. It must reject extra fields or require `~` |
| Java, LLVM, .NET | The shared fixture `readonly-shape-projection-v1` passes a class with the extra field `padding` to `{x: int}`. It must use `~{x: int}` |
| Cranelift, Graal, others | Not checked |

Conformance obligations: [type-definitions-and-bare-shapes-v1](../conformance/type-definitions-and-bare-shapes-v1.json).
