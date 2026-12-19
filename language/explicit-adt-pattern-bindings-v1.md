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
binding_target      = [ "mut" | "const" | "@" ] identifier ;
value_ctor_operand  = variant_ref "(" [ value_operand { "," value_operand } ] ")" ;
```

- Trailing dot is canonical and marks structural matching, not a cast, invocation or conversion. A leading-dot named pattern is not admitted by this amendment. Preserve anonymous tuple `.()`, anonymous record `.{}`, member qualification, and generic syntax. Qualified examples: `Option.Some.(Result.Ok.(-> x))`. The dot belongs to the pattern operation; no whitespace-sensitive name lookup.
- Contextual `of` descends one unary variant layer, right-associatively; direct variant `as` binds one payload. `Some of Ok as x` normalizes to `Some.(Ok.(-> x))`. Both require exactly one payload slot and resolved accessible nominal variant identity. Delimited variants can have multiple slots, e.g. `Pair.(-> x, -> mut y)`.
- Undotted `Ok(42)` is a value constructor, never a structural pattern or a binding. Inside a payload pattern, `Some.(Ok(42))` compares the payload with the complete constructed value, requiring whole-value equality. `Some.(Ok.(42))` instead checks the inner tag then compares its field; it need not require whole-ADT equality. Do not normalize these two cases into the same IR. Prefer undotted nested constructor spelling for intended whole-value comparison. Mixing dot and keyword structural forms is allowed: `Some of Ok.(-> x)`, `Some.(Ok as x)`.
- Constructed value operands are restricted to resolved nominal ADT constructors with recursively admitted literal, named-value or safe constructed-value operands. Check construction and comparison for effects, ownership and representation before admission; no arbitrary function calls, hidden allocations, implicit moves/copies, or user constructors with effects. Evaluate only after reaching the enclosing comparison, at most once per occurrence. Reject unsupported construction rather than rewrite it into structural matching. Undotted binding forms (`Some(-> x)`, `Some.(Ok(-> x))`) are invalid in the new grammar. At a pattern root, an admitted undotted constructed value is a whole-subject equality constraint, not a tag projection.
- Completed-pattern whole-variant aliases such as `Run { ... } as r` retain the existing narrowed-view contract. Direct unary variant `Some as x` is payload binding. Never fall back to another interpretation after resolution errors.
- Compose with already admitted tuple, record and sequence patterns: `Some.(.(-> x, -> y))` and `Some.(.{id: expected, name: -> name})`. Preserve existing sequence-rest spelling/restrictions. No new rest alias is ratified here.
- Nullary `None` remains supported. Explicit discard of unary payload is `Some.(_)`; legacy `Some()` payload discard is limited to the legacy profile, not a new construction arity. Empty dotted patterns must satisfy actual zero payload arity. The prefix binding arrow occurs in pattern slots; arm delimiter follows the complete pattern and optional guard/annotation. No changes to casts, callable, return type or pipeline grammar.

## Constrained bindings and arrow disambiguation

Owner-approved extension: a completed subpattern followed by `-> name` or `-> mut name` checks that subpattern and then captures the actual matched subject at that position. Prefix `-> name` is the shorthand for `_ -> name`. A constrained binding is not an assignment, lambda, or additional equality check.

| Pattern | Meaning |
| --- | --- |
| `Some.(Ok.(42 -> v))` | Check both tags and integer 42, then bind the actual integer |
| `Some.(Ok.(42 -> mut v))` | Same, with reassignable binding |
| `Some.(Ok.(expected -> v))` | Compare against an existing runtime/constant value, then bind the actual payload |
| `Some.(Ok.(42) -> v)` | Check the inner structure, then bind the actual complete inner Result |
| `Some.(Ok(42) -> v)` | Compare the inner whole value, then bind the actual inner Result |
| `Some of Ok of (42 -> v)` | Keyword equivalent of the first pattern |
| `Some of Ok of 42 as v` | Same innermost constrained binding |
| `Some.([42 -> x, -> y])` | Constrained and unconditional bindings in separate array slots |

```ebnf
binding_pattern    = "->" binding_target ;
constrained_slot   = primary_pattern [ "->" binding_target ] ;
grouped_pattern    = "(" constrained_slot ")" ;
binding_target      = [ "mut" | "const" | "@" ] identifier ;
```

Here primary_pattern includes the ordinary structural, equality, wildcard and grouped patterns, but not a prefix binder; the grammar is schematic and must be integrated into the existing pattern grammar. Do not accept repeated ungrouped capture suffixes. The suffix captures the current node's matched value; it does not capture the comparison operand. Preserve source position, lexical scope, mutability and nominal type. `Some of Ok of 42 as v` binds the innermost integer: `of` recurses into its operand before returning, and a non-variant value/structural operand may take a constrained `as` suffix. Direct unary variant `Ok as v` continues to bind its payload. Preserve existing whole-variant aliases; use explicit grouping and arrow capture to specify a whole variant unambiguously.

At arm root, the ungrouped arrow terminates the pattern (or guard/annotation); it is never guessed to be a constrained binder by examining the arm body or symbol table. Use `on (Some.(Ok.(42)) -> outer) -> body` for a whole-subject arrow capture. Within dotted payload slots, aggregate pattern slots and explicit pattern grouping, the postfix arrow is a capture. `on Some.(Ok.(42 -> v)) -> body` has one capture and one arm separator. Grouping is not the anonymous tuple syntax `.()`.

### Lambda delimiter rule

Every pipe-style anonymous function must start with an explicit paired parameter delimiter: `|| -> x` for zero parameters, `|x| -> x` for one, and `|x, y| -> x` for multiple. No pipe-less arrow-only anonymous function, including `-> x` or `x -> x`, is admitted in the new grammar. Existing named function return arrows and other explicitly introduced constructs are unaffected. The lexer/parser must recognize the empty paired pipes in lambda context without changing logical operators or interpreting a pattern binder as a lambda.

`Some.(Ok.((|| -> 42) -> v))` is not a call and does not produce integer 42: the grouped lambda denotes a function value, and the outer arrow denotes a constrained pattern binding. General lambda-valued comparisons and arbitrary inline function invocation are not admitted by this amendment; reject them with a diagnostic rather than implicitly invoking a function or treating its arrow as a capture. `Some.(Ok.((|| -> 42)() -> v))` is likewise outside the admitted operand grammar. Future computed-value patterns require a separate effect/equality contract. No `>> let`/shift-based binding syntax is introduced.

### Capture semantics and checking

A typed ConstrainedBind(child, binder, mutability) covers exactly the domain of child, including runtime conditionality. Perform child checks before capture publication; guards can see checked temporary bindings but failure must discard them and preserve the subject for subsequent arms. Bind the actual matched value, never a reconstructed literal or equality operand. Capture at multiple structural levels may require overlapping loans; reject conflicting mutable loans, duplicate binders, double moves or partial moves incompatible with an enclosing capture. Preserve existing borrow/effect/isolation rules and never infer new ownership permission from `mut`. Formatters must preserve grouping, arrow role, explicit pipes and capture level; no rewrite to unconstrained binding.

Additional proof obligations: constrained binding preserves the child's match predicate, captures the correct subject projection, and cannot publish a binding on failure; prefix and wildcard-constrained binding normalize equivalently; arrow role is determined syntactically without name lookup; a rejected lambda operand cannot execute; arm delimiter and capture grouping survive format/parse/format.

## Explicit constant binding shorthand (owner-approved)

`@name` is a declaration-only spelling of `const name`. It is not a distinct binding category, identifier prefix, annotation, address operation or compile-time assertion. In the new local and pattern-binding profile it resolves to the ordinary identifier name with exactly the existing local const qualifier. The full keyword stays available.

| Full spelling | Shorthand |
| --- | --- |
| `const int x = 5;` | `int @x = 5;` |
| `const x = get_value();` | `@x = get_value();` |
| `Some.(-> const v)` | `Some.(-> @v)` |
| `Some.(42 -> const v)` | `Some.(42 -> @v)` |
| `Some of Ok as const v` | `Some of Ok as @v` |
| `Some of Ok of 42 as const v` | `Some of Ok of 42 as @v` |

```atto
match first result over
  on Some.(Ok.(42 -> mut v)) -> {
    set v++;
    print(v);
  }
  on Some.(Ok.(-> @v)) -> {
    print(v);
  }
  on Some of Err as @e -> {
    print(e);
  }
  on None -> {}
