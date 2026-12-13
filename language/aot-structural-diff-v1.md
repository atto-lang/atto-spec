# AOT structural differences and derived partial records v1

Status: owner-approved feature direction (2026-12-13); detailed API/layout below is a proposed contract, NOT_EXECUTED on every compiler. This extends [schema contracts](schema-contracts-migrations-v1.md) and [record literals](unit-tuple-record-v3.md); preserve [explicit initialization](../spec/28-explicit-initialization-no-implicit-defaults.md), ownership, sealed actor state and checked errors. No new reserved words, runtime code generation, or wire ABI.

## 1. Surface and semantic domains

Candidate std.types APIs (schematic signatures, not parser claims):
- missing_fields<T>(source, limits): Result<FieldPaths, DiffError>
- extra_fields<T>(source, limits): Result<FieldPaths, DiffError>
- diff<T>(source, policy, limits): Result<StructuralDiff<T>, DiffError>
- conforms<T>(source, policy, limits): Result<bool, DiffError>
- validate<T>(source, policy, limits): Result<Unit, ValidationError>
- convert<T>(source, policy, limits): Result<T, ConversionError>
- describe<T>(): immutable visibility-filtered static descriptor
- required_fields<T>() / optional_fields<T>(): immutable descriptor views

T must be an independently resolved concrete data schema or finite key domain after generic substitution. Ordinary Map<K,V> cannot enumerate required keys: require an explicit finite key set or schema, or reject missing_fields at compile time. No conversion between arbitrary keys and field names (symbols, strings and integers are distinct); exact decoded string identity for the string-keyed record adapter. A static closed record source with known shape permits constant-folding presence queries, without dropping evaluation/effects. A map or open Record is examined at runtime. Example source {|"name"="Ada"|} is a Record; {"name":"Ada"} is a Map (see literal contract).

StructuralDiff contains separate missing_required, absent_optional, extra, type_mismatch and constraint_violation paths; validity derived from required presence, present-field validity and selected extra policy. A report is not evidence of successful nominal conversion. Paths are typed Field(name)/Index(n)/Key(value) segments, not dot-joined strings. Missing parent reports once, not fabricated descendants; a present non-object at a nested record path reports a mismatch there. No actual sensitive field values in diagnostics by default. Missing required fields report expected type or literal constraint, never invent a value.

## 2. Presence, nullability, defaults and policies

Presence is independent of value type. A required field of type Option<T> is still required, and explicit None is a present value; optional schema presence may be absent. Never implicitly synthesize None, zero, empty string, or a default factory. Explicit schema defaults are annotations until an explicitly selected conversion policy applies them under existing initialization/effect rules. A required defaulted field is still missing in a raw diff. Null, Unit, None, absent, wrong type, false and zero are distinct; codec adapters may map representations only under a separately declared codec rule. A field with a literal/refinement constraint must first pass its type check; no implicit numeric/string coercion. Unknown predicate/unsupported type is a typed error rather than valid. Nominal identity, brands and capabilities cannot be acquired through shape matching alone.

Compare every declared field in canonical schema order, then extra keys in canonical key order; order is independent of hash iteration or backend. Extra policies: exact (reject extras), allow (report extras but they do not invalidate), explicit projection (return only schema fields, report loss; never silently drop unknown fields). Default exact for the diff API; existing width-subtyping is unchanged. Nested policy follows each resolved schema unless caller explicitly selects a stricter profile. Duplicate encoded keys must be rejected at decoding before creating a map; diff cannot recover already discarded duplicates.

## 3. AOT lowering and ownership

Reuse canonical Schema IR; emit immutable per-instantiation descriptors with field index, wire/source name, visibility, presence, child type reference, constraints and explicitly declared defaults. Field indexes are local to descriptor/version, not stable wire IDs. Resolve and prune metadata at link time; no method/private state reflection, unrestricted RTTI, dynamic loading, class generation or runtime compilation. Recursive references link by static descriptor ID, not infinite expansion. Compiler may specialize field lookup and type checks or use a shared bounded descriptor walker; same observable results. Generic calls require concrete specialization or a statically emitted descriptor/witness passed through the generic ABI. Metadata never exposes sealed actor state, internal offsets or authority. Only public data schemas or authorized field projections may be inspected.

Read an immutable/borrowed stable snapshot for the duration; no hidden suspension, mutation, retaining input loans past lifetime, or invoking user getters. Concurrent actor-owned state remains accessed via existing guards. A successful borrowed conversion requires field copy/share authority; moving conversion consumes source only under explicit ownership rules and performs transactional validation before publication. Never publish partially initialized T. Failed construction destroys only initialized subobjects, exactly once. Unsupported conversion of nominal records/classes requires a declared checked constructor or adapter; no privileged allocation or raw reinterpretation. No silent narrowing or loss.

Presence detection: one lookup per declared key or one pass over entries with collision-safe static lookup; compare full keys even on hash collisions. For n <= 64 use a u64 mask (n=64 avoids shifting by 64); for larger n use bounded words. M = R & ~P, restricted to n bits. Key presence independent from value validity; mismatch bitsets separate. No heap allocation required for small flat masks; report paths may need caller-owned bounded storage. Budget all keys, bytes, nodes, depth, visits, comparisons and diagnostic output, including unknown subtrees if required by the adapter. Cycles reject with a typed error in tree profile; no uncontrolled traversal. Budget exhaustion/unsupported input is Err, not false, truncated success or an empty report. Hard-real-time profile requires fixed schema, bounded source, fixed scratch/output and a measured/proven bound; no general hash map worst-case claim.

## 4. Derived types

