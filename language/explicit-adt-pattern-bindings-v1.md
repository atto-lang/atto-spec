# Explicit ADT payload patterns and bindings v1

Status: **OWNER-APPROVED SYNTAX TARGET (2026-12-14); compiler/guest NOT_EXECUTED**. This amendment supersedes implicit identifier capture in refutable match-arm payload patterns in the new grammar. It does not change constructor expressions, callable parameter declarations or pipeline subject binders.

## Equivalent syntax

| Delimited | Keyword | Meaning |
| --- | --- | --- |
| `Some(42)` | `Some of 42` | Literal comparison |
| `Some(line)` | `Some of line` | Compare to existing value, constant or runtime |
| `Some(-> line)` | `Some as line` | Declare immutable runtime binding |
| `Some(-> mut line)` | `Some as mut line` | Declare reassignable runtime binding |
| `Some(Some(42))` | `Some of Some of 42` | Nested tag/value checks |
| `Some(Some(-> x))` | `Some of Some as x` | Bind inner payload |
| `Some(None)` | `Some of None` | Nested nullary variant |
| `Some(_)` | `Some of _` | Discard |
| `Some([-> x, -> y])` | `Some of [-> x, -> y]` | Two-element sequence payload |

```atto
let mut expected = 42;
set expected <- 100;
match first result over
  on Some(expected) -> 1,
  on Some(-> other) -> other,
  on None -> 0
end
```

Examples show target syntax, not backend execution. Existing overlap/priority rules remain authoritative.

## Grammar and context

```ebnf
adt_payload_pattern = variant_ref "(" [ pattern { "," pattern } ] ")"
                    | variant_ref "of" pattern
                    | variant_ref "as" binding_target ;
binding_pattern     = "->" binding_target ;
binding_target      = [ "mut" ] identifier ;
```

- Contextual `of` descends exactly one unary variant layer, right-associatively; direct variant `as` introduces a unary payload binding. `Some of Some as x` normalizes to `Some(Some(-> x))`. Both require exactly one payload slot, resolved nominal variant identity and accessible fields; no implicit flattening or tuple packing.
- Delimited variants may have multiple positional fields, e.g. `Pair(-> x, -> mut y)`. Mixed forms `Some of Some(42)` and `Some(Some of 42)` are equivalent.
- In expression context `Some(line)` constructs; in pattern context it never invokes constructors or arbitrary functions. The prefix arrow is recognized at the start of a pattern slot; the arm delimiter arrow follows the complete pattern and optional guard/result annotation. No changes to cast, callable, return type, pipeline or expression grammar.
- Completed-pattern whole-variant aliases such as `Run { ... } as r` retain the existing narrowed-view contract. Direct unary variant `Some as x` is payload binding. Do not fall back to another interpretation after resolution errors.
- Recursive patterns compose with already admitted tuple, record and sequence patterns, e.g. `Some(.(-> x, -> y))` and `Some(.{id: expected, name: -> name})`. Preserve existing sequence-rest spelling/restrictions. No new rest alias is ratified here.
- Preserve existing payload discard `Some()` in its admitted profile, and nullary `None`; do not change constructor arity.

## Name resolution and equality

A bare name in a refutable payload pattern resolves in the pre-pattern lexical environment to a valid existing named value, variant or Pattern constant. Unknown names reject with a positioned diagnostic suggesting `-> name` or `as name`. Never implicitly bind a name, including on failed type checking. Sibling declarations do not become operands of sibling patterns. Explicit binders introduce fresh arm-local lexical declarations subject to existing shadowing and duplicate rules; they never assign to an outer variable. Immutable runtime binding does not require constexpr; `mut` permits explicit reassignment but grants no additional ownership or writable referent authority.

Both compile-time constants and existing runtime values are admitted. For runtime values, read the current value of the resolved place only when its comparison is reached, after all preceding tag/shape checks. Read at most once per reached occurrence; do not snapshot before the scrutinee or hoist across effectful guards or mutable state. Retain any required read loan only for its checked duration. Reject unavailable, moved, uninitialized or unsafely shared places. This contract does not introduce general expression patterns, property calls or hidden allocations.

Comparison uses the existing checked value-equality relation, not object identity or implicit type conversion. Require statically compatible operands and a supported equality operation proven read-only, non-suspending, non-throwing/non-raising/non-panicking and free of externally visible side effects. No arbitrary user comparator invocation, implicit move/copy or implicit conversion. Unsupported equality or missing evidence rejects before artifact emission. Existing numeric/symbol equality and ownership rules remain authoritative. A runtime-initialized constant is not automatically a compile-time constant.

## Checking, lowering and proof obligations

Normalize equivalent spellings to typed Variant, Literal, NamedValue (compile-time or runtime), Bind, Wildcard and aggregate child nodes, preserving nominal identity, binder identity, mutability, source spans and value type. Evaluate scrutinee once; validate tag and shape before projection; preserve source order, overlap rules and guard evaluation. Bindings are visible only in their own guard/body. Failed pattern/guard cannot consume a subject needed by later arms; defer moves or use checked temporary loans. Release loans and clean up exactly once on every exit; enforce actor isolation, suspension and lifetime rules.

Runtime equality constraints contribute no unconditional exhaustiveness coverage without a static proof. An explicit binder or wildcard covers its entire typed payload domain if unguarded. Constant comparisons contribute only the statically proven value subset. A runtime equality arm is conditional even if the binding is immutable; guard and reachability rules remain independent.

Proof targets: (1) normalized syntax equivalence implies equal matching result and capture plan; (2) lexical resolution never converts a comparison into a binder; (3) wrong-tag paths never project/read the payload or comparison operand; (4) each reached runtime operand is read once and equality has no visible effects; (5) failed arms preserve the subject and do not publish bindings; (6) coverage is sound under arbitrary admitted runtime operand values. These are obligations, not completed formal proofs.

## Migration and formatter

This is a breaking change from implicit refutable payload captures. Migrate only with semantic resolution: old `Ok(value)` binding becomes `Ok(-> value)`; named value stays unchanged. Never silently reinterpret previously accepted code in a legacy compatibility profile. Edition/profile rollout and tooling are pending. Formatter preserves comparison vs declaration, nesting, mutability, comments and source order; preserve selected delimited/keyword spelling unless an explicitly requested equivalent rewrite is proven. Keep existing explicit binding forms in other declaration contexts.

## Evidence

[Target vectors](../conformance/explicit-adt-pattern-bindings-v1.json) are semantic cases, NOT_EXECUTED. Run exact-head compiler and actual guest positive/negative tests (including no artifact for negatives) across all maintained backends; separately verify format/parse/format and legacy migration. No backend support or formal proof is claimed by this document.
