# Explicit ADT payload patterns and bindings v1

Status: **OWNER-APPROVED SYNTAX TARGET (2026-12-14); compiler/guest NOT_EXECUTED**. This amendment supersedes implicit identifier capture in refutable match-arm payload patterns in the new grammar. It does not change constructor expressions, callable parameter declarations or pipeline subject binders.

## Syntax and distinct semantics

| Delimited | Keyword | Meaning |
| --- | --- | --- |
| `Some.(42)` | `Some of 42` | Literal comparison |
| `Some.(line)` | `Some of line` | Compare existing constant/runtime value |
| `Some.(-> line)` | `Some as line` | New immutable runtime binding |
| `Some.(-> mut line)` | `Some as mut line` | New reassignable runtime binding |
| `Some.(Ok(42))` | `Some of Ok(42)` | Compare payload with complete constructed value |
| `Some.(Ok.(42))` | `Some of Ok of 42` | Recursive structural tag and leaf checks |
| `Some.(Ok.(-> x))` | `Some of Ok as x` | Recursive structural extraction |
| `Some.(None)` | `Some of None` | Nested nullary variant |
| `Some.(_)` | `Some of _` | Discard |
| `Some.([-> x, -> y])` | `Some of [-> x, -> y]` | Two-element sequence payload |

```atto
let mut expected = 42;
set expected <- 100;
match first result over
  on Some.(expected) -> 1,
  on Some.(-> other) -> other,
  on None -> 0
end
```

Examples are target syntax, not backend execution. Existing overlap/priority rules remain authoritative.

## Grammar and context

```ebnf
adt_payload_pattern = variant_ref ".(" [ pattern { "," pattern } ] ")"
                    | variant_ref "of" pattern
                    | variant_ref "as" binding_target ;
binding_pattern     = "->" binding_target ;
binding_target      = [ "mut" ] identifier ;
value_ctor_operand  = variant_ref "(" [ value_operand { "," value_operand } ] ")" ;
```

- Trailing dot is canonical and marks structural matching, not a cast, invocation or conversion. A leading-dot named pattern is not admitted by this amendment. Preserve anonymous tuple `.()`, anonymous record `.{}`, member qualification, and generic syntax. Qualified examples: `Option.Some.(Result.Ok.(-> x))`. The dot belongs to the pattern operation; no whitespace-sensitive name lookup.
- Contextual `of` descends one unary variant layer, right-associatively; direct variant `as` binds one payload. `Some of Ok as x` normalizes to `Some.(Ok.(-> x))`. Both require exactly one payload slot and resolved accessible nominal variant identity. Delimited variants can have multiple slots, e.g. `Pair.(-> x, -> mut y)`.
- Undotted `Ok(42)` is a value constructor, never a structural pattern or a binding. Inside a payload pattern, `Some.(Ok(42))` compares the payload with the complete constructed value, requiring whole-value equality. `Some.(Ok.(42))` instead checks the inner tag then compares its field; it need not require whole-ADT equality. Do not normalize these two cases into the same IR. Prefer undotted nested constructor spelling for intended whole-value comparison. Mixing dot and keyword structural forms is allowed: `Some of Ok.(-> x)`, `Some.(Ok as x)`.
- Constructed value operands are restricted to resolved nominal ADT constructors with recursively admitted literal, named-value or safe constructed-value operands. Check construction and comparison for effects, ownership and representation before admission; no arbitrary function calls, hidden allocations, implicit moves/copies, or user constructors with effects. Evaluate only after reaching the enclosing comparison, at most once per occurrence. Reject unsupported construction rather than rewrite it into structural matching. Undotted binding forms (`Some(-> x)`, `Some.(Ok(-> x))`) are invalid in the new grammar. At a pattern root, an admitted undotted constructed value is a whole-subject equality constraint, not a tag projection.
- Completed-pattern whole-variant aliases such as `Run { ... } as r` retain the existing narrowed-view contract. Direct unary variant `Some as x` is payload binding. Never fall back to another interpretation after resolution errors.
- Compose with already admitted tuple, record and sequence patterns: `Some.(.(-> x, -> y))` and `Some.(.{id: expected, name: -> name})`. Preserve existing sequence-rest spelling/restrictions. No new rest alias is ratified here.
- Nullary `None` remains supported. Explicit discard of unary payload is `Some.(_)`; legacy `Some()` payload discard is limited to the legacy profile, not a new construction arity. Empty dotted patterns must satisfy actual zero payload arity. The prefix binding arrow occurs in pattern slots; arm delimiter follows the complete pattern and optional guard/annotation. No changes to casts, callable, return type or pipeline grammar.

