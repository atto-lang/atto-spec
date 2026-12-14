# Callable invocation intrinsics v1

**Status: owner-directed TARGET; backend implementation and performance evidence NOT_EXECUTED.**

## Surface and resolution

For a statically resolved callable value `f` of signature `(A, B) => R`, the expressions `f(a, b)`, `f.call(a, b)` and `f.apply(tuple(a, b))` all invoke that callable and return the same declared result and effects. `f.call()` and `f.apply(tuple())` are the zero-arity equivalents when the empty tuple is supported. A one-element tuple is constructed with the established tuple constructor. These are compiler-provided operations on callable types, not methods stored in a function instance.

Resolve the base expression and its static type before recognizing these intrinsic names. Ordinary class/functor members called `call` or `apply` retain their normal member resolution; do not intercept them by name alone. A resolved method reference retains its receiver with the original lifetime and ownership constraints. Neither intrinsic accepts a special receiver parameter or rebinds self/this. Ordinary argument binding, receiver substitution and automatic partial application or currying remain prohibited. The distinct [callable metadata binding proposal](../proposals/callable-metadata-binding-v1.md) would permit `::bind(...)` / `::(...)` only on a statically resolved callable with a declared binding schema; no invocation formal is filled or removed. Until that profile is admitted, reject these forms. Ordinary user-declared methods named bind are not prohibited.

```atto
fnc add(int a, int b) -> int { return a + b; }

fnc main() -> int {
    val f = |int a, int b| -> add(a, b);
    val args = tuple(20, 22);
    return args |> f.apply;
}
```

Explicit partial application uses lexical closures, for example
`5 |> |int x| -> (|int y| -> add(x, y))`. Insufficient arguments to an ordinary multi-formal callable are an arity error, not a request for partial application. The existing separately admitted multi-parameter pipeline-lambda tuple-destructuring profile is unchanged; this amendment does not remove any established pipeline expansion behavior. Explicit `.apply` is the portable unambiguous invocation of a callable from a statically shaped Tuple or Record. Ordinary `.call(t)` and `.call(r)` pass one complete argument; they never implicitly expand a product.

## Product invocation boundary (owner direction 2026-11-27)

```atto
fnc combine(int x, int y): int { return x * 10 + y; }
val t = Tuple.of(4, 2);
val r = Record.of(y := 2, x := 4);
combine.call(4, 2); // 42
combine.apply(t); // 42, positional
combine.apply(r); // 42, named
```

No spread is required for either apply form. Named binding uses the same verified slot planner as ordinary named calls, without using labels to invent overloads. Record apply does not imply implicit Tuple-to-Record conversion, contextual conversion of an existing value, or a new default/variadic policy. This explicitly supersedes the tuple-only apply restriction in the prior draft and historical spread profile; see the positional Tuple / named Record correction in #321. A callable type that has erased names still supports positional Tuple apply; Record apply requires a retained statically verified name-bearing signature. The effect and ownership plan must be identical to the corresponding ordinary invocation; evaluation of a Record's field initializers may not be reordered to match formal slots.

## Static admission and checked lowering

- `.call` consumes the same call-item grammar and resolved signature as direct invocation, with identical arity, overload resolution, labels/defaults (only where already admitted), generic inference, ownership, receiver, effects and diagnostics.
- `.apply` takes exactly one statically typed fixed Tuple or closed Record matching the resolved fixed formal slots. Tuple elements bind by index, including complete Pair values with repeated or dynamic keys; no named fallback or implicit Pair payload extraction. Record fields bind by statically available unique parameter name, independent of field order; a Pair-valued field stays a Pair. Reject wrong arity/types, missing/extra fields, unavailable formal names, dynamic/open records, arrays, implicit omission and unproved rest expansion. No runtime key lookup or dynamic array-to-call conversion. A tuple containing one tuple-valued formal is distinct from a tuple expanded into multiple formals.
- Evaluate the base once and then the supplied arguments or tuple expression once, in established source evaluation order. For a pipeline evaluate its LHS once before its RHS. Apply evaluates the product expression and its initializers in source order, then associates checked projections with formal slots without introducing copies, moves, borrows, evaluation or cleanup inconsistent with the checked direct-call plan. An existing Tuple or Record's projections obey ordinary place/partial-move rules; do not consume the whole tuple unless the source ownership contract requires it. Reject when a safe projection/transfer proof is unavailable.
- Reuse the normal checked call plan, including effect and lifetime checks, exception/cancellation cleanup and any call-once restrictions. Resolve overloads and generic instances statically. In ambiguous or unsupported cases reject before guest emission.
- A callable-operation reference such as `f.apply` has a statically typed unary Tuple or Record parameter selected by its contextual callable signature; where the shape cannot be resolved uniquely, require an explicit lambda or annotation; `f.call` has the original argument shape. Receiver/callee expression is evaluated once at reference creation and captured only as permitted by normal closure rules. Escaping references may use the ordinary AOT closure representation; immediate invocations/pipeline stages must not introduce an adapter object. No receiver substitution, host-JavaScript Function.prototype semantics or reflection.

