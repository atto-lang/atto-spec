# Decision 2026-12-31 — Import from files inside a package, from namespaces across packages

**Status:** Normative from 2026-12-31. The rule in the first section is the
language owner's direction. Its details under "Details" and "Selecting from
another package" were chosen to complete it, and the owner can change them. No
compiler implements all of it. The nominal compilers of Cranelift and LLVM import
`module`, `class`, `struct`, `interface`, `enum`, `actor`, `type` and `fnc` this way
(atto-source.cranelift #1287, atto-source.llvm #2834). Both
also have `pub[pkg]` and `export pub name;` on a separate line (atto-source.cranelift
#1317 and #1321, atto-source.llvm #2853). Both import whole
published namespaces (#1337 and #2906) and `const` (#1353 and #2926). Neither has `import trait` yet.

## Rule

1. **Inside a package**, an import may name a specific file. It may select a
   module declared without `pub`.
2. **Across packages**, an import names a package and selects from its published
   namespaces, never from a file. Every kind works this way: `module`, `class`,
   `trait`, `interface`, `actor`, `enum`, `fnc`, `const` and `type`.
3. A declaration in the default namespace is selected by its name, and one in a
   named namespace by the namespace and its name, as in `ns1.foo`.
4. Another package cannot reach a declaration without `pub`.

```atto
// src/arena.atto
define module arena as
  pub fnc remaining(int used, int capacity): int { return capacity - align(used); }
  fnc align(int used): int { return used; }
end

// src/main.atto, same package
import module arena from "./arena.atto";   // accepted
pub fnc main(): int { return arena.remaining(2, 44); }
```

## Which keyword to use

These meanings are already defined; the owner's direction is to use them. They
apply to declarations in a file and to the members of a module.

| Written | Who can use it |
| --- | --- |
| `internal` | At the top level of a file: that file only |
| Nothing | Its own module or class. At the top level of a file: every file of the same namespace ([decision](2026-12-31-same-namespace-access.md)) |
| `pub[pkg]` | Every file of the same package |
| `pub` | Other packages too, when its namespace is published |

The one exception is the module declaration itself: rule 1 lets files of the
package import a plain `define module`.

- `export pub name;` and `export pub[pkg] name;` say the same on a separate line
  at the top level of the file ([declarative exports](../language/declarative-exports.md)).
- `external fnc` declares a function that is implemented outside Atto. It does
  not make anything visible to other files or packages
  ([linkage and visibility](../language/visibility-linkage-and-final-v1.md)).

So a helper that only the package needs is written like this:

```atto
define module arena as
  pub[pkg] fnc align(int used): int { return used; }
end
```

## Details

- `define module m` and `define pub[pkg] module m` mean the same thing: visible
  to the files of the package.
- "Its own package" means the authenticated package identity of both files. An
  equal namespace name in another package does not count. A quoted `./`, `../` or
  `+` path cannot leave its package, so such an import always qualifies.
- Importing a plain module does not open its members. In the first example,
  `arena.align` has no keyword, so it is an error in `main.atto`.
- The unit files of `core`, `alloc` and `std` form one package for this rule, so
  they may import each other by selector. Programs reach a unit through its
  registered selector, as [core/alloc/std libraries v1](../language/core-alloc-std-libraries-v1.md)
  already says. This is why those files need no `pub` on the module.

## Selecting from another package

```atto
import module foo from pkg '@acme.demo.tools';          // default namespace
import module ns1.foo from pkg '@acme.demo.tools';      // namespace ns1
import module ns1.foo as foo from pkg '@acme.demo.tools';
import class ns1.Client from pkg '@acme.demo.tools';
import trait ns1.Readable from pkg '@acme.demo.tools';
```

- The namespace must be published in the package manifest. For the default
  namespace that means a [`default` entry](../language/default-namespace-and-reexports-v1.md#3-declaring-the-default-namespace).
- A name without a prefix never searches named namespaces. If only `ns1` has a
  `foo`, `import module foo` fails, and the message should name `ns1.foo`.
- Local names follow the existing rules. A module binds its whole path, so a call
  is `ns1.foo.run()` ([dotted module names](2026-12-31-dotted-module-names.md)).
  Other kinds bind the last part, here `Client` and `Readable`
  ([unified static imports v1](../language/unified-static-imports-v1.md)). `as`
  binds only the alias.
- `ns1.foo` always means one module, because names in a namespace are unique (below).
- An exported subpath such as `pkg '@acme.demo.tools/public/router'` names a
  published namespace, not a file, and stays valid.

`import foo.* as f from pkg '...'` in
[import selectors v1](../language/import-selectors-v1.md#1-aliased-wildcards)
reaches the public members of a namespace through the required alias. Nothing
enters the file's own scope.

## One name, one module

A namespace holds at most one module of a given name. Two files of a package that
both define `foo` in `ns1` are a duplicate declaration, and the package is
rejected.

This holds for the full name, which is the namespace followed by the module name.
Module `foo` in `ns1` and a [dotted module](2026-12-31-dotted-module-names.md)
`ns1.foo` in the default namespace have the same full name, so they are
duplicates too. Another package may have its own `ns1.foo`.

## Backends

A compiler that refuses every module without `pub` must accept it when both
files are in one package, and must keep refusing it from another package.

## Conformance obligations

- Accept a plain module imported by a relative path and by a `+` path in one package.
- Reject the same module imported through `pkg` from another package.
- Reject a call to a member without a keyword in both cases. Accept a `pub[pkg]`
  member in the same package and reject it from another package.
- Accept `import module foo` for the default namespace and `import module ns1.foo`
  for `ns1`, and reach the right module when both exist.
- Do the same for a class and a trait.
- Reject `import module foo` when only `ns1` has it, and reject a package in which
  two modules have the same full name.

Host-only models are not guest evidence.
