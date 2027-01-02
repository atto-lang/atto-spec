# Decision 2026-12-31 — Files of one namespace see each other's top-level declarations

**Status:** Normative from 2026-12-31. The language owner approved the rule. The
details were chosen to complete it, and the owner can change them.
Resolves S-72. The nominal compilers of Cranelift and LLVM implement it for
functions, classes, interfaces, enums, actors, error classes and type aliases
(atto-source.cranelift #1268, #1283; atto-source.llvm #2834), and Cranelift also for
modules (#1311).

## Rule

1. A top-level declaration without a visibility keyword can be used by every file
   of its namespace.
2. `internal` keeps a top-level declaration to its own file.
3. A member of a module or class without a keyword stays private to that module or
   class.

Files of one folder are in one namespace unless their headers say otherwise
([decision](2026-12-31-folder-namespaces.md)), so by default this means the files of
one folder.

```atto
// net/http/limits.atto
fnc max_header(): int { return 8192; }        // every file of net.http
internal fnc rounded(int n): int { return n; } // this file only

// net/http/reader.atto, same namespace, no import needed
pub fnc fits(int size): bool { return size <= max_header(); }
```

## Details

- **No import is needed**, because a namespace is one scope. An import from the
  file is also accepted.
- **Child folders are separate.** `net.http` and `net` do not see each other's
  declarations without an import.
- **`internal` applies to every kind** of top-level declaration. It cannot be
  combined with `pub`, `pub[pkg]` or `export`.
- **Names must be unique in the namespace.** Two functions of one name are accepted
  when their parameter types differ, as in a single file. An `internal` name does
  not clash with an `internal` name of another file. It does clash with a name that
  its own file can see from another file.
- A file with `use file namespace;` is alone in its scope. There, no keyword and
  `internal` mean the same.
- The order of files never matters.

## Cost

The declarations without a keyword are now part of what a file offers to its
namespace. Changing the signature of one means checking the other files of that
namespace again. Changing an `internal` declaration, or the body of a function,
does not.

## Conformance obligations

- Accept a function, class and module without a keyword, used from another file of
  the same folder, with and without an import.
- Reject the same use from a child folder, from the parent folder, and when either
  file says `use file namespace;`, if there is no import.
- Reject a use of an `internal` declaration from another file, also with an import.
- Accept an `internal fnc helper` in two files of one folder. Reject two functions
  `helper` with equal parameter types and no keyword.
- Reject a use of a module member without a keyword from outside its module.

Host-only models are not guest evidence.
