# Package names v1

**Status: TARGET, 2026-12-31.** This document says how the name of an Atto package is written, who a name belongs to, and how every tool splits it. [Package dependencies v1](package-dependencies-v1.md) says where names are used, and [package sources and authority v1](package-sources-and-authority-v1.md#3-who-may-publish) says how an owner proves a name. NOT_EXECUTED: no compiler implements it yet.

## 1. Three kinds of owner

| Name | The owner is | How to tell |
| --- | --- | --- |
| `org.foo.abc.xyz` | Whoever proved the domain foo.org | No `@`, and at least four parts |
| `@foo.abc.xyz` | github.com/foo | `@`, and exactly three parts |
| `@com.gitlab.foo.abc.xyz` | gitlab.com/foo | `@`, then a code host from [section 3](#3-code-hosts), then three parts |

- **The last two parts are always the project and the package. Everything before them is the owner.** So a name splits in one way, without a lookup.
- The `@` says that an account at a code host owns the name. A name without `@` belongs to a domain.
- **The `@` is part of the name.** Manifests, locks, the registry, addresses and messages never drop it or add it. The [npm form](#5-other-spellings) is the only exception.
- A domain is written backwards, as in Java: foo.org is `org.foo`, and foo.co.uk is `uk.co.foo`.
- Only the domain that someone can register is an owner. `eng.foo.org` is not a separate owner. Its packages are published under `org.foo`.

## 2. Parts

- Parts are joined by dots. A slash starts a [subpath](package-dependencies-v1.md#6-from-package-to-file).
- A project, a package and an account match `[a-z0-9][a-z0-9_-]{0,63}`.
- A part of a domain matches `[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?`, so it has no underscore. The first part, which is the domain's ending, does not consist of digits only.
- An international domain is written in its `xn--` form, and tools show it that way. Letters that only look alike then cannot be confused.
- A name has at most 214 characters, the limit of npm.
- Upper case is an error, so names cannot differ only by case.
- Two names that differ only by `-` and `_` cannot both be registered.

## 3. Code hosts

| Host | Prefix |
| --- | --- |
| gitlab.com | `com.gitlab` |
| bitbucket.org | `org.bitbucket` |
| github.com | `com.github` |

- An account at GitHub is written `@foo`. `@com.github.foo` is only for an account whose name is a domain ending, such as github.com/dev, because `@dev.abc.xyz` would look like the domain ending `dev`. The registry refuses `@com.github` for every other account.
- **No domain proof gives a name under these prefixes.** `com.gitlab.foo.abc.xyz` without `@` is an error in every tool, and so is `com.gitlab.abc.xyz`.
- `org.codeberg` and `co.huggingface` are kept for later. Until this table lists them, names under them are errors with and without `@`.
- Adding a host is a change to this table and to the cases in section 6.

## 4. In source code

```atto
import x from pkg org.foo.abc.xyz;
import x from pkg @foo.abc.xyz;
import x from pkg '@com.gitlab.foo.abc.xyz';
```

- Every name may be quoted. A quoted and an unquoted name mean the same.
- A name may be written without quotes when each part is an identifier. A part with a hyphen, with a digit in front, or that is a reserved word needs quotes around the whole name: `pkg 'org.my-site.abc.xyz'`.
- A subpath and a component in [single quotes](package-dependencies-v1.md#1-the-table) need quotes around the whole source.
- Spaces and comments inside an unquoted name are errors.
- An unquoted name with fewer parts is an error. `pkg org.foo.bar` has three parts and no `@`, so it is neither a domain's package nor an account's.
- The library units `std.http` or `core.math` are imported without `pkg` and are not package names.
- A formatter keeps the form that the author chose.

## 5. Other spellings

| Where | `org.foo.abc.xyz` | `@foo.abc.xyz` | `@com.gitlab.foo.abc.xyz` |
| --- | --- | --- | --- |
| npm | `@org.foo/abc.xyz` | `@foo/abc.xyz` | `@com.gitlab.foo/abc.xyz` |
| [Dependency folder](dependency-folder-v1.md) | `org.foo/abc/xyz` | `foo/abc/xyz` | `@com.gitlab.foo/abc/xyz` |

- npm writes `@` in front of every scope, so in an npm name it says nothing about the owner. A name without a scope would not work, because anyone can register `org.foo.abc.xyz` on npm.
- An npm scope with a dot is a code host's when section 3 lists its prefix, and otherwise a domain's. So the npm form can be turned back into the name.
- An account has no dot in its name, so the folder `foo` can never be a domain's folder.

## 6. Errors and cases

An error is `E_PACKAGE_MANIFEST` in a manifest and a syntax error in an import. These two messages are recommended, because the mistakes are likely:

| Written | Message |
| --- | --- |
| `@org.foo.abc.xyz` | Drop the `@`: `org.foo` is a domain |
| `com.gitlab.foo.abc.xyz` | Add `@`: `com.gitlab.foo` is an account at gitlab.com |

[conformance/package-names-v1.json](../conformance/package-names-v1.json) holds the names that every tool must accept, with their parts and other spellings, and the names it must refuse. `tests/package-names.test.mjs` runs them through a reference model.
