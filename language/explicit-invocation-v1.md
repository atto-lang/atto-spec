# Explicit invocation and static callable transformations v1

Draft language target. This document does not certify any backend. Relates to #903 and #912.
Read with [qualified lookup](implicit-receiver-qualified-calls-v1.md),
[ownership vocabulary](ownership-vocabulary-v1.md) and [generic callables](generic-callables-v1.md).

## Invocation

```atto
server.start.do;
server.start do!;
client.connect do! config;
return sub.! 19, 5;
```

Keep ordinary parentheses. At an expression root, a callable designator followed by
`.!` or `.do` (both attached directly to the designator), or by whitespace and
contiguous `do!`, starts an explicit call. Preserve the chosen spelling in formatting.
A marker alone at a terminator supplies zero arguments. Require whitespace before
the first supplied argument. Separate positional or permitted named arguments by commas.
Never decide comma ownership by looking up arity. In v1 keep ungrouped arguments
on the marker line. Use parentheses for multiline calls.

* Read arithmetic and member access inside arguments. A top-level pipeline consumes
  the complete call. Thus `sub do! 20, 2 + 3 |> twice` means `twice(sub(20, 2 + 3))`.
* Use `(sub.do 19, 5).format()` to chain off the result. Group nested bare calls,
  including those inside another argument list. Reject `sub.do sub.do 20, 1, 5`.
  Write `sub.do (sub.do 20, 1), 5`. A separated group is an argument expression.
* Virtual `.do` invokes on access and has no extractable member value. Reject
  `f.do()`, `f.do.!` and `f do!()` for this virtual operation. Preserve an actual
  nominal method named `do` on an unrelated receiver, including `new C().do()`.
  Keep existing .call and .apply compatibility rules independent.
* Keep contiguous ownership and other keyword bangs intact. No new `f! x` form.
  Preserve existing qualified, implicit receiver, actor, permission, visibility,
  generic and effect checks. Resolve the same operation as the parenthesized call.
  Evaluate the receiver once and arguments once in source order.
* Missing required arguments are errors. Never infer partial application, tuple
  spreading or currying from a comma, pipeline or arity mismatch.

## Partial application

```atto
const minus_five = sub.partial do! ::, 5;
const from_nineteen = sub.partial(19, ::);
const pick = digits.partial.! ::, 2, ::, 4;
return pick.do 1, 3;
```

Only an immediate positional argument of the compiler-defined partial operation
can be a hole. The contiguous token `::` must be the entire slot after removing
trivia. Keep its span in a dedicated syntax node. Give it no value, type or
runtime encoding. Confirm the virtual operation in resolution before lowering.
Reject holes in ordinary or user-defined partial methods. Never rewrite source text.

| Input slot | Interpretation |
| --- | --- |
| `::` | One unbound parameter |
| `pkg::value`, `imports::helper()` | Ordinary qualified expression, subject to normal lookup and typing |
| `:name` | Named argument pun, excluded from positional partial v1 |
| `: :`, `::x`, `:::`, `(::)`, `:: + 1` | Malformed slot, reject |
| `other(::)` | Illegal nested hole in an ordinary call |
| `"::"` | String literal, where type-correct |

Do not change `::` in declarations, qualified paths, strings or comments.
A nested independently valid partial owns only its own immediate slots.
Never join spaced colons or split qualified paths in the formatter.

V1 proposes a unique fully resolved fixed signature, explicit slots for every
formal, at least one bound argument and at least one hole. Reject ambiguous
overloads, implicit defaults, variadics, named slots and unresolved type arguments.
Suggest an ordinary call for no holes and the original function for all holes.
Do not silently substitute either. Preserve parameter types and order by taking
the unbound subsequence left to right. For slots [hole, B, hole, D], invocation
with [A, C] calls the target with [A, B, C, D]. Arity counts parameters, never
the fields of one tuple parameter.

## Currying, capture and AOT

```atto
const curried = sub.curry.do;
const stage = curried do! 19;
return stage.! 5;
```

Curry takes zero operands. For a resolved signature (A,B,C) -> R generate
A -> (B -> (C -> R)). Each stage accepts exactly one argument. Invoke the
target only at the last stage. Do not flatten an already callable return type.
Initially require at least two fixed parameters. No placeholders in curry.

Evaluate the callable and bound arguments at construction, once in source order.
Evaluate each curry operand at its own stage. Preserve exceptions, cancellation,
suspension, destruction on partial initialization failure and drop of unused
environments. A consuming capture constrains reuse, exclusive borrows require
exclusive invocation and captured loans cannot escape. Preserve actor isolation
and sealed state. Direct method invocation does not implicitly create an escaping
method reference. Require a legal bound receiver for callable transformations.

Generate code and typed environment layouts before execution. Runtime values
may populate environments. No JIT, runtime source generation or reflection is
required. Fuse stages only when evaluation, lifetime, effects and ownership are
preserved. Unsupported cases must diagnose. A guest implementation must compare
ordinary and explicit calls, verify negative cases and run its emitted artifacts.
Test noncommutative targets, all proper masks through arity six, repeated calls,
dynamic captures, stage order, destructor order, overload ambiguity, failed
construction, escaping loans and single-use violations before claiming full parity.
