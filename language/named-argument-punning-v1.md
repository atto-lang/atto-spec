# Named argument punning v1 — language-owner direction

Status: TARGET / backend and formatter execution not established by this document.

## Surface

At an immediate argument-list item boundary, `:identifier` is shorthand for `identifier: identifier`. It is a named argument, not a positional value, Record, Pair, omission marker or general unary expression. The identifier is a lexical value read in the caller's scope, not a lookup of the callee's fields or formal environment. Apply the same existing eligibility and checked ownership/effect rules as the explicit expression.

```atto
await demo.emit(demo.EnrichedEvent(
  :event,
  :user,
  recent_logs: snapshot
), cfg);
```

Equivalent explicit initializer: `demo.EnrichedEvent(event: event, user: user, recent_logs: snapshot)`.
The existing admitted generated-struct spelling `demo.EnrichedEvent(:event, :user, recent_logs = snapshot)` is also a target. Prefer colon explicit labels; retain equals input only in profiles/surfaces already authorizing it (including mixed separators there). Do not reinterpret an assignment or Pair, relax custom-constructor admission, or change generic metadata `<T=Type>`, declaration defaults, or other equals syntax.

Scope: generated nominal fieldwise construction and statically name-bearing callable argument lists (free, qualified, method, constructor) where ordinary explicit labels are already admitted. Other forms reject rather than infer a runtime name. A pun never bypasses constructor accessibility or ownership checking. An ordinary positional argument before a pun is governed by the existing positional-prefix rule.

## Parsing and checked lowering

```ebnf
named_value_argument = IDENT ":" expression | ":" IDENT ;
```

Existing profile-specific equals alternatives are unchanged. Recognize the leading colon only at the immediate argument item depth, followed by one eligible identifier and an item terminator (comma or closing delimiter). Reject `:x + 1`, `:obj.field`, `:42`, `:`, and unbound or non-value names. Explicit `x: expression` remains available for arbitrary expressions. Do not reinterpret `f((:x))` or `f({:x})`: these are explicit Record expressions under their existing profile. This supersedes the earlier rejection of immediate `f(:x)` in the Record capture candidate only. No change to standalone expression, pattern, map, Pair, or kind-marker grammar.

Lower to the identical named-actual AST/checked slot plan as `x: x`, retaining a diagnostic source span and optionally spelling trivia. Resolve the caller binding and target slot through ordinary checking. Duplicate labels (including mixed spelling), unknown labels, unknown lexical values, positional collisions, missing required slots, type mismatch and moved/inaccessible values reject with no artifact. No new implicit move, copy, borrow, default, reflection, boxing, or allocation. Evaluate callee/receiver then each actual once in source order; bind checked temporaries in formal order. Explicit and shorthand forms have the same typed IR, effects, ownership and ABI modulo source positions. No hidden suspension.

## Formatting

Prefer `:x` for an already admitted named argument with an exact bare lexical identifier x; prefer `x: expr` otherwise. Preserve source item order, comments, and semantics. Only normalize equals on positively classified admitted named-call/fieldwise surfaces; do not guess from punctuation. On ambiguous/unverified source preserve the input, and never touch generic labels, assignment, Pair or formal defaults. Formatting twice must be idempotent; parse and checked IR round trip must preserve meaning.

## Verification

Require exact-head compiled positive and negative guests for each compiler/backend and formatter round-trip checks. Include mixed labels, reordered slots, qualified construction, nested calls, caller lexical shadowing, optional slots, ownership failure and side-effect order. Existing grouped Record grammar is an explicit negative-control boundary. A parser-only or bounded reference result is not guest execution or general backend parity. Unsupported profiles fail closed and report their status.
