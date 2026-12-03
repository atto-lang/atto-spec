# Zorde string refinements and freestanding admission (candidate v1)

**TARGET / NOT EXECUTED by Atto compilers.** This extends the existing [opaque newtypes contract](opaque-newtypes-bounds-const-generics-v1.md), [type declarations](type-declarations-v1.md), and normative [core/alloc/std layering](core-alloc-std-libraries-v1.md). It does not ratify a second descriptor ABI, change declaration grammar, or remove any backend's fail-closed admission gate.

## Syntax and identity

The website's historical preview uses `define type Z = string with length < 4 and length > 1;`. The current type-declarations contract instead separates `define type ... as`, `declare type ... =` (contract/linking), and `denote type ... =` (complete transparent type binding). Proposed aligned spelling:

~~~atto
denote type Z = string with length < 4 and length > 1;
denote type Username = string with min_length 3 and max_length 32;
denote type ASCIIName = string with min_length 2 and max_length 20 and chars ascii_letters;
~~~

These RHS refinements remain a candidate grammar extension. Do not silently normalize historical syntax or treat an unresolved declaration as construction authority. Transparent refinements retain their predicate when aliases expand; nominal distinctions use the existing newtype contract. A compiler-generated checked conversion on a resolved refined alias is proposed, not an ordinary member lookup on a runtime type value. A nominal newtype uses its existing checked constructor contract.

## Predicate semantics

For valid Unicode text, length counts Unicode scalar values, including combining marks and supplementary characters, not UTF-8 bytes, UTF-16 code units or grapheme clusters. Reject malformed UTF-8 and unpaired surrogates at the representation boundary. Do not normalize, fold case, trim or transliterate. Character policy `ascii_letters` is exactly U+0041..U+005A or U+0061..U+007A. It is independent of the length predicate, case insensitive only in the sense that both ranges are admitted; no locale or equivalence is used.

Normalize the exclusive integer comparison bounds of Z to the closed interval [2,3]. Check arithmetic before converting exclusive bounds; a bound that overflows or produces an empty/nonrepresentable interval is a compile error, never a wraparound. Reject negative min/max shorthand, contradictory predicates, unknown policies and unsupported representations. Compiler static proof and runtime predicate consume the same normalized semantics. Distinguish the semantic predicate from an operational byte/work quota; a resource refusal does not change the type's mathematical domain.

## Layering and authority

* `core`: a borrowed, stable text/byte view, checked Unicode scalar measurement, pure interval/character predicate, fixed-size status, no heap, host, scheduler, reflection, callback, or hidden allocation. Enforce a target-profile resource bound before scanning dynamic input. Reuse one scanner, not a new UTF implementation.
* `alloc`: owned strings, dynamic Value trees, immutable descriptor snapshots, registries and allocated reports; require an explicit allocator. Construction either transfers stable ownership or validates the exact detached snapshot that is returned. No check-then-reparse or mutable-alias proof.
* `std`: hosted I/O, stream and protocol adapters. Pure buffer codecs may live in core or alloc if their dependencies permit; do not force bare-metal validation to import std.
* Compiler: generate statically linked validation metadata from the resolved declaration. Existing runtime `zorde.scalar/v1` and compiler `ores.type-constraint.v1` are distinct; extend a versioned compiler descriptor deliberately, without interpreting an old integer descriptor as a string descriptor. Bind identity, normalized predicates, policy revision, and ABI to the authenticated compiler artifact. Runtime metadata/status/ValidationReport does not authorize a refined value.

`Z.try_from(raw)` should return a real checked Result. A constant proven valid may elide the check; an unknown value must take a genuine error path on refusal. Borrowed validation alone does not mint an owned Z. Mutation/replacement is allowed only with invariant-preserving operations or a fresh checked construction. Unchecked casts, raw imports, deserialization, actor DATA, FFI, reflection and hot reload may not forge a refinement. Supervisor CONTROL remains a separately sealed runtime protocol.

## Evidence and rollout

Use [the string refinement corpus](../conformance/zorde-string-refinement-v1.json) for independent guest admission checks. Measure scanner and predicate host references separately from guest execution. Native tests must cover constant proof/refusal, dynamic Result success and failure, exact Unicode decoding, mutation and alias invalidation, forged schema and wire inputs, wrong-type handling, AOT and freestanding target limits. Require exact SHA/toolchain, actual executed steps and negative oracles. No browser promotion until real guest Wasm supports the feature.

Reuse Java [#792](https://github.com/atto-lang/atto-source.java/pull/792) and [#1092](https://github.com/atto-lang/atto-source.java/pull/1092), rather than duplicating descriptor and proof work. Runtime follow-up [Zorde #101](https://github.com/atto-lang/atto-serialization-and-validation/pull/101) extracts a bounded predicate; it is not a nominal-construction proof or certified core module. All guest backends remain NOT_EXECUTED for this combined candidate.
