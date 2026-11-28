# Contextual colon capture and Record key domains (candidate amendment)

Extends unit-tuple-record-v3 (#329) without changing unrelated pattern grammar, Map arrows or Pair nominal identity. `:v` is a named capture item, not a general unary expression. In Record expression item context it resolves lexical v once and stores the complete value under the static identifier v; in binding-pattern context existing checked projection/binding rules apply. These are separate AST roles. No implicit flatten, move, copy or conversion.

```atto
const v = .{x: 5};
const Record a = {v: v};
const Record b = {v: {x: 5}};
const Record c = {v: (:v)};
const Record d = {v: {:v}};
const r = {:v};
log.info(v, {:v}, {:r, :v});
```

a and b have equal field shape/value (not necessarily same object identity). c and d contain an extra record layer v.v.x. Bare {v: :v} rejects; use grouped complete Record, never treat :v as a standalone expression. Anonymous {:v} and {:r,:v} commit Record, not Map. (:v) is capture Record; (:) empty explicit Record; (:, :v) explicit collapsing Record with whole capture. (:,) rejects. The owner-approved normalized constructor amendment in unit-tuple-record-v3.md supersedes the earlier restriction on bare identifier items: in the explicit `(:, ...)` constructor only, an identifier immediately followed by a comma or closing parenthesis captures its lexical binding under its own name. Thus `(:,v)` and `(:, :v)` both store the whole value of v. This rule takes precedence over implicit Pair-item classification for that bare identifier; explicit association items retain their existing collapsing semantics. An ordinary Record value is never implicitly spread. Immediate f(:v) is not an ordinary expression argument in this candidate; f((:v)) and f({:v}) pass one Record. Preserve existing distinct named call and destructuring rules; audit legacy syntax before finalizing.

Typed const Record r = {} and .{} and {||} and (:) are equivalent empty shape; untyped {} remains Map. No speculative overload determines literal kind. Entry arrow selects Map, named capture selects Record; mixing them rejects. At every nesting level commit kind from its own delimiter and item roles.

Key domains: recommend exact arbitrary statically known decoded string labels for brace Record (reflective/unnormalized domain), identifier-compatible labels for parenthesized Record (collapsing/normalized domain). “Normalized” means restriction to identifier-compatible names, NOT trimming, case folding, Unicode NFC or coercion. This follows the final key-domain amendment of #329; do not introduce new nominal Record types without owner approval. Ordinary labels and captures preserve complete values in both forms; only explicit Pair items collapse in parentheses. Duplicate decoded labels reject before emission. Never silently convert Map into Record or spread an open Map into a closed Record; a future checked conversion needs proven finite keys, domain admission, collision detection, per-field typing and ownership. Existing Record-to-Map conversion rules remain separate.

Model scope: reduced token grammar counts derivations through 10 tokens (and explicit longer controls), checks capture expansion and abstract key domains. No complete lexer, Pair grammar, ownership, overload, formatter, runtime or production compiler proof. Removing the restriction on bare capture produces two derivations of (: id). Backend tests must distinguish syntax/pattern/type checks, actual guest execution, and model-only evidence.

## Construction invariant and finite reference check

For a statically admitted field list, the builder starts with an empty key set. Each append has an independently admitted, previously absent exact key; therefore by induction on list length the field count equals the number of items, all keys satisfy the selected domain, and every prior key retains its associated value. The only permitted projection is one explicit association layer in the normalized constructor; an ordinary named item or capture keeps its entire value. Static duplicate/domain rejection precedes evaluation. This proof argument is for the abstract builder, not a claim of compiler refinement, evaluation effects, Unicode lexer correctness or ownership. The executable model independently enumerates all length-0..3 lists over abstract key classes and scalar/record/Pair payloads in both modes; it checks cardinality, source order, exact identity and rejection, with six weakening witness classes. The model does not establish actual side effects, non-Copy moves, allocation or map-to-record conversion.

## Owner-confirmed commitment and ownership refinement (2026-11-28)

`(:v, v)` and `(:v, r)` are compile errors: unmarked parentheses committed by a colon capture may not contain bare positional identifiers or fall back to Tuple. The same applies to `{:v,r}` and `.{:v,r}`. `(:,v,r)` and `(:, :v,r)` are valid marked captures when both names resolve; `(:,v,:v)` is a duplicate. Test nested and call contexts too. The grammar checker explicitly tests these cases.

For every ordinary field initializer with static type T and a legal ownership operation, a capture desugars to that exact initializer. The wrapper has shape `{v:T}`; projecting `v` retains T, including recursive Record, Pair and nominal Map schemas. Induction on the depth of the type tree is immediate because the constructor adds a field edge without rewriting T. The bounded ownership model checks this abstract delegation under simulated authorization states and operation kinds; it does not define real borrow lifetimes or permission rules and does not prove the concrete checker. Reject unavailable/unapproved values before publishing a field. Capture cannot grant a copy, move, share or borrow capability that the corresponding explicit initializer lacks.
