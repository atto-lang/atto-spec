# Typed XOR reconciliation proposal v1

**Status: ADOPTED 2026-12-26, not implemented or verified.** The owner decision of 2026-12-19 accepts `bool ^^ bool`, so these rules are now part of the [canonical Boolean contract](../docs/CANONICAL_BOOLEAN_OPERATORS_V1.md), which governs. That decision also admits the words `and`, `or` and `xor`, which this proposal had left out. This file is kept as the rationale and minimum corpus.

## Proposed typing and lowering

- `bool ^^ bool -> bool`: exclusive disjunction; evaluate operands left-to-right exactly once, eagerly.
- `int ^^ int -> int`: preserve existing signed i64 bitwise XOR.
- Reject mixed bool/int, other operand types, coercion, runtime overload lookup and user-defined overloads for this initial profile. Resolve the operation statically before backend lowering. No boxing, allocation, GC or JIT dependency.
- Preserve existing integer `^^=`. Boolean `^^=` is outside this proposal until mutation semantics are agreed.
- `Xor(a,b)` remains the explicit Boolean intrinsic; preserve intrinsic identity and existing variadic behavior. And/Or laziness is unchanged.

## Precedence

The contract adopts this recommendation: retain a single syntactic precedence tier for `^^`, identical to the current bitwise tier (above `&&` and `||`, below `&` and equality). This avoids type-dependent parsing or changing existing integer expressions. Historical Boolean precedence placed XOR between AND and OR; that would change parse trees or require explicit syntax. Formatters should keep explicit parentheses in mixed Boolean chains. Keep `^` return, `|>` pipeline and `||` contextual lambda syntax unchanged.

## Minimum executable corpus

| Case | Expected |
|---|---|
| `false ^^ false` | false |
| `false ^^ true` | true |
| `true ^^ false` | true |
| `true ^^ true` | false |
| `12 ^^ 10` | 6 |
| `-1 ^^ 0` | -1 |
| `true ^^ 10`, `12 ^^ false`, `1.0 ^^ 2` | compile-time type rejection |
| `false && (true ^^ 10)` | compile-time type rejection despite skipped RHS |
| `(a && b) ^^ c`, `a ^^ (b && c)` | preserve explicit grouping |
| effectful bool operands | both execute exactly once, left before right |

Require exact-tree source-compiled guest execution across all backend profiles, actual diagnostic categories and no emitted artifact on invalid input, optimized/unoptimized equivalence, formatter round-trip, and independent approval. Retain existing tests until the canonical specification is revised in a coordinated follow-up. No passing implementation evidence is asserted here.
