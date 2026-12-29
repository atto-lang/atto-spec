# Aliased wildcard imports

Proposed normative extension to foreign-module-imports.md and local-import-boundaries.md.

## Syntax and resolution

- `import * as foo from pkg org.foo.bar;` binds the entire visible public export surface of the canonical resolved package under the local qualifier `foo`.
- `import foo.* as f from pkg org.foo.bar;` binds the public members of the exact named namespace or module `foo` under `f`. If both kinds match, reject ambiguity and require an explicit kind.
- `import namespace foo.* as f from pkg org.foo.bar;` and `import module foo.* as f from pkg org.foo.bar;` explicitly select the declaration kind. Dotted module names are exact logical names, not nested modules or filesystem paths.
- Prefer `import namespace foo as f from pkg org.foo.bar;` or `import module foo as f from pkg org.foo.bar;` when qualified access to the named declaration is sufficient. Wildcard views expose visible exported members, not private implementation details.
- Reject unaliased wildcard imports, including `import * from pkg org.foo.bar;` and `import foo.* from pkg org.foo.bar;`. No implicit injection into lexical scope. Reject conflicting local aliases; no silent shadowing or kind fallback.

## Identity and execution

Resolve the package using the canonical dependency graph and enforce all visibility and re-export rules. Wildcards cannot expose private declarations, bypass dependency authorization, or recursively expose non-exported dependencies. Preserve canonical declaration/type identity across explicit and wildcard imports. Aliases are compile-time qualified bindings, not runtime package objects. Importing a wildcard does not by itself require copying instructions, emitting unreachable code, allocating a runtime object or initializing every module; preserve existing initialization and side-effect contracts. All execution remains AOT.

## Qualification

Test whole-package alias, selective namespace/module alias, explicit-kind disambiguation, exact dotted names, private-member rejection, unaliased wildcard rejection, alias collisions, non-exported dependencies, canonical identity across import forms, and incremental invalidation when public export surfaces change. Test that unused imports introduce no additional runtime initialization beyond existing language contracts. Audit existing grammar and member access conventions before implementation; qualify all Tier-1 backends. Related conformance issue atto-lang/atto-platform-conformance#2430.
