# Collection comprehensions v1

Status: PROPOSAL; all compiler execution NOT_EXECUTED. Tracks #860 and atto-platform-conformance#51. This does not amend normative grammar until reviewed.

## Reconciliation
Reuse inline-collection-literals-v1, unit-tuple-record-v3, collection-storage-contract-v1, current ownership and lifetime contracts, and chapter 23 pull/push collections. Preserve existing List identity; persistent versus growable List remains unresolved in the storage contract. Do not infer a new representation. Map entries use =>, not identifier-colon Record fields. Set and lazy-generator syntax remain separate follow-ups.

## Candidate grammar
```ebnf
list_comprehension = "[", expression, generator, { generator | guard }, "]" ;
generator = "for", binding, "in", expression ;
guard = "if", expression ;
```
Binding initially a single identifier. Clause delimiters are contextual at the current nesting level; ordinary literals, nested expressions and existing conditional syntax retain their grammar. No trailing comma or mixed literal/comprehension entries in v1. Formatter round-trip must preserve AST and evaluation order. Map form is a follow-up using key => value projection.

## Typed semantics
Evaluate each source exactly once per activation of its enclosing clauses, obtain its iterator once, then advance in source order. Each generator binds a fresh lexical variable; its own source is evaluated in the preceding scope. Each guard requires bool and runs only when preceding clauses succeed. Projection runs once per accepted tuple. No implicit parallelism, sorting, deduplication, cloning, or truthiness. Infer element type statically, even when zero elements are produced; contextual type must be compatible. Reject unresolved types. Preserve existing collection identity and expected-type rules.

## Storage and effects
Use the existing destination construction protocol. Array<T,N> requires exactly N outputs; FixedVector<T,N> at most N. A filtered source cannot assume exact cardinality. Checked arithmetic for extent, capacity, bytes and logical length even for zero-sized elements. Do not pre-traverse an effectful iterator to count elements. Reserve only when permitted by allocation effects and observable failure semantics. No implicit heap fallback. Eager unbounded sources require a finite bound or explicit limiting operation under the proposed v1 profile; the compiler must not claim termination solely from a finite output cap. Lazy sources remain subject to chapter 23 demand rules.

Use existing take!/borrow!/copy! rules, not implicit copies. Reject escaping loans, invalidated iterators and use after move. On failure or cancellation destroy initialized destination elements, current owned temporaries and owned iterator state exactly once according to existing cleanup ordering. Never drop uninitialized slots or consume unvisited elements by invoking their projection. Preserve error kind and scheduler cooperation. No suspension while incompatible loans are live. Initial profile is synchronous; async and GPU execution require separate contracts.

## Lowering
Typed ComprehensionExpr retains source spans, clause scopes, destination type, effects and ownership. Lower into ordinary typed loop/control-flow IR with explicit cleanup edges before backend code generation. Full AOT, no runtime source evaluation. Fusion/vectorization must preserve observable order, errors, ownership, allocation effects and cancellation/cooperation obligations.

## Acceptance
Shared fixtures must cover empty sources, nested dependent sources, interleaved guards, once-only source evaluation, side-effect ordering, shadowing, non-bool guards, non-iterables, incompatible output types, malformed/mixed literals, move/borrow failures, exact and exceeded capacity, zero-sized elements, overflow, partial cleanup, and scheduler cooperation. Compare real compiled guests to explicit-loop oracles. Negative fixtures require relevant diagnostics and no executable artifact where compilation must fail. Record exact source/compiler tree and actual guest results per backend. Host models never count as guest proof.

Mini: only existing supported allocation-free profiles; no mandatory new runtime machinery. All backend claims remain NOT_EXECUTED until independently verified.
