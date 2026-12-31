# Decision 2026-12-31 — Package names say who owns them

**Status:** Normative target from 2026-12-31 (owner direction). The rules are in
[package names v1](../language/package-names-v1.md).

## Rule

1. A package of a proved domain is written without `@`: foo.org owns
   `org.foo.abc.xyz`. `import x from pkg org.foo.abc.xyz;` works without quotes.
2. `@foo.abc.xyz` belongs to github.com/foo. The `@` says that an account at a
   code host owns the name, not a domain.
3. Accounts at other code hosts carry the host's domain:
   `@com.gitlab.foo.abc.xyz`.
4. The last two parts are the project and the package. Everything before them is
   the owner, and the `@` is part of the name.
5. A name is claimed only with proof of its domain or account. This replaces
   "first come, first served" and "the proof is never part of the name".

## Effect

- `external_source` in `grammar/grammar.ebnf` also takes an unquoted
  `package_name`. It still accepts every form that it accepted before.
- A published `@org.project.package` keeps its name, its lock entries and its
  folder.
- The conformance obligation is
  [`conformance/package-names-v1.json`](../conformance/package-names-v1.json).
  Every tool that reads a package name runs these cases.
