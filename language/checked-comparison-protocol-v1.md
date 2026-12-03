# Checked comparison protocols v1

**Status: owner-directed feature target; API names, signatures and edge semantics below are proposed; backend execution NOT_EXECUTED.** This is a narrow language amendment, not permission for general operator overloading. It builds on [interface/trait receiver conformance](implements-receiver-conformance-v1.md) and [primitive and core types](../spec/17-primitives-and-core-types.md).

## Standard contracts

Reserve compiler-recognized nominal standard-library identities in `std.cmp`:

- `Ordering`: enum with exactly `Less`, `Equal`, `Greater`.
- `PartialOrd<T>`: read-only instance `partial_cmp(T other) -> Option<Ordering>`. `None` means unordered.
- `Ord<T>`: total ordering, read-only instance `cmp(T other) -> Ordering`; logically refines `PartialOrd<T>` by the canonical adapter `Some(cmp(other))`. The compiler must not accept conflicting independent witnesses. Concrete surface syntax for generic refinement/default adapters must follow the canonical trait grammar; do not invent a new inheritance keyword.
- `Comparator<T>`: separate, explicitly passed strategy contract for alternate total orderings; compares two borrowed T operands and returns Ordering. A comparator instance is not an implicit operator witness. Sorting APIs may accept it explicitly.

Initially require the same statically resolved nominal operand type; heterogeneous comparisons and structural/derived witnesses require separate decisions. Built-in primitive comparisons preserve existing semantics, with explicit float partial ordering and no new implicit numeric conversions. Use ordinary `implements` declarations and checked instance methods; no new operator declaration syntax. Illustrative target (generic signatures and enum qualification subject to existing grammar):

```atto
define struct Price implements Ord<Price> as
    pub cents: int;
end

pub mtd (Price self) cmp(Price other): Ordering {
    if self.cents < other.cents { return Ordering.Less; }
    if self.cents > other.cents { return Ordering.Greater; }
    return Ordering.Equal;
}
```

For values a and b of Price, `a < b`, `a > b`, `a <= b`, `a >= b` yield bool. Implementations must use comparisons rather than subtracting potentially overflowing integers. The sketch is not an executed fixture.

## Relational lowering

Evaluate left once, then right once, then invoke exactly one statically resolved comparison witness with shared/read-only borrows; preserve ownership and ordinary evaluation errors. For total ordering, the result is treated as Some(cmp result). Partial ordering uses the following complete truth table:

| Result | < | <= | > | >= |
| --- | --- | --- | --- | --- |
| Some(Less) | true | true | false | false |
| Some(Equal) | false | true | false | true |
| Some(Greater) | false | false | true | true |
| None | false | false | false | false |

Never rewrite `a <= b` as `!(a > b)`, or `a >= b` as `!(a < b)` because unordered operands make those rewrites incorrect. Do not reverse operand evaluation or call a second witness for >= or <=. Non-orderable operands fail with a located diagnostic before artifact emission. No automatic host Comparable/Ord, reflection, JIT, address comparison, arbitrary operator methods, or implicit boxing. AOT specialization or an independently admitted typed dispatch path is required; unsupported dispatch fails closed.

## Equality, laws, effects and ownership

This amendment does not change `eq`/`neq` or existing identity/equality edition rules. Ordering equality means value equivalence, not reference identity. Require the applicable value-equality witness to agree with comparison Equal; where equality cannot yet be resolved consistently, fail closed for custom Ord/PartialOrd admission rather than silently select identity equality. Require reversal symmetry, strict transitivity, reflexivity for total orders, transitivity of the ordered non-strict relation, and totality for Ord. PartialOrd may return None, including for a NaN compared with itself. For ordered float values follow IEEE comparison semantics including signed zero equivalence and infinities; raw NaN-capable float does not supply Ord. A separate explicit total-float wrapper may define a compatible equality and total-order policy in a later contract.

Both operands are read-only nonescaping borrows. Witnesses cannot consume/move operands, mutate compared state, suspend, access actor state remotely, throw/raise/panic intentionally, perform IO, or introduce nondeterminism. This is an effect/admission obligation; arbitrary user functions are not automatically proven to terminate or satisfy ordering laws. Checked strict zero-GC profiles must additionally establish no allocation; do not infer noalloc merely from the signature. For ordered containers, keys must not change ordering while resident; enforce via owned/frozen keys or separately checked immutable key contracts. No cross-actor capability access is authorized.

Suggested diagnostic families: E_COMPARE_MISSING, E_COMPARE_SIGNATURE, E_COMPARE_AMBIGUOUS, E_COMPARE_EFFECT, E_COMPARE_TYPE, E_COMPARE_UNSUPPORTED. Existing diagnostic naming conventions may map these without weakening rejection.

## Acceptance and parity

Positive guest fixtures: primitive signed/unsigned boundary values (no subtraction), total-order custom immutable struct and class, explicit partial-order Some(Less/Equal/Greater)/None, all four operators in each case, NaN both operand positions and self, signed zero, infinities, same-type generic constrained calls, explicit comparator ascending/descending strategies, equality/ordering agreement, left-to-right exactly-once operands, unchanged usable ownership after comparison. Include rejected cases for no witness, wrong return type, wrong receiver, mutable or consuming parameter, inaccessible or conflicting witnesses, unsupported dynamic dispatch, mixed type without explicit conversion, effectful or suspending methods, comparison of actor references/pointers without a separately approved contract, and invalid total float witness. Negative guests must emit no executable artifact. Verify parser, typed MIR, AOT direct lowering, formatter, and guest results independently.

Formal obligations: truth-table mapping including unordered; total-order adapter refinement; reversal and transitivity under explicit witness laws; no duplicate evaluation/moves; no overflow in primitive lowering; rejection of conflicting witnesses. Include satisfiable negative controls for invalid negation lowering and inconsistent custom witnesses. Model proofs are not proofs of compiler implementation or arbitrary user comparator behavior.

Required backend execution: Java, Rust/browser, LLVM, Forge, Wasm, .NET, Cranelift and JS (other profiles explicitly supported/unsupported). Canonical conformance fixtures in atto-platform-conformance, shared portable implementation in atto-common-source when grammar is settled. Pin exact source/tree, compiler, target, toolchain and executed positive and negative guest receipts; zero-step jobs are NOT_EXECUTED. No private source export without independently authenticated source/destination authorization and export guard.

## Evidence

Specification proposal only. No compiler, portable library, or guest tests executed in this change. No claim of implemented comparison witnesses or backend parity.