## Runtime footprint gate

Lower recognized intrinsics to the same typed invocation IR used by ordinary calls, with static Tuple-index or Record-field projections for apply. The callable representation, ABI, alignment, dispatch table, per-function metadata and runtime initialization must be unchanged solely by the presence of these operations. No new per-call method lookup, boxing, refcount activity, heap allocation or indirect dispatch relative to the equivalent explicit call/projection baseline. No extra GC roots or runtime argument type checks. Existing callable environments and existing tuple storage are not charged as intrinsic-specific allocations.

Immediate Tuple or Record literals should be scalar-replaced/directly marshalled without an additional tuple object wherever the equivalent direct call can do so. An existing product may require loads according to its layout. An escaping adapter is an ordinary closure, not a mandatory runtime method table. Do not promise byte-identical instruction sequences for distinct input storage, effect ordering, calling conventions or optimization settings. Require identical canonical call lowering for equivalent checked argument plans, and measure incremental allocations, dispatch and layout. On managed targets use the equivalent host/guest baseline; do not claim native pointer sizes for all targets.


## Parenthesis-free explicit invocation (owner direction 2026-12-14)

The following extension is an owner-directed TARGET, not an execution claim.

```atto
fnc add(a: int, b: int): int { return a + b; }

add.call 5, 4;
let result = add.call 5, 4;
add.call b: 4, a: 5;
let args = Tuple.of(5, 4);
add.apply args;
return add.call 5, 4;
```

Only explicit dotted callable intrinsics admit this new surface. Bare `add 5, 4` is invalid. The parenthesized forms remain admitted; `add.call` and `add.apply` without operands retain callable-reference semantics. Zero-formal call uses `add.call()` for the appropriate zero-arity callable; no zero-argument bare invocation. Bare apply consumes exactly one product expression, never a comma list or variadic expansion. `add.call 5, 4` has two call items; `add.call(tuple(5, 4))` has one item; `add.apply args` uses the statically checked product plan.

### Deterministic comma and expression boundaries

Initial portable grammar (conservative admission; further expression contexts need separate review):

- In a statement expression, initializer, explicit return/caret operand, or explicitly parenthesized standalone expression, recognize a *root* dotted `call` / `apply` followed on the same logical line by a nonempty operand. Require separating whitespace after the intrinsic name. A following `(` always selects the existing parenthesized syntax, regardless of whitespace. Ambiguous first tokens that could instead continue a member-reference expression (e.g. infix/postfix operators, indexing, member selection, or an explicit line terminator) do not introduce bare operands. Use `f.call(-5, 4)` or `f.apply((...))` when needed. A colon-labelled first argument starts with its label; the existing named argument and punning grammar applies where unambiguous.
- Parse bare call using the existing call-item parser with the current standalone expression boundary in place of its closing parenthesis. Commas at its own nesting level belong to the intrinsic, not the enclosing return sequence. Nested delimited expressions keep their commas. Reject missing/empty/trailing items, wrong arity, duplicate/unknown labels and positional-after-named items under the ordinary call rules. Bare apply accepts one ordinary expression; a top-level comma in its standalone region rejects. A bare call consumes its argument expressions through the current statement/group boundary (including ordinary infix operators); `f.call 5, 4 + 2` invokes with 5 and 6. To use the result as an operand, write `(f.call 5, 4) + 2`. For the initial profile, use parentheses around a whole bare invocation before a pipeline or other enclosing operator whose scope would otherwise be ambiguous.
- The terminating boundary is the enclosing statement terminator, admitted line end, closing block/keyword delimiter or closing standalone expression group; it is never inferred by arity or type checking. Respect existing logical-line continuation rules inside nested delimiters; the initial profile does not admit multiline bare argument lists at their own nesting level. In surrounding comma-list contexts (ordinary call arguments, tuple/record elements, comma-body/sequence steps, etc.), use a dedicated group around a bare invocation or use its parenthesized form: `g((f.call 5, 4), 10)` or `g(f.call(5, 4), 10)`. Do not reinterpret existing comma-body or return-sequence expressions without the new explicit operand marker; `return f.call(5, 4), 10;` remains a return sequence. `return f.call 5, 4;` returns the call result. No arity-dependent parsing, silent grouping or arbitrary whitespace application.
- The parser produces a candidate explicit invocation with the same call items as the delimited form; semantic resolution confirms that its base is a callable and that the operation is intrinsic. An ordinary class member named call/apply is not granted bare invocation by this amendment; existing ordinary member calls and references keep their meaning. Reject unsupported profiles or ambiguous syntax before guest emission. For formatter round trips preserve the selected bare/delimited form or insert explicit parentheses with a checked equivalent parse; never strip disambiguating grouping.

### Zero incremental runtime footprint (mandatory)

