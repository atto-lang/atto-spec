# Decision 2026-12-31 — Grammar gaps found by the atto-poc corpus

**Status:** TARGET from 2026-12-31. Grammar-only change under the
[grammar tip sync](2026-12-26-grammar-tip-sync.md) rule that the grammar must
not lag the spec. No backend has been verified against it.

## How the gaps were found

`tools/grammar-recognizer.mjs` was run over every top-level declaration in the
101 tracked `.atto` / `.ores` files of the eight most recently updated atto-poc
repositories (999 declarations, 242 rejected). Each rejection was checked
against the spec. Thirteen were forms that a spec document already defines but the
grammar did not derive. They are fixed here. The rest are errors in those
repositories, or forms that no spec document defines yet; they are not added.

## Rule

1. **A `define … const` declaration ends with its semicolon, and its
   initializer is an expression root.** `const_decl` had no statement
   semicolon, so `define pub const MAX: int = 1000;` was rejected. Its
   initializer is now `initializer`, so the bare explicit call
   `define const C = add::curry $, $;` is accepted as the
   [explicit invocation](../language/explicit-invocation-v1.md) document
   requires of an initializer.
2. **The direct arm `is Type as binding ->` names no binding kind**, as
   [ready-or-future v1](../language/ready-or-future-v1.md) makes canonical.
   After `on`, the capture still names its kind
   ([type tests](../language/type-tests-casts-and-using-v1.md)):
   `on is T as val x` is accepted and `on is T as x` stays rejected.
   This is about `is` type tests. The alias of an enum variant has no kind,
   because it is always a read-only view: `on Run { job_id } as r`
   ([typed enum patterns](../spec/27-typed-enum-pattern-aliases.md)).
3. **A project path segment may be a reserved word.** A path names files and
   folders: `import ids from +src/durable/ids;`
   ([static imports v2](../language/static-imports-v2.md)).
4. **An attribute argument may be a reserved word**, as in
   `#![deny(unsafe)]`
   ([annotations and attributes](../language/unified-annotations-attributes-v1.md)).
5. **A Pattern value is an expression**: `regex! digits`, `on 5`, `is int` and
   `implements Foo`, as in `const Pattern p = regex! digits;`
   ([regex patterns](../language/regex-bang-patterns-v1.md),
   [first-class pattern values](../language/first-class-pattern-values-v1.md)).
6. **A written receiver may be named `self` or `this`**:
   `name_of_mtd(mut self)(int foo) -> void { }` and
   `name_of_mtd(mut this)(int foo) -> void { }`, the forms of the
   [method receiver decision](2026-12-31-method-receivers-and-field-writes.md).

7. **`borrow!` is a reserved compound word**, like `take!`, so the call-site
   operator in `consume(borrow! value)` is one token
   ([call-site ownership](2026-12-31-ownership-operators-call-site-only.md)).
   It stays rejected in a parameter.

8. **`drop! x;` ends with its semicolon**, which `drop_stmt` lacked
   ([drop and cleanup ordering](2026-12-22-drop-cleanup-ordering.md)).
9. **Strings take escapes.** A backslash escapes the next character, as
   [chapter 16](../spec/16-lexical-and-grammar-reference.md) lists:
   `"a \"b\" c"`. The grammar and the recognizer both ended a string at the
   first `"`.
10. **`assert.true(c)` and `assert.false(c)`** name members of the standard
    [assert module](../language/standard-assert-module-v1.md), so `true` and
    `false` may follow a `.`. They stay reserved everywhere else.

11. **Parametric bundles and inference binders**, from a review of
    [parametric bundles](../language/parametric-bundles-inference-v1.md),
    which the orleans corpus needs for `Tuple<infer T>`. A bundle is a
    compile-time map of named formals, `type T = <type=int, size=5>;`, derived
    with `type X = T with {size=6};` and parameterized as
    `type Fixed<E, const N> = <type=E, size=N>;`. A type argument may bind by
    inference: `Array<infer X from T>`, `Array<infer X>`,
    `Array<type=infer E, size=infer N>`. `X.type` and `X.size` project a
    bundle formal.
12. **Literals specialized by a bundle**: `[1, 2, 3] with {type=int, size=3}`,
    `[...] with T`, `[...] as T`, `[...] as <type=int, size=3>`, `T[1, 2, 3]`,
    `Array<T>[1, 2, 3]`, and the seeded refinement `[...] with {size=infer}`.
    This `with {k=v}` is a compile-time clause; runtime copy-update keeps
    `with {f: v}`.
13. **Contextual nominal construction** (owner-approved in the same document):
    `make {x: 10}` constructs a value and `new {x: 10}` a reference of the
    unique expected nominal owner; `make Particle {...}` and
    `new Widget {...}` name the owner.

The same document's candidate extensions are not added: the spelling
`infer X extends T`, the initializer binder `x = infer literal`, bundle
composition (`Array<Element, Shape>` of bundles) and `params_of(...)`.

## Recognizer

`tools/grammar-recognizer.mjs` skipped block comments with a non-nesting
pattern, so `/* a /* b */ c */` ended at the first `*/`. It now nests them and
rejects a 129th level and an unterminated comment, as
[chapter 16](../spec/16-lexical-and-grammar-reference.md) requires.

## Not added

These forms appear in the corpus but no spec document defines them, so they
stay rejected until one does:

- `super(...)` calls in constructors. The spec builds `Error` subclasses with
  fields and `new Foo()`
  ([return-first callables](../language/return-first-and-begin-callables-v1.md)).
- `const T f;` class fields without an initializer. A class `const` field is
  compile-time evaluable and takes `= e`
  ([class field defaults v2](../language/class-field-binding-defaults-v2.md)).
- `using x` as a call argument, `std.a.b` builtin imports, `is T as _`, and
  const expressions in expression-position generic arguments, such as
  `Array<bool, W * W>.filled(false)`.

## Conformance

[`conformance/grammar-corpus-gaps-v1.json`](../conformance/grammar-corpus-gaps-v1.json)
cases GCG-01 to GCG-13, one per rule. `tests/grammar-acceptance.test.mjs` checks
each rule's accepted and rejected examples against the grammar. They are not
compiler evidence; each case stays `NOT_EXECUTED` until a backend parses it
with recorded evidence.
