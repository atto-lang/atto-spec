# Foreign package module imports

Proposed normative refinement to local-import-boundaries.md.

`import module bar.foo from pkg org.baz.bar;` resolves the exact declared module name `bar.foo` in the canonical resolved package `org.baz.bar`. The package and module names are independent. No automatic prefixing, stripping, filesystem translation, parent module requirement, nesting, or prefix-based visibility is permitted. A package may define `storage`, `utilities.parser`, and `bar.foo` independently. The resolver selects the declared locked dependency before the compiler looks up the exact module and checks visibility.

Canonical module identity includes resolved package identity and full declared module name. Equal module names in distinct packages are distinct; repeated imports of the same canonical module do not duplicate types or static state. Local binding collisions require explicit disambiguation. Proposed alias syntax (subject to existing grammar audit): `import module parser as bar_parser from pkg org.baz.bar;`. Aliasing changes only the local binding, not canonical identity.

Explicit declaration-kind imports must resolve only that kind; namespace, class, struct, trait and interface imports retain their distinct semantics. No fallback to another kind or package. Preserve std/pkg separation and AOT compilation.

Acceptance: exact dotted and single-segment module imports; unrelated package/module prefixes; absent parent module; same module name in two packages; alias collision handling; reject missing exact module, private module, implicit prefix stripping, filesystem traversal and wrong declaration kind. Qualify all Tier-1 compilers and incremental dependency tracking. Alias grammar and binding conventions must be reconciled with existing specification before implementation.
