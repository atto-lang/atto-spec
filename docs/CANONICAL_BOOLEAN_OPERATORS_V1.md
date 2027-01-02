# Canonical Boolean operators — AttoLang V1

**Status:** reconciled target contract; backend implementation and guest parity require independent exact-head evidence. Supersedes the [2026-11-12 proposal](BOOLEAN_OPERATORS_HISTORICAL_2026-11-12.md) and follows the merged [operator spelling decision](../language/bitwise-and-stream-operators-v1.md).

**Amended 2026-12-26** to record the language owner's decision of 2026-12-19: the words `and`, `or`, `xor`, the punctuation `&&`, `||`, `^^` and the calls `And()`, `Or()`, `Xor()` are all valid Boolean spellings. This supersedes the 2026-11-20 rule that made `^^` integer-only and left the words unreserved.

| Form | Meaning | Evaluation |
| --- | --- | --- |
| `!a`, `not a` | Boolean negation | the operand once |
| `a && b`, `a and b` | Boolean conjunction | left first; skip right if false |
| `a || b`, `a or b` | Boolean disjunction | left first; skip right if true |
| `a ^^ b`, `a xor b`, `Xor(a,b)` | Boolean exclusive disjunction | eager, left first, exactly once each |

Operands must be bool; no implicit conversion or truthiness. From loosest to tightest: `||` and `or`; `&&` and `and`; `^^` and `xor`; then equality and comparison. Integer `|` and `&` keep their places either side of `^^`, as in the [operator grammar](../language/bitwise-and-stream-operators-v1.md). Each word has exactly the precedence and evaluation of its punctuation, and every infix form associates left to right; parentheses override precedence. `!` and `not` bind tighter than every infix operator, so `not a eq b` is `(not a) eq b`. So `a or b and c` is `a or (b and c)`, and `a && b ^^ c` is `a && (b ^^ c)`. `Xor` is a call, not a precedence level. Both operands must typecheck even when one is skipped at runtime.

`^^` is resolved statically from its operand types: `bool ^^ bool` is Boolean exclusive disjunction and `int ^^ int` is integer bitwise XOR. Mixed operands and every other type are compile-time errors; there is no coercion and no user overload. `and`, `or` and `xor` take only `bool` operands, so `12 xor 10` is an error. Compound `^^=` remains integer-only.

`and`, `or` and `xor` are case-sensitive operator words. Like `stop`, they may still name a callable, so the existing library calls `option.or(a, b)` and `result.or(a, b)` stay valid; they may not name a variable, so `val and = 1` is an error. A word is the operator only where an infix operator can appear. Uppercase AND/OR/XOR, comma and pipe spellings are not operators and require profile-specific migration; do not silently rewrite effects. Single caret is statement return, never binary power or XOR. Bare ampersand/pipe are not canonical Boolean operators.

## Named Boolean reductions (core library contract)

This section reconciles the requested scalar and array calls with the existing Java intrinsic tests. The owning library unit is `atto.core/bool` (`core/bool` shorthand), available in the core prelude even on freestanding targets. `std` inherits these bindings rather than defining a competing implementation. This is a library contract, not a claim of backend implementation. It does not introduce new infix operators or general user-defined variadic overloads.

| Resolved core call | Valid scalar arity | One array argument | Empty array |
| --- | --- | --- | --- |
| `And` | two or more bools | all elements true | true |
| `Or` | two or more bools | at least one true | false |
| `Xor` | two or more bools | odd count of true elements | false |

```atto
val bool scalar_xor = Xor(true, false);
val bool scalar_and = And(true, false);
val bool scalar_or = Or(true, false);
val bool array_xor = Xor([true, false]);
val bool array_and = And([true, false, true, true, true]);
val bool array_or = Or([true, false, true, false]);
```

The expected results are respectively true, false, true, true, false, true. XOR is parity, not “exactly one true”: three true inputs produce true, and two produce false. Singleton arrays return their element. A zero-argument call or a single scalar is invalid; `[]` receives contextual Boolean array typing. All scalar and array elements must statically be bool, including operands skipped at runtime. No integer truthiness, mixed scalar/array argument list, nested array, or implicit generic conversion is admitted by this contract.

For calls resolved to the core intrinsic identity, scalar And and Or evaluate left to right exactly once per reached argument, stopping at false or true respectively; scalar Xor evaluates every operand exactly once left to right unless a failure interrupts it. A single array expression is evaluated exactly once before reduction. In particular, array literal elements are evaluated normally in source order; an early decisive value does not skip a later effect or failure during construction. Reduction itself is read-only; borrowing a typed array must not consume, mutate, copy, or retain it. A temporary follows normal lifetime/drop rules.

Unqualified calls require no explicit import. Explicit imports of `atto.core/bool` must bind the same compiler-recognized identities and preserve scalar laziness; a normal eager forwarding function is not equivalent. Backends lacking explicit core-unit imports must diagnose that unsupported import profile rather than pretending it works. Where the qualified `BooleanOps` intrinsic namespace is admitted, it has identical semantics. Resolve ordinary declarations/imports first according to the language's name resolution rules; never recognize an intrinsic solely from its short spelling. A same-named user function retains its own argument evaluation and ownership rules. General List/Slice, explicit generic arguments, and callable reification are outside this initial array contract unless independently specified.

Backends without the relevant aggregate/lifetime lowering must diagnose unsupported source before publishing artifacts. Scalar and array support are independent; acceptance, host-reference results, and actual compiled guest execution are distinct. Verify typed local declarations, dynamic inputs, nested calls, all truth vectors through length six, array reuse, empty/singleton arrays, late invalid operands, skipped versus reached failures, left-to-right order, non-Boolean rejection and shadowing. Run optimized and unoptimized paths and actual AOT/guest targets where available. Keep old profile-specific behavior explicitly identified until the portable target is integrated.

## Verification

Run `node tests/boolean-operator-reference.mjs` for typed truth tables, short-circuit traces, eager Xor and negative coercion checks. This is a host reference model, not an Atto parser, compiler or runtime proof. For each backend require exact source head/tree, executed positive and negative guest tests, effect order and formatter evidence; record PASS/FAIL/UNSUPPORTED/NOT_EXECUTED without treating historical proposals as executed evidence.

### Independent execution profiles

The exact shared witnesses in `contracts/boolean-call-reductions-v1/` distinguish scalar reductions (`scalar-positive.atto`), bounded literal packs (`literal-packs-positive.atto`), observable scalar evaluation order (`scalar-order-positive.atto`), and full typed-array reuse (`positive.atto`). All four require guest result 42; the order witness additionally requires stdout lines 1, 3, 5, 6, 7, 8 in precisely that order. The first two require empty stdout. Run each unchanged at the exact backend head, with separate receipts. An unsupported full array profile cannot erase a verified scalar result, and a literal-pack pass cannot certify array borrowing or effectful construction. The existing negative cases remain required; no host emulation, silent fixture rewriting, or unsupported-as-PASS conversion. Explicit core imports, user shadowing and effectful array materialization remain separately required for full parity. These new witnesses are candidates, not executed guest evidence.