## Name resolution and equality

A bare name in a refutable payload pattern resolves in the pre-pattern lexical environment to a valid existing named value, variant or Pattern constant. Unknown names reject with a positioned diagnostic suggesting `-> name` or `as name`. Never implicitly bind a name, including on failed type checking. Sibling declarations do not become operands of sibling patterns. Explicit binders introduce fresh arm-local lexical declarations subject to existing shadowing and duplicate rules; they never assign to an outer variable. Immutable runtime binding does not require constexpr; `mut` permits explicit reassignment but grants no additional ownership or writable referent authority.

Both compile-time constants and existing runtime values are admitted. For runtime values, read the current value of the resolved place only when its comparison is reached, after all preceding tag/shape checks. Read at most once per reached occurrence; do not snapshot before the scrutinee or hoist across effectful guards or mutable state. Retain any required read loan only for its checked duration. Reject unavailable, moved, uninitialized or unsafely shared places. This contract admits only the restricted constructed-value operand above, not general expression patterns, property calls or hidden allocations.

Comparison uses the existing checked value-equality relation, not object identity or implicit type conversion. Require statically compatible operands and a supported equality operation proven read-only, non-suspending, non-throwing/non-raising/non-panicking and free of externally visible side effects. No arbitrary user comparator invocation, implicit move/copy or implicit conversion. Unsupported equality or missing evidence rejects before artifact emission. Existing numeric/symbol equality and ownership rules remain authoritative. A runtime-initialized constant is not automatically a compile-time constant.

## Checking, lowering and proof obligations

Normalize equivalent spellings to typed Variant, Literal, NamedValue (compile-time or runtime), ConstructedValueEquality, Bind, Wildcard and aggregate child nodes, preserving the whole-value comparison versus structural projection distinction, nominal identity, binder identity, mutability, source spans and value type. Evaluate scrutinee once; validate tag and shape before projection; preserve source order, overlap rules and guard evaluation. Bindings are visible only in their own guard/body. Failed pattern/guard cannot consume a subject needed by later arms; defer moves or use checked temporary loans. Release loans and clean up exactly once on every exit; enforce actor isolation, suspension and lifetime rules.

Runtime equality constraints contribute no unconditional exhaustiveness coverage without a static proof. An explicit binder or wildcard covers its entire typed payload domain if unguarded. Constant comparisons contribute only the statically proven value subset. A runtime equality arm is conditional even if the binding is immutable; guard and reachability rules remain independent.

Proof targets: (1) normalized syntax equivalence implies equal matching result and capture plan; (2) lexical resolution never converts a comparison into a binder; (3) wrong-tag paths never project/read the payload or comparison operand; (4) each reached runtime operand is read once and equality has no visible effects; (5) failed arms preserve the subject and do not publish bindings; (6) coverage is sound under arbitrary admitted runtime operand values; (7) constructed-value equality never silently becomes structural matching and vice versa. These are obligations, not completed formal proofs.

## Migration and formatter

This is a breaking change from implicit refutable payload captures. Migrate only with semantic resolution: old `Ok(value)` binding becomes `Ok.(-> value)`; an old structural comparison becomes `Ok.(value)`; a nested whole-value constructor stays undotted only when whole-value equality is intended. Never silently reinterpret previously accepted code in a legacy compatibility profile. Edition/profile rollout and tooling are pending. Formatter preserves comparison vs declaration, nesting, mutability, comments and source order; preserve selected dotted/keyword spelling and every value-constructor versus structural boundary unless an explicitly requested equivalent rewrite is proven. Keep existing explicit binding forms in other declaration contexts.

## Evidence

[Target vectors](../conformance/explicit-adt-pattern-bindings-v1.json) are semantic cases, NOT_EXECUTED. Run exact-head compiler and actual guest positive/negative tests (including no artifact for negatives) across all maintained backends; separately verify format/parse/format and legacy migration. No backend support or formal proof is claimed by this document.