These are compile-time syntax/lowering operations, not callable instance members. Neither declaring a function nor using immediate call/apply may add a field, method slot, per-function method body, per-instance copied method, vtable entry, function object, wrapper, registration, descriptor, GC root, initialization step or reference-count operation solely for the intrinsics. This includes unused functions, named functions, bound methods and closure instances. Use existing code/receiver/environment representations and the canonical ordinary invocation IR. No additional runtime lookup, reflection, boxing, argument array, indirect dispatch, runtime type checking or allocation beyond the equivalent ordinary call with identical checked argument/projection plan. Existing dynamic dispatch and closure captures required by the underlying callable are not forbidden; explicit escaping operation references may require their ordinary closure representation under the existing reference rules, not eagerly installed adapters. Apply's existing aggregate storage and loads are not intrinsic overhead; immediate products must not require an extra object when equivalent direct marshaling is possible.

Require identical canonical checked call IR for equivalent plans, preservation of layout/ABI and identical dispatch path at unoptimized and optimized settings. Prove by inspection and measure allocations/dispatch/representation (including functions never using the syntax); wall-clock benchmarks are supplementary, not a proof. Backend evidence must distinguish parenthesized and bare spellings and must report unsupported/unexecuted separately.

### Additional acceptance vectors (target, NOT_EXECUTED)

| ID | Source fragment | Required result |
| --- | --- | --- |
| bare-call | `add.call 5, 4;` | 9; same checked IR as add(5, 4) |
| bare-return | `return add.call 5, 4;` | returns 9, not last argument |
| bare-initializer | `let n = add.call 5, 4;` | n = 9 |
| bare-named | `add.call b: 4, a: 5;` | binds b then a; source-order evaluation |
| bare-infix-argument | `add.call 5, 4 + 2;` | 11 |
| grouped-result | `(add.call 5, 4) + 2` | 11 |
| grouped-nested | `g((add.call 5, 4), 10)` | two outer arguments, 9 and 10 |
| bare-apply | `add.apply args;` | same product plan as add.apply(args) |
| bare-record-apply | `add.apply record_args;` | verified closed Record named projection |
| reference-preserved | `let f = add.call;` | callable reference, no invocation |
| direct-bare-denied | `add 5, 4;` | syntax error |
| missing-comma | `add.call 5 4;` | syntax error |
| trailing-comma | `add.call 5,;` | syntax error |
| bare-apply-list | `add.apply args, other;` | syntax error |
| noncallable-member | `object.call 5, 4;` | reject if ordinary member, not intrinsic |
| sequence-preserved | `return add.call(5, 4), 10;` | evaluate call then return 10 under return-sequence profile |
| ungrouped-nested | `g(add.call 5, 4, 10)` | reject in initial bare grammar; do not guess by arity |
| layout-unused | callable type/instance with no intrinsic use | no layout or metadata change |
| layout-used | immediate bare and parenthesized intrinsic use | no new per-instance fields/slots/objects |
| effect-order | callee and arguments with side effects | once-only source order, cleanup/effects equal baseline |
| apply-shape | arrays, open records, wrong arity or erased Record labels | reject under existing apply contract |

## Required conformance

Execute independently on all applicable atto-source.* targets (Java/Graal, LLVM, Forge, Rust, Cranelift, .NET, Wasm, JS, Atto self-hosted, realtime and HDL where supported). Unsupported callable profiles must explicitly reject, not silently substitute another backend. Native target coverage includes i686/32-bit where supported, AMD64 and ARM64; Wasm32 and relevant managed targets use their own ABI.

- Direct/call/apply equivalence for 0/1/2/heterogeneous parameters, tuple-valued formal, void and value results, existing product versus immediate literal. Record order reversal, zero-field Record, unknown or erased formal names, named Tuple with repeated keys, whole Pair versus payload, aggregate-valued ordinary `.call` versus `.apply`, and a nested aggregate occupying exactly one slot.
- Lambda, first-class callable, escaping closure, method reference, generic specialization; ordinary functor member collision; callable operation references immediate and escaping; explicit partial application; pipeline single evaluation and existing tuple-lambda compatibility.
- Wrong arity/type, array or open Record instead of fixed product, extra special receiver argument, intrinsic bind on a callable without a declared metadata schema (and any unsupported binding profile), ambiguous overload, implicit currying, move-after-use, double consuming call, invalid borrow escape or suspension, effect mismatch. Include ordinary named/rest behavior only where direct invocation already supports it.
- Side-effect order and exactly-once evaluation, exceptional evaluation/cleanup, argument transfers and return/effect parity.
- Compare canonical call IR and artifact dispatch paths at unoptimized and optimized settings. Record callable representation size/alignment, allocation counts and call/dispatch counts against an equivalent direct baseline, including an existing tuple baseline and immediately invoked method references. Benchmark separately; no timing-only proof of zero overhead.

Evidence must pin compiler commit/tree, fixture identity, target, optimization flags, toolchain, generated IR/artifact, compile/run commands and actual guest results. Host models and zero-step CI are not execution evidence. No backend PASS or performance guarantee is claimed by this document.