Partial<T> makes field presence independent of T's value types, preserves nominal field identity and constraints, and does not weaken ownership. A present None in Partial<T> differs from absent. Internal mask plus initialized storage is permitted; absent payload cannot be read, borrowed, moved or dropped. Fully typed T remains initialized. Derive Required<T>, Pick<T, Fields>, Omit<T, Fields> as static data shape transforms; no runtime type creation. DeepPartial<T>, Readonly<T>, TypeDiff<A,B>, type-level key sets and general mapped types are follow-up grammar/semantics proposals, not automatically implemented by this target. Readonly never grants thread safety. Pick/Omit cannot bypass sealed/private fields or construction invariants. Explicit completion returns Result and checks every remaining obligation.

## 5. Formal obligations and conformance

Reference sets R(required), D(declared), P(present), R subset D. M=R\\P, O=(D\\R)\\P, E=P\\D. Prove M subset R, M intersect P empty, exact completeness, O disjoint M, monotonic M under adding presence, and wordwise bitset/set equivalence. Under stable input and complete traversal, conforms returns true iff diff is valid under the same policy; errors must not become false. Successful convert establishes complete initialization, declared field validity and nominal/ownership obligations; structural validity alone cannot prove arbitrary constructor behavior. Formalize and test independently of implementation; finite reference model is not a compiler proof.

Required guest lanes: Java/Graal Native Image, LLVM native, Wasm, Forge, .NET Native AOT, Cranelift, Rust native/Wasm, JS static output, HDL fixed bounded subset, realtime. Unsupported profile explicitly reported, not skipped/pass. Same normalized results, stable order, positive/negative controls and actual guest execution; exact compiler SHA, source blob, target/profile, toolchain and executed steps recorded. Test no-reflection/no-dynamic-code AOT link, descriptor reachability, word boundaries, collisions, nullable/optional distinction, nested mismatches, unknown keys, typed errors, nominal/ownership restrictions and failure cleanup. Zero-step CI and host reference tests are NOT guest evidence.

## 6. Existing work and references

Reuse schema IR and Zorde validation rather than creating a competing codec engine. Existing atto-serialization-and-validation PRs #65, #54, #44, #32, #48, #53, #101 address schema snapshots, budgets, key admission and diagnostics; this language-level contract does not alter those implementations or certify them. Legacy attolang-language-spec.md PR #27 concerns Type.of and structural typing; this proposal does not change factory syntax or ~. Type tests/casts and structural subtype rules remain independent. Review these dependencies before implementation/integration.

Design sources:
- Rust Serde: https://serde.rs/field-attrs.html and https://serde.rs/container-attrs.html (derive/default/unknown field policy; do not copy implicit defaults).
- Elixir Map: https://hexdocs.pm/elixir/Map.html (presence distinct from lookup result).
- Scala 3 Mirror: https://docs.scala-lang.org/scala3/reference/contextual/derivation.html (compile-time labels and derivation).
- TypeScript: https://www.typescriptlang.org/docs/handbook/utility-types.html and https://www.typescriptlang.org/tsconfig/exactOptionalPropertyTypes.html (shape transforms, exact presence; do not rely on erased runtime types).
- Zig: https://ziglang.org/documentation/ (compile-time type introspection).
- CUE: https://cue.dev/docs/reference/spec/ (open/closed shapes, optional/required constraints).
- .NET: https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/source-generation (static generated serializers for AOT).


## 7. Compositional proof and implementation boundary

For each field coordinate i, let d_i, r_i, p_i be Boolean declared/required/present indicators with r_i => d_i. Let t_i denote a present value failing its type check and c_i denote a present value passing its type check but failing its constraint. Require t_i and c_i to be disjoint and both subsets of d_i AND p_i. Then define:
- m_i = r_i AND NOT p_i
- o_i = d_i AND NOT r_i AND NOT p_i
- e_i = p_i AND NOT d_i
- exact_valid = NOT OR_i(m_i OR e_i OR t_i OR c_i)
- allow_valid = NOT OR_i(m_i OR t_i OR c_i)

Pointwise equality of these Boolean expressions to the set-membership definitions proves equality for any finite field universe, independent of word size. Partition into nonoverlapping word coordinates; bitwise operations are coordinate-wise, and OR reduction over valid coordinates preserves the Boolean result. Unused high bits must be zero or masked; never form a shift by the word width. Adding presence monotonically removes missing bits, but need not monotonically improve validity (a newly present invalid or extra field can invalidate a report). Exact validity implies allow validity; the converse requires no extras. This proof assumes sound field lookup and type/constraint predicates, which are separate compiler obligations.

Partial slot accounting: the abstract states absent, present-owned and present-None are distinct. Each successful insertion creates an owned payload, each move transfers one and clears its presence bit, each drop destroys one and clears its bit, replacement destroys the previous payload iff owned. By induction on transitions, created = moved + dropped + live-owned; the base case is zero. Failed operations must preserve the prior state or unwind all newly initialized payloads without publication. This algebra does not prove concrete memory safety, aliasing, exception handling or the implementation of a drop hook.

The independent finite model in [classification-model](../tests/aot-structural-diff-v1-classification-model.mjs) exercises 542,906 policy-specific classification cases (up to five coordinates), 271,453 policy implications, 542,906 disjoint-classification checks and 22,363 partial-slot traces of length eight. Run with Node; host model only. It does not prove parsing, real value checks, bounded traversal, or AOT lowering. Nested reports are compared recursively, not by treating a missing parent and its descendants as separate missing values. The flat proof lifts to trees only with independently proven termination, stable snapshots, full traversal and correct path composition; a budget failure remains an error and cannot certify validity.
