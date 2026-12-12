# First-class schemas, contracts, generation and declarative migration v1

Status: owner-directed design target (2026-12-12); detailed grammar and IR are proposed, not backend-certified. No compiler, provider, or CLI execution is implied.

## 1. Declaration and obligations

The owner requests `define schema X implements Y extends Z as ... end`, schema interoperability with TypeSpec and JSON Schema, top-level `atto gen` and `atto migrate`, both database-first and code-first workflows, and reuse of `contract` and `conforms`.

For schemas, propose contextual header clauses `implements`, `extends`, and `conforms` (each at most once, either ordering of implements/extends admitted; formatter canonical order proposed extends, implements, conforms). Do not alter ordinary actor/class/struct grammar or the existing [implements receiver conformance](implements-receiver-conformance-v1.md) rule. In particular, conforms is not an alias for implements on ordinary types. Resolve existing contract grammar before introducing any additional production. The following header examples are targets, not known-compiling programs:

```atto
define pub schema ApplicationDb
    implements MigratableSchema, AuditableSchema
    extends PostgresSchema
    conforms TenantDataContract, ExternalUserContract
as
    // schema members
end
```

* extends: one compatible nominal base schema (or explicitly schema-compatible superclass), inherited stable members and constraints. No arbitrary executable constructor or runtime inheritance side effects. Reject sealed/illegal base, cycles, duplicate identities and incompatible overrides.
* implements: satisfy interface/trait slots with explicit witnesses, preserving visibility, ownership, effects and generic constraints. No unchecked marker claims.
* conforms: satisfy named semantic/data contracts (including dialect and imported external schema contracts); it does not imply subtyping, method availability, or execution authority.
* contract: reuse the language's contract declaration/obligation infrastructure; schema contracts can constrain fields, types, keys, relationships, dialect support, and evolution. Exact contract member syntax remains a follow-up reconciliation task; do not invent a second contract engine. Predicates are deterministic, bounded and pure at compile time; data-dependent obligations require separately recorded validation evidence, never presumed true. Unknown/unsupported is not proven.
* Reject duplicate, inaccessible, unresolved, contradictory or unprovable required compile-time obligations, including unused declarations. Inheritance must not weaken an inherited contract. Generic substitutions preserve stable identity and obligations. No live DB or network during ordinary compilation.

Provider dialects are versioned schema bases and/or semantic contracts, not built-in vendor keywords. SQL and NoSQL have different capability sets. SQL table, key and constraint declarations and document collections/validators are proposed member profiles; no generic feature silently approximates a vendor behavior.

## 2. Canonical schema IR

A general Schema IR with a DB-specific extension (DBIR) is the semantic interchange authority; JSON serialization validated by a pinned JSON Schema 2020-12 meta-schema. TypeSpec and JSON Schema are first-class inputs and outputs, not sole semantic authorities. Include stable object IDs, qualified names, types, field presence vs nullability, constraints, references, base IDs, interface witnesses, contract obligations/results, provider/version/profile, provenance and required feature IDs. DBIR additionally covers keys, index semantics, dialect extensions, unmanaged objects, migration intent and provider capability boundaries. Source spans do not affect semantic equality.

Specify a versioned canonical encoding and fingerprint; order semantically unordered members by stable ID, preserve order when meaningful (e.g. compound index columns); reject duplicate keys/IDs, unresolved refs, unsupported required features, ambiguous IDs, invalid UTF-8 and over-budget input. No external reference fetching by default; pin local inputs, dialect/format versions and importer versions. Preserve unknown optional metadata only where safe and never execute it.

Cross-validation modes: exact equivalence within a declared representable profile; directional backward/forward compatibility with explicit reader/writer semantics; projection with reported losses; unknown/unrepresentable. Strict mode rejects semantic loss. JSON Schema composition (allOf) is not nominal inheritance. Distinguish absent vs null, open vs closed objects, numeric bounds, defaults as annotations vs executable defaults, recursive refs and database-specific constraints. SQL indexes and triggers are not equivalent to JSON Schema validation. TypeSpec import must not execute untrusted decorators/plugins; use trusted pinned adapters and a constrained pipeline. DB-first sampling is observed shape only, not proof of complete document validity. Preserve unsupported objects as unmanaged, and never infer drops from missing representation.

## 3. atto gen