end
```

`@v` may appear only in an admitted declaration-name slot: local declaration or explicit prefix/postfix pattern binding target, including the keyword equivalents. It does not replace the binding introducer: `Some.(@v)` is invalid. Use `v` in references and comparison patterns; `print(@v)` and `set @v++` are invalid. The apostrophe alternative is not admitted. Existing uses of at-sign outside these slots are unchanged; audit actual lexer and grammar productions before enabling the profile. Treat the sigil as a separate token attached to the declaration syntax, not part of lexical identity.

The binding is fixed, initialized once, and governed by chapter 27 local const access rules, including ownership-checked read-only access. It need not be known at compile time. A runtime capture cannot be used in a constexpr-only context merely because of its qualifier. No implicit freeze of unrelated aliases, no allocation or copy introduced by the spelling. Match and guard failure retain the existing temporary-capture cleanup and no-publication semantics.

For locals, the [December 14 chapter 27 amendment](../spec/27-implicit-const-and-const-mut.md) admits optional whitespace (`@ x`), and `@ mut x` / `@mut x` as `const mut`, exactly equivalent to `val`. `val mut` is accepted with one redundant-mut warning, not rejected. These local rules supersede the previous blanket prohibition on combining the sigil with mut. They do not introduce mutable capture syntax or change fields, parameters, module constants or existing unqualified/let/mut capture semantics. `const @x` and `let @x` remain invalid; `mut @x` is not required by this amendment. Duplicate and shadow checks use the bare name and normalized qualifier, never a separate @-namespace. Format local shorthand with a single space after `@`; preserve explicit keyword versus sigil and redundant tokens unless an explicit diagnostic fix is requested. Existing pattern formatting remains independently governed. Equivalent rewrites must preserve binding identity, qualifier and source semantics.

Proof obligations: full and abbreviated forms normalize to the same checked binding qualifier and lexical name; runtime initialization and captures are once-only; illegal writes, invalid mutable access and duplicate declarations fail identically; constrained capture does not alter the matched domain; no new meaning is assigned to @ outside admitted declaration slots.

## Name resolution and equality

A bare name in a refutable payload pattern resolves in the pre-pattern lexical environment to a valid existing named value, variant or Pattern constant. Unknown names reject with a positioned diagnostic suggesting `-> name` or `as name`. Never implicitly bind a name, including on failed type checking. Sibling declarations do not become operands of sibling patterns. Explicit binders introduce fresh arm-local lexical declarations subject to existing shadowing and duplicate rules; they never assign to an outer variable. Immutable runtime binding does not require constexpr; `mut` permits explicit reassignment but grants no additional ownership or writable referent authority.

Both compile-time constants and existing runtime values are admitted. For runtime values, read the current value of the resolved place only when its comparison is reached, after all preceding tag/shape checks. Read at most once per reached occurrence; do not snapshot before the scrutinee or hoist across effectful guards or mutable state. Retain any required read loan only for its checked duration. Reject unavailable, moved, uninitialized or unsafely shared places. This contract admits only the restricted constructed-value operand above, not general expression patterns, property calls or hidden allocations.

Comparison uses the existing checked value-equality relation, not object identity or implicit type conversion. Require statically compatible operands and a supported equality operation proven read-only, non-suspending, non-throwing/non-raising/non-panicking and free of externally visible side effects. No arbitrary user comparator invocation, implicit move/copy or implicit conversion. Unsupported equality or missing evidence rejects before artifact emission. Existing numeric/symbol equality and ownership rules remain authoritative. A runtime-initialized constant is not automatically a compile-time constant.

## Checking, lowering and proof obligations

Normalize equivalent spellings to typed Variant, Literal, NamedValue (compile-time or runtime), ConstructedValueEquality, Bind, ConstrainedBind, Wildcard and aggregate child nodes, preserving the whole-value comparison versus structural projection distinction, nominal identity, binder identity, mutability, source spans and value type. Evaluate scrutinee once; validate tag and shape before projection; preserve source order, overlap rules and guard evaluation. Bindings are visible only in their own guard/body. Failed pattern/guard cannot consume a subject needed by later arms; defer moves or use checked temporary loans. Release loans and clean up exactly once on every exit; enforce actor isolation, suspension and lifetime rules.

Runtime equality constraints contribute no unconditional exhaustiveness coverage without a static proof. An explicit binder or wildcard covers its entire typed payload domain if unguarded. Constant comparisons contribute only the statically proven value subset. A runtime equality arm is conditional even if the binding is immutable; guard and reachability rules remain independent.

Proof targets: (1) normalized syntax equivalence implies equal matching result and capture plan; (2) lexical resolution never converts a comparison into a binder; (3) wrong-tag paths never project/read the payload or comparison operand; (4) each reached runtime operand is read once and equality has no visible effects; (5) failed arms preserve the subject and do not publish bindings; (6) coverage is sound under arbitrary admitted runtime operand values; (7) constructed-value equality never silently becomes structural matching and vice versa. These are obligations, not completed formal proofs.

## Migration and formatter

This is a breaking change from implicit refutable payload captures. Migrate only with semantic resolution: old `Ok(value)` binding becomes `Ok.(-> value)`; an old structural comparison becomes `Ok.(value)`; a nested whole-value constructor stays undotted only when whole-value equality is intended. Never silently reinterpret previously accepted code in a legacy compatibility profile. Edition/profile rollout and tooling are pending. Formatter preserves comparison vs declaration, nesting, mutability, comments and source order; preserve selected dotted/keyword spelling and every value-constructor versus structural boundary unless an explicitly requested equivalent rewrite is proven. Keep existing explicit binding forms in other declaration contexts.

## Evidence

[Target vectors](../conformance/explicit-adt-pattern-bindings-v1.json) are semantic cases, NOT_EXECUTED. Run exact-head compiler and actual guest positive/negative tests (including no artifact for negatives) across all maintained backends; separately verify format/parse/format and legacy migration. No backend support or formal proof is claimed by this document.

### Abstract model replay (2026-12-14)

- [Finite executable reference](../conformance/explicit-adt-pattern-reference.mjs), Git blob `4d5c3cceaa160f014425fd45effe0fddbffaad50`: 2,316 assertions passed, 14 abstract subjects, 4 operand values, 4/4 explicit defective implementations detected in connector JS; exact source readback.
- [Symbolic transition model](../conformance/explicit-adt-pattern-transition.smt2), Git blob `fd47161bca4138c201b1e7c97899b48e464595bb`: Z3 local execution returned seven UNSAT counterexample queries and four SAT defect witnesses; exact tested file hash matches committed blob.
- [Source-local workflow](../.github/workflows/explicit-adt-pattern-reference.yml) pins exact blobs and checkout and checks complete ordered outputs. Hosted qualification pending.

The models assume well-typed ADT subjects, safe equality, a staged capture map and abstract immutable subject state; no production parser, ownership implementation, emitted code, formatter or backend refinement proof is established. The 103 semantic target vectors remain NOT_EXECUTED at compiler/guest level. Neither model replaces negative no-artifact tests or real guest execution.

### Ownership-capture refinement obligations (2026-12-14)

[Finite ownership reference](../conformance/explicit-adt-capture-ownership-reference.mjs) (blob `8dea32d0d0e3d39e3bae0046d64e6b37fbf2ee37`) executed 3,616 ordered capture plans (up to three captures), eight availability masks, and all match/guard outcomes and three exit kinds: 347,136 scenarios, 1,392,420 assertions, six detected defect controls. Independent leaf-local admission oracle is compared against pairwise capture planning. Conflicting overlapping parent/child moves, shared/exclusive conflicts, eager moves, leaked loans, early publication and double drops are explicitly challenged. Failure leaves the available subject unchanged; successful capture transfers ownership only after the guard and cleans up all owned modeled leaves exactly once across modeled return, throw and cancellation.

[Two-capture symbolic ownership model](../conformance/explicit-adt-capture-ownership.smt2) (blob `4b3bd8e6461d5727f9f155af0f82ed1fb180897e`) executed locally with Z3: six UNSAT counterexample queries and three SAT defect witnesses. CI pins both exact blobs and checks the complete results. This is an abstract proof over a fixed leaf domain and modeled transitions, not an implementation of borrow checking or a production refinement proof. Guard effects, actual object destructors, dynamic aliases, suspension, exceptions during cleanup and concurrent actors require separate implementation evidence. All 103 compiler target vectors remain NOT_EXECUTED.

## Named variant Pattern constants and core exports (target)

Retain the semantic distinction between an unbound variant discriminant pattern `on Some` and a variant-specific type test `is Some`. The former does not require a standalone runtime value for a payload-bearing constructor. The latter requires a resolved nominal variant refinement type. Resolve each against its canonical Option family and the static subject instantiation; never compare tag numbers across unrelated ADTs. Both recognize the same Some alternative of a closed Option when refinement is available. None follows the corresponding zero-payload rule.

The core Option module should expose binding-free compile-time Pattern constants with the following denotations (module export visibility follows the core module contract):

```atto
const Pattern SomePattern = on Some;
const Pattern NonePattern = on None;
const Pattern SomeType = is Some;
const Pattern NoneType = is None;
```

The requested equivalent `Pattern @Name = ...` spelling in core/module declarations is a target extension for these compile-time Pattern constants beyond the previously admitted local sigil profile; do not generalize it to other module-level declarations without a separate decision. These are Pattern declarations, not type aliases, runtime type objects, or constructed Some values. Expose corresponding Ok/Err constants from the core Result module as a proposed library symmetry; automatic prelude visibility remains a separate integration decision.

A resolved Pattern constant may be the complete arm head without an extra introducer:

```atto
match first result over
  SomePattern -> 1;
  NonePattern -> 0;
