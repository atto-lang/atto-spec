# Dotted modules and manifest-bounded local imports

Proposed normative extension; reconcile with existing grammar before implementation.

## Import domains

- `import module x from file './foo.atto';` selects a named declaration with a unique defining file. Classes, structs, traits, interfaces, enums, named types, actors and supervisors may likewise be selected. Namespace imports from individual files MUST be rejected because namespaces may span files.
- `import namespace x from path './libs/database';` selects the complete visible namespace from a local package root containing .atto.pkg.toml, using its manifest-defined source set.
- `import x from pkg org.atto.ml;` selects a declared dependency, including explicitly authorized local path dependencies.
- `import x from std.foo;` selects the toolchain standard library; external dependencies cannot shadow it.
- Current-package semantic imports use the canonical declaration index, not filesystem search.

## Dotted modules

Support logical dot-qualified module names, e.g. `define module com.example.database { }`. Modules remain non-nested. Prefixes need not exist and confer no visibility or implicit imports. Module identity is scoped by package identity, independent of source paths. Preserve canonical block syntax when integrating grammar.

## Root confinement

Resolve relative source imports relative to the importing file. The nearest owning .atto.toml or .atto.pkg.toml establishes the authorized root; .atto.cli.toml alone does not. Reject absolute paths and any traversal outside the owning root, including symlink/junction escapes. Internal parent traversal is permitted. File imports cannot cross independent manifest boundaries. Path imports may select a descendant package root explicitly, but must not bypass dependency policy, visibility or package identity checks. Nested packages cannot implicitly access enclosing applications. Sibling or external packages require explicit manifest dependency authorization and pkg imports. Resolve and open using race-resistant root-confined filesystem operations; reject ambiguous manifests and unsafe aliases. Do not recursively aggregate nested package source files into the parent namespace.

## Canonical identity and builds

All import domains converge on canonical package/declaration identities and one resolved dependency graph. Reject conflicting resolutions rather than silently duplicate types or static state. Bind local package provenance and content to build inputs; enforce locked/verified build policies. Preserve AOT compilation and visibility checks.

## Acceptance tests

Positive: multi-file namespace from package root; dotted modules without parent prefixes; relative file imports; internal parent traversal; explicit sibling dependency; equivalent package aliases resolve consistently.

Negative: namespace from file; missing package manifest; file crossing nested manifest; outside-root traversal; absolute paths; symlink/junction escape; path substitution race; private declarations; prefix-based privilege; duplicate conflicting package identity; external std shadowing.

Qualify parser, semantic index, resolver and incremental invalidation across all Tier-1 backends. Related package authority proposal: #1137.