Extend existing independent generator in [atto-cli #53](https://github.com/atto-lang/atto-cli/pull/53), not a competing launcher. Candidate command forms:
```sh
atto gen db --from postgres --connection-env DATABASE_URL --out src/generated/db
atto gen --from typespec --to atto api.tsp
atto gen --from json-schema --to atto user.schema.json
atto gen --from atto --to typespec schema.atto
atto gen --from atto --to json-schema schema.atto
atto gen bindings --to rust schema.atto
```
Adapters produce typed Atto schemas, record/key/insert/update/result bindings, validators and query metadata, or external schema/code projections. Deterministic generation from pinned input/adapter versions, explicit output ownership manifest, no overwrite of handwritten or modified generated files by default, atomic writes and safe output paths. DB introspection requires explicit connection authority, read-only catalog access, no data sampling by default, no credentials in output. Generated output must compile and preserve required contract semantics before claiming support. No runtime TypeSpec dependency in guests.

## 4. atto migrate

Top-level independently installable extension following the pinned CLI component policy in #53. Proposed verbs: init, diff, plan, preview, lint, apply, verify, status, history, drift, resume, repair, rollback. Separate generation from application; no migration executes on ordinary build, generation, startup, or compilation.

Code-first desired state is Atto or a pinned external schema; DB-first actual state is imported explicitly and can become a reviewed baseline. Each environment records an explicit authority mode and baseline; switching authority requires deliberate adoption and verification. Reconcile last verified baseline, actual introspected state and desired state. Unexpected drift conflicts require explicit resolution. Stable identities preserve renames; do not infer rename from name similarity. Version-control schemas, evolution intent (rename, backfill, conversion, retirement), identity lock and policy, not sequential generated migration scripts. Generate temporary provider SQL/NoSQL operation plans on demand. Store exact approved/applied bytes and receipts in immutable release/audit storage with secret redaction. Temporary files are not a substitute for audit history.

Plan includes environment identity, source/desired/baseline fingerprints, adapter and server version, operation DAG, pre/postconditions, exact payload hash, transaction boundaries, risk classifications, data transformation provenance and required permissions. Same normalized inputs produce identical semantic plan. Existing atto-db reference/migration_plan.py dependency sort is a reusable host reference, not a DB executor. Apply only an explicit approved plan, recheck preconditions under provider-specific exclusion/fencing, stop on stale plans and unexpected drift. Separate inspect/plan permissions from apply; default deny destructive, lossy, irreversible and unsupported operations. Never connect to production in tests. No automatic rollback claims for nontransactional DDL; record indeterminate commit separately and require reconciliation, not blind retry. Backfills bounded, resumable, deterministic or explicitly reviewed, with stable keys and idempotence evidence. Rollback is a new validated plan when meaningful. Post-apply introspection and data obligations must verify before updating baseline.

Provider targets initially PostgreSQL, SQLite and MongoDB, with separately gated capability matrices. NoSQL migrations may alter validation rules, indexes or document shapes, and need an explicit old/new data contract during gradual rollout. Existing database providers and typed cursor/session work (atto-db #64, #45, #49) are complementary; do not replace storage engines or invent a competing runtime. Actor deployment uses expand/backfill/verify/activate/retire/contract, with old and new actor compatibility validated before destructive retirement. Keep explicit suspension, mandatory error handling, actor-confined resource ownership and scoped capabilities.

## 5. Evidence and staged delivery

1. Reconcile contract and conforms grammar with canonical existing contract proposals; implement schema header parser/formatter and resolution, with located diagnostics and no silent clause dropping.
2. Define Schema IR JSON meta-schema, canonicalizer, dialect capability descriptors, test fixtures. Validate contract and compatibility status explicitly: proven, disproven, requires_data_validation, unsupported, unknown.
3. Implement restricted TypeSpec/JSON Schema import/export and exact/projection checks; extend atto-gen #53 with pinned adapters.
4. Add deterministic planner to atto-db, reuse existing dependency ordering; add PostgreSQL/SQLite/MongoDB catalog and disposable integration fixtures. Wire independently installed atto-migrate into atto-cli.
5. Exercise compiled generated sources across Java, LLVM, .NET, Forge, Wasm, Rust, Cranelift, JS; other targets explicitly unsupported/not executed where applicable. Compiler-only schema checking does not require provider runtime. Extend common-source, serialization-and-validation, formatter and platform-conformance. Model concurrent apply, fencing, crash/recovery, actor version compatibility with bounded formal assumptions.

Acceptance: see [target cases](../conformance/schema-contracts-migrations-v1.json). Required properties: diff(S,S) empty; apply/inspect round trip within supported profile; deterministic generation; no silent loss; fail closed on unknown required proof/capability; no data loss on rename; no stale plan execution; applied receipt binds exact executed plan; no baseline advance on uncertain outcome. Tests must record exact head, toolchain, backend and executed results. Host-only fixtures or zero-step CI do not certify guest support. No DB or compiler implementation in this proposal.
