# Typed AI inference v1 — draft design target

Inspired by [BAML](https://github.com/BoundaryML/baml). No new grammar is proposed. Existing schema-contracts-migrations-v1, ownership, effect and AOT rules remain authoritative.

## Contract
- Inference is nondeterministic and potentially suspending, allocating and network-effectful. Local providers need not have network authority. Never admit inference as pure merely because its output type is known.
- Generate finite schema descriptors from admissible serializable types at build time; reject pointers, live capabilities and borrowed resources that cannot cross the boundary.
- Distinguish raw bytes, structurally decoded Predicted<T>, predicate-checked Validated<T,P>, independently evidenced Verified<T,Source>, and proposition-specific Proven<P>. These are candidate type names, not new syntax. No implicit assurance escalation; evidence is bound to value, predicate, source and version. Proof is not a mandatory next stage of verification.
- Strict decoding rejects malformed, duplicate or ambiguous fields; recovering decoding permits only bounded, documented structural repairs with provenance, never fabricated facts. Unknown fields and coercions require explicit policy.
- Partial stream values are distinct from complete values; revisions and terminal states are explicit. No incomplete value may satisfy a complete-value contract.
- Tool proposals are untrusted data. Validate schema, caller authority, effect, budget and destination at execution; model output cannot mint authority. Side-effecting tools need explicit idempotency/reconciliation policy.
- Preserve actor heap isolation, stackless suspension, bounded allocation, cancellation cleanup, deadlines and backpressure in both scheduling modes. Sealed AOT must not require runtime code generation or unbounded reflection.
- Prompts are typed templates with explicit secret handling; interpolated untrusted data never acquires authority. Record schema/model/policy versions and redact sensitive traces.

## Admission
Reconcile with existing assurance, schema, effects and async proposals before adoption. Require positive/negative guest tests, exact-head evidence and independent proof artifacts. No syntax, implementation or parity claimed. Companion work belongs in atto-common-source, atto-platform-conformance and atto-formal-verification.