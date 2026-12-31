# Decision 2026-12-31 — Dotted module names

**Status:** Normative from 2026-12-31. Rules 1 and 2 are owner direction (alex).
Rules 3 to 7 were proposed by Claude and merged at the owner's direction.
Extends section 4 of
[import selectors v1](../language/import-selectors-v1.md).

## Rule

1. **A module name may have dots**, as in Java packages:
   `define module foo.bar.baz`.
2. **Both body forms are legal** for every module, dotted or not:

   ```atto
   define module foo.bar.baz as
     pub fnc one() -> int { return 1; }
   end

   define module foo.bar.baz {
     pub fnc one() -> int { return 1; }
   }
   ```

   The closer must match the opener.
3. **One flat name.** `foo.bar.baz` is not nested in `foo.bar`. No prefix has
   to exist, and a prefix gives no visibility and no implicit import.
   `foo`, `foo.bar` and `foo.bar.baz` may all exist in one package.
4. **Use.** `import module foo.bar.baz from "./baz.atto";` binds the whole
   name, so members are `foo.bar.baz.one()`. There is no implicit short name.
   `import module foo.bar.baz as baz from "./baz.atto";` binds only `baz`.
   When several bound names match, the longest one that is followed by a
   member wins.
5. **Ambiguity is an error.** If a function uses the path `foo.bar.baz.one()`
   and also has a local, parameter or field named `foo`, the compiler reports
   `E_MODULE_PATH_AMBIGUOUS`. A function that does not use the path may still
   name something `foo`. A template interpolation `${...}` is part of
   the function around it, for this rule and for rule 4.
6. **At most eight components**, the same limit as other qualified names.
7. **Unchanged.** `export pub module A.B;` stays rejected by
   [namespaced exports v1](../language/namespaced-exports-v1.md). Write
   `define pub module a.b` instead.
