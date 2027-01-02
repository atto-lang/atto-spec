# Unary dotted payload patterns

**Scope.** The browser supports dotted capture and discard. Named comparison
is provisional under [draft #767](https://github.com/atto-lang/atto-spec/pull/767).
Grammar acceptance alone establishes no compiler support. Preserve the
undotted binding syntax in its existing profile.

The [explicit ADT proposal](https://github.com/atto-lang/atto-spec/blob/0aff565fde13a291fe541333a5c052ca0f090211/language/explicit-adt-pattern-bindings-v1.md)
distinguishes three uses of a unary payload slot. Track these forms separately
from the [undotted profile](../language/adt-payload-discard-patterns-v1.md).
The grammar describes their syntax. Backends must report support separately
for captures, discards and existing-value comparisons.

| Pattern | Operation |
| --- | --- |
| `Err.(-> message)` | Bind the payload in this arm, including its guard. |
| `Err.(message)` | Compare the payload with the value of an existing `message` in the enclosing scope. |
| `Err.(_)` | Match the tag and discard the payload. |

The same distinction applies to `Ok` and `Some`. The constructor expression
`Err("bad")` keeps its parentheses. When migrating a guard that introduces
a name, preserve the binding arrow inside the pattern.

```atto
fnc code(Result<int,string> reply): int {
  match reply over
    on Err.(-> message) when message == "bad" -> { return 42; }
    on Err.(-> message) -> { stdio.println(message); return 1; }
    on Ok.(-> n) -> { return n; }
  end
}
```

Evaluate the subject once. Check the tag before projecting the payload.
A false guard ends the first binding's lifetime and leaves the original
payload available to the next arm. For example, `Err("busy")` prints
`busy` and returns 1. An `Ok(17)` skips both error arms and returns 17.

An unresolved comparison operand is an error. A comparison with a runtime
value needs a fallback for unequal payloads. A backend that only implements
capture can express the same simple string comparison using
`on Err.(-> message) when message == expected` with an in-scope `expected`.
Report unsupported comparison syntax separately from name resolution errors.

This slice leaves legacy fixtures, constructor arity, and the remaining
proposal forms unchanged. See the [conformance cases](../conformance/dotted-payload-patterns-v1.json).
