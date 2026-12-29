# Package identity, authority and cache integrity

Proposed normative contract for Atto and zed-pkg.

## Resolution
`import foo from pkg org.atto.ml;` resolves an exact declared dependency identity; `import foo from std.foo;` resolves the toolchain standard library without pkg. Neither traverses source directories. Namespace accessibility is independently checked. Dot-separated lowercase ASCII segments may contain digits and underscores after an initial letter; reject empty segments, separators, traversal, noncanonical spelling and platform-reserved filesystem names or encode them safely. Audit legacy grammar before migration.

## Authority
DNS challenge proves eligibility for reverse-domain prefixes. Provider-managed prefixes such as com.github use authenticated provider account control and stable account IDs; encode GitHub hyphens as underscores (reject ambiguous inputs). Registry-local identities and private authorities need no domain. Prefix delegation is explicit, segment-boundary-aware and audited. Domain expiration or provider rename never silently transfers existing packages. Hosting is independent: signed archives may reside in registries, object stores or Git hosting; public source repository is optional.

## Resolver and storage
Resolve only declared dependencies, using explicit registry routing and exact lock bindings (authority, package, version, publisher, digest, signature metadata). Never fall back from private to public registries. Cache layout may use ~/.atto/downloads/<registry>/org/atto/ml/@versions/<version>/ as an index into immutable content-addressed storage. Directory existence confers no authority. Authenticate release metadata and verify canonical complete contents, including paths and file types, before compilation. Reject extra files, unsafe archives, symlinks escaping roots and hash mismatch. Stage atomically, coordinate concurrent writers, and compile from a verified snapshot protected against mutation; do not rely on writable cache paths after verification. Offline builds require trusted locked metadata and verified contents. Full user-account compromise is outside this guarantee; critical builds require isolated workers and protected trust roots.

## Local development
Explicit project/workspace path dependencies or overrides are allowed only under build policy, reported visibly and bound to local provenance. No implicit local lookup, global masking or publishing rights. Production locked builds reject overrides by default. Local packages need no remote hosting. Cache is not a registry. Compiler consumes canonical resolved dependency graph; no backend-specific bypass. Keep AOT artifacts separate, keyed by content, dependencies, toolchain, target, ABI and security/verification settings.

## Qualification matrix
- Accept valid DNS/provider claims and explicit delegation; reject unverified, overlapping unauthorized claims and recycled identities.
- Accept exact dot identities and std imports; reject slash traversal, private namespaces and same-prefix privilege escalation.
- Reject planted directories, modified/extra files, forged metadata, registry substitution, symlink escape, archive traversal and verification-to-use races.
- Exercise concurrent fetch, interrupted download, offline locked build, private routing, explicit local override and production override rejection.
- Qualify canonical resolver integration across all Tier-1 compilers, without interpreter fallback.