end
```

Retain `on SomePattern` as an equivalent compatibility spelling. The exception to ordinary arm introducers is lexical and semantic: only a resolved Pattern constant qualifies, not arbitrary bare variable values, unknown names, types or implicit binders. Preserve the original stored node kind through expansion. `SomeType` is still a Pattern constant; `is SomeType` is not a type test unless that name separately resolves to a valid type under ordinary namespace rules. Require explicit arm separators where needed. `in [SomePattern, NonePattern]` applies the ordered disjunction of stored patterns; `is in [SomeType, NoneType]` is a type-pattern-only collection; mixed pattern kinds require ordinary `in`. No runtime allocation or reflection. Use bounded, hygienic compile-time expansion before coverage analysis; preserve nominal family identity and diagnose impossible subject domains. A preceding unguarded SomeType arm makes an equivalent later SomePattern arm unreachable, and a wildcard after complete Some/None coverage is unreachable. Stored patterns remain binding-free in this profile.

Parameterized `Pattern<T>` is not established by this amendment. A possible future subject-domain parameter is distinct from a type-test operation or a structural pattern; its exact variance, contextual generic family resolution and refinement typing remain open.

### Core prelude and subject-specialized coverage integration target

The eight compiler-known Pattern identities belong to core/option (SomePattern, NonePattern, SomeType, NoneType) and core/result (OkPattern, ErrPattern, OkType, ErrType). Treat them as ordinary compile-time prelude declarations, not keywords or runtime type descriptors. A resolved explicit lexical declaration takes precedence. A restricted frontend without complete shadow resolution may reject ambiguity rather than silently reinterpret a runtime name; ordinary uses of unused prelude spellings must not be reserved. Keep the semantic category of each Pattern and canonical nominal family through resolution. Only the checked subject family contributes coverage: repeated foreign alternatives across distinct collection arms cannot introduce false duplicate coverage; repeated applicable unguarded alternatives remain diagnosable. A wholly impossible arm remains an error.

JavaScript implementation candidate [PR 1190](https://github.com/atto-lang/atto-source.js/pull/1190) has focused adapted-V8 execution evidence: 80 generated-code executions and eight denial controls at compiler blob `816b36010eb3407dc8aa87997ac222879efbf1a8` for overlap after subject specialization; 123 generated-code executions and six denial controls at compiler blob `e97102c028180c75882d57428d65701e43e2a652` and prelude blob `7dd1f2367eeef34b47e501545a904619bf7238c1` for automatic named patterns, mixed collections, and shadowing. These are restricted scalar Option<int>/Result<int,int> cases, not full native Node module-loader, backend, core source-package linking or formal production-refinement qualification. Shared-source module declarations and the other backends still require integration. Registry cases remain target-only until their own exact-head executions are recorded.
