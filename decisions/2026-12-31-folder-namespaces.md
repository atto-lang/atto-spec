# Decision 2026-12-31 — Files share the namespace of their folder by default

**Status:** Normative from 2026-12-31. The rule is the language owner's direction.
The details were chosen to complete it, and the owner can change them.
The nominal compilers of Cranelift (atto-source.cranelift #1242, #1268, #1283, #1287,
#1311) and LLVM (atto-source.llvm #2834) implement it.

## Rule

1. `use folder namespace;` puts a file in the namespace of its folder. **A file
   without a header means the same.**
2. The namespace is named after the folder path, with dots: files in `net/http`
   are in `net.http`. A child folder has a child namespace.
3. A folder name may contain dots. The folder `net.http` also gives `net.http`.
4. A namespace cannot hold two modules, or two classes, of one name.
5. Other packages can import from a folder namespace only if `.atto.pkg.toml`
   names it.

Files in different folders can therefore use the same names without a clash, and
no header is needed for that.

```toml
# .atto.pkg.toml
[namespaces]
"net.http" = "net/http/"      # the folder's namespace.atto
```

```atto
// net/http/namespace.atto has no header, so it is in net.http
define pub module client as
  pub fnc port(): int { return 80; }
end

// another package
import module net.http.client from pkg '@acme.demo.tools';
pub fnc main(): int { return net.http.client.port(); }
```

This replaces the rule of [package manifests and namespace scopes v3](../language/package-manifests-and-namespace-scopes-v3.md)
that a file without a header has a scope of its own.

## Details

- **One name is one namespace.** The header only computes a name, so files in
  `net/http`, files in a folder called `net.http` and files that say
  `use namespace net.http;` all share one namespace.
- **A child is separate.** `net.http` does not see `net` without an import, and
  `net` does not contain the names of `net.http`.
- The path starts at the package root, so `src/net` is `src.net`. The manifest key
  is what other packages write and may be shorter: `"net" = "src/net/"`.
- A `-` in a folder name is written `_`, as in the package name. A name that is
  still not valid needs an explicit `use namespace ...;`.
- Files in the package's top folder are in its default namespace.
- The file listed as `default` in the manifest is in the default namespace when it
  has no header, whatever its folder.
- A file outside every package is a package of its own, so loose programs in one
  folder never clash.

## Which header to choose

| Header | Shares names with |
| --- | --- |
| None, or `use folder namespace;` | Files of this folder |
| `use namespace a.b;` | Files of that namespace, in any folder |
| `use default namespace;` | Files of the package's default namespace, in any folder |
| `use file namespace;` | Nothing else |

Two programs with a `main` in one folder of a package now clash. Give each a folder,
or start each with `use file namespace;`.

## What files of one namespace share

They see each other's top-level declarations without an import, except those marked
`internal` ([decision](2026-12-31-same-namespace-access.md)).

## Cost

A shared namespace is checked as one unit. When a file's public interface changes,
or a file is added to a folder, the other files of that folder are checked again.
A change inside a function body still affects only its own file. Packages with very
large folders lose some incremental speed; `use file namespace;` avoids that.

## Conformance obligations

- Accept `foo` in `net/http` and `foo` in `net/ftp`, and reach each from another file.
- Reject two modules, or two classes, called `foo` in files of one folder that
  have no header, and accept them when one file says `use file namespace;`.
- Treat folder `net/http`, folder `net.http` and `use namespace net.http;` as one
  namespace.
- Accept an import from a folder namespace of another package when the manifest
  names it, and reject it otherwise.

Host-only models are not guest evidence.
