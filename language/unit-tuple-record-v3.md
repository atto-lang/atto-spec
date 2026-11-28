# Unit, contextual tuple and record literals — v3

Status: owner-directed language target (2026-11-28); compiler and guest execution NOT_EXECUTED. This amendment supersedes the contradictory literal classification rules in [inline collections v1](inline-collection-literals-v1.md), [aggregate constructor v2](entry-expression-and-record-literals-v1.md) and the singleton literal rules in [tuple destructuring](tuple-destructuring-v1.md). It does not alter unrelated Map, Entry, Pair, nominal Struct, callable, sequence or ownership rules.

## Anonymous expressions

| Source | Result |
| --- | --- |
| `()` | Unit |
| `(.)` | explicit Unit |
| `(||)` | zero-element Tuple |
| `(|5|)` | singleton Tuple |
| `(|5, "hi"|)` | two-element Tuple |
| `(5)` | grouped integer |
| `{}` | zero-field Record |
| `[]` | empty Array literal; unresolved element type needs context for operations requiring it |
| `(> 5, 6)` | sequence returning 6 |
| `(foo=5)` | Record with field foo |
| `("foo"=5)` | proposed equivalent static Record field spelling |

Unit has one value, is distinct from void, Never, None, the empty Tuple and empty Record, and has zero payload. It is immutable and trivially copyable. Implementations may erase physical storage but MUST preserve type, generic, optional-presence, call arity and message semantics. An explicit Unit literal never becomes another aggregate through contextual inference. No wire-format change is admitted by this amendment.

A complete call argument consisting of a single period is shorthand for explicit Unit: `f(.)` and `f((.))` pass one argument; `f()` passes none; `f(5, ., 6)` passes three. Bare period elsewhere is not an expression. Member access, range/spread tokens, decimal lexing and existing call-label syntax remain unchanged. No omitted argument is introduced.

## Contextual tuple construction

An independently resolved expected Tuple shape permits parenthesis, bracket, paired-bar, or explicit tuple delimiters, including redundant outer grouping:
```atto
pub fnc foo(): Tuple[int, string] {
    return (5, "hi");
}
pub fnc bar(): Tuple[int, string] {
    return [5, "hi"];
}
pub fnc baz(): Tuple[int, string] {
    return |5, "hi"|;
}
pub fnc qux(): Tuple[int, string] {
    return (|5, "hi"|);
}
pub fnc grouped(): Tuple[int, string] {
    return ([5, "hi"]);
}
```

Expected type may originate from a declared return, typed initializer, resolved parameter or a known nested element type. Check exact arity and each element independently. Lower all spellings to the same typed tuple operation, evaluating source expressions once in order; never allocate an intermediary Array or silently convert an existing Array value into a Tuple. Anonymous tuple literals require `(|...|)`. In particular `(a,b)` and `(a,)` alone no longer infer Tuple. Existing explicitly typed factories remain valid.

For singleton shorthand, preserve an already well-typed tuple expression inside ordinary grouping rather than wrapping it again; use explicit delimiters to force wrapping. If both interpretations remain viable with different semantics, reject and request explicit delimiters. Do not let a speculative overload candidate alone choose a literal kind; if ordinary overload resolution does not give a unique interpretation, diagnose ambiguity. These precedence safeguards are implementation choices subject to owner review.

In definitive empty Tuple context `()`, `[]`, `||`, and `(||)` may all construct an empty tuple. In definitive empty Record context `()` and `{}` may construct an empty Record. Preserve typed empty Map braces; without expected Map type, `{}` means Record. An outer open Record annotation provides no expected tuple or record type for an arbitrary nested field. In all cases `(.)` and argument `.` are explicitly Unit.

## Parenthesized records

The already accepted identifier-equals form `(foo=5)` constructs a Record, not assignment to the local foo. Proposed extension for owner confirmation: permit a decoded string literal label on the left of a single equals token, `("foo"=5)`, using the same static identifier and reserved-name validation as Record.of(Pair.of(...)). Identifiers are literal field labels, not evaluated bindings. Reject dynamic/computed keys, invalid/reserved identifiers and duplicate decoded names before emission. Do not change quoted-colon Map semantics in braces. Preserve existing Record.of and brace records; no old leading colon/comma record or tuple marker.

A field list is recognized only in expression-primary position at its own delimiter depth, never in the surrounding function-call argument list. `f(foo=5)` is a named call under the current call-label contract; proposed grouped `f((foo=5))` passes one positional Record, and `f(("foo"=5))` similarly if the quoted extension is accepted. Neither `==` nor nested equals trigger outer record classification. Mixed positional and named record items reject. Evaluate values exactly once in source order; do not mutate existing bindings. The quoted-key extension and explicit resolution of the grouped-call boundary are proposals, not independently ratified requirements.

## Destructuring and ownership

`const (a,b) as t = foo();` binds both elements and the whole tuple when its initializer is known to have tuple shape, subject to the existing const/constexpr eligibility rules (runtime non-rebindable binding uses val under v1). The new user example establishes tuple interpretation; it does not silently waive unrelated const requirements. Extend equivalent delimiters to patterns only with definite tuple shape; explicit tuple pattern is `(|a,b|)`. Preserve existing binding kinds, exact arity, once-only RHS evaluation, single root anchor, checked projection loans and partial moves. Never fabricate a second owner or clone a tuple to satisfy an alias. Nested contextual inference uses only statically proven member expectations.

## Parser and formatter

Recognize the complete explicit tuple delimiters, including the adjacent logical-OR token in `(||)`, only in the proper primary/pattern position. Preserve ordinary logical OR, lambda bars, grouped lambdas, call delimiters, comparisons, pipelines, and `(> ...)` sequences. A grouped lambda such as `(|x| -> x)` is not a tuple; a tuple containing a lambda needs its own tuple delimiters. The existing empty-sequence validity rule is outside this change. No new sequence or comma operator is introduced. Preserve explicit `(.)` where it communicates intent; shortening `f((.))` to `f(.)` is valid only on proven Unit argument ASTs. Formatter changes must round-trip shape and static type, not reclassify text by punctuation alone.

## Evidence and migration

This is a breaking anonymous-literal edition change, not a claim that a parser or backend accepts it today. Migrate legacy anonymous tuples `()`, `(x,)`, `(x,y)` to `(||)`, `(|x|)`, `(|x,y|)` only with old typed AST evidence; never rewrite calls, grouping or patterns blindly. Maintain explicit compatibility edition boundaries where present. The shared [target vectors](../conformance/unit-tuple-record-v3.json) distinguish required examples, proposed record extensions and negative controls. Run independent parser, typing, formatter, ownership and compiled-guest positive/negative tests on every backend; zero-step CI and host-only tests cannot establish support.
