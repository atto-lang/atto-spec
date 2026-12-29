# Import source domains

This proposal supersedes the source spelling in local-import-boundaries.md and extends foreign-module-imports.md and aliased-wildcard-imports.md. Existing security and canonical identity requirements remain.

## Source grammar

- `from './foo.atto'`: exact relative source file; no `file` keyword in the canonical grammar. Preserve manifest confinement, no namespace aggregation from a file, no symlink escape.
- `from path './libs/foo'`: explicit local manifest-defined package root.
- `from pkg org.foo.bar` or `from pkg 'org.foo.bar'`: exact reverse-domain dependency identity.
- `from pkg '@foo.bar.baz'`: registry-scoped identity; first component is publisher scope, remaining components are one logical package name. Bare `@foo.bar.baz` may be admitted after lexer audit; quoted spelling is canonical initially. Slash-separated legacy identities require explicit migration; never silently reinterpret them or treat dots as subpaths. Shared prefixes grant no authority or visibility.
- `from www 'https://xyz.z'`: explicit remote location, not package identity. Example: `import networking.* as net from www 'https://xyz.z';`.
- Builtin and current-package semantic resolution remain separate.

## Remote resources

A www locator must be a quoted absolute HTTPS URL without embedded credentials. Resolve only through an authorized dependency preparation operation (zed-pkg), never through arbitrary compiler or runtime network access. A locator identifies either one source file or an explicitly described package distribution, not an implicit directory scan. A single file cannot provide a multi-file namespace. A distribution must have a validated manifest and authenticated export inventory. Do not infer resource type solely from URL suffix; pin it in the lock. Enforce explicit redirect policy, bounded downloads and extraction, reject traversal and unsafe archive entries, and prevent access to private/internal network destinations by default including after DNS resolution and redirects. No downloaded build-script execution. Lock original locator, resolved locator, resource kind, digest, and canonical identity/authority where applicable; verify immutable snapshot before use. Digest pins integrity, not publisher authenticity; do not grant registered identity based on a URL or self-asserted manifest. Unregistered resources have distinct locked identities. No silent updates, registry fallback or visibility bypass. Locked compilation is offline and AOT; no runtime URL dependency.

## Qualification

Test quoted file and path distinction, scoped dotted names and malformed scopes, rejection of slash-based new identities, explicit migration of legacy locks, quoted/unquoted reverse-domain equivalence, URL/domain separation, remote file namespace rejection, package export visibility, digest mismatch, redirects, SSRF, archive confinement, offline cache misses, canonical identity and wildcard aliases. Audit existing grammar and compatibility before removing legacy spellings; do not claim implementation until executable cross-backend tests pass.
