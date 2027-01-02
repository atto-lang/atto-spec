# Implicit argument borrowing v1 — ownership-safe call sugar

Status: **Design target with bounded Rust/browser compiler evidence, not general language certification** (2026-11-19).
Scope: AttoLang `.atto` function, class-method and actor-method *argument* ownership semantics. This proposal is source-breaking for existing implicitly consuming class formals; do not enable globally before a compatibility audit and executable compiler conformance.

## Motivation and default

The intended AttoLang language default is a scoped read-only borrow for every ordinary nonprimitive argument to fnc and mtd. Versioned opt-in modes are migration mechanisms for existing compiler implementations, not the intended permanent language default. Unmigrated implementations must explicitly reject unsupported ownership semantics under the new profile rather than silently consume the argument. Primitive value scalars remain by-value; explicit consuming formals and `take!` calls are separate. The [Pointer<T> receiver and argument contract](pointer-explicit-methods-v2.md#borrow-by-default-for-all-function-and-method-boundaries) applies this same rule to pointer capabilities, with distinct mutating and consuming receiver effects.


A nonprimitive reference-backed argument should not require redundant `borrow!` at every ordinary synchronous call site or `Borrow<T>` in every formal declaration. **The omission changes syntax only, never the borrow-checker proof obligations.**

```atto
define class Foo as
  pub let int value = 1;
end

fnc inspect(Foo f): int { return f.value; }
pub fnc main(): int {
  val foo = new Foo();
  val n = inspect(foo);         // implicit shared loan, owner remains valid
  val m = inspect(borrow! foo); // explicit spelling, same rights and lifetime
  return n + m;
}
```

By default, an ordinary nonprimitive formal `Foo f` is a *non-owning* parameter. It is **not** an implicit move, clone, `share!`, deep copy or cross-actor transport permit. For primitive/value-copy scalars (e.g. `int`, `bool`, `float`), preserve value passing. Nonprimitive collections, aggregates, generics and opaque types follow the same target intent only after their representation and provenance are proven; unsupported targets reject instead of falling back to an owned handle.

For nonprimitive reference-backed formals, `Foo f` declares a readonly call-scoped loan and `mut Foo f` a writable one. Ownership operators are written at call sites only: reject `borrow!`, `take!`, `share!` and `copy!` in any signature ([decision, 2026-12-31](../decisions/2026-12-31-ownership-operators-call-site-only.md)). Forwarding an existing readonly or exclusive incoming loan to a compatible readonly formal with a bare named argument is a checked reborrow, not a move or a new owner. Explicit `borrow! f` has the same semantics; no implicit escalation to a mutable destination. See [BAE-FWD-v1](borrow-argument-elision-v1.md#bae-fwd-v1-frame-free-forwarding-without-inlining) for independently gated physical reference-move elision. This forwarding rule is separate from the opt-in migration of previously owned plain formals.

An explicit `Borrow<Foo>` formal remains legal as a readonly, lifetime-constrained spelling; it must not become a separate ABI that permits weaker checks. Explicit `borrow! foo` remains useful to disambiguate intent and make a loan boundary visible. The formatter does **not** have to insert it at unambiguous call sites.

## Mutable calls without hidden aliasing

```atto
fnc adjust(mut Foo f): void { set f.value <- f.value + 1; return; }
pub fnc main(): int {
  val mut Foo foo = new Foo();
  adjust(borrow! foo); // exclusive temporary loan
  // adjust(foo);   // E_BORROW_MUT_REQUIRED, no emitted guest
  return foo.value;
}
```

**Owner direction, 2026-12-14 (strict target):** a plain `Foo f` formal is readonly, even if its body attempts to write. The compiler must reject the declaration before artifact emission; inferring transitive effects validates the declared authority, never upgrades it. `mut Foo f` is required for writes through the incoming reference, including indirectly resolved calls. Exported signatures, interfaces, overrides, FFI contracts and AOT metadata preserve this mode; unknown effects must be rejected, not assumed readonly. Explicitly versioned historical inferred-writer profiles may remain for migration only.

**Call sites (2026-12-30).** Write `borrow! place` for a temporary loan. Resolve the callable and argument positions before choosing the mode. A readonly formal receives a read loan. A declared writable formal requires a writable place and exclusive access. An owned place passed to such a formal requires explicit `borrow!`. Reject a readonly alias, frozen referent or overlapping loan. Evaluate each argument once in source order. Keep the loan live through later arguments, the call and exceptional cleanup. A writable loan cannot cross suspension or escape without a separate lifetime proof.

### Declaration qualifiers and call arguments

Keep `mut` and its contextual alias `mut!` on declarations. They do not prefix call arguments. Reject `adjust(mut foo)` and `adjust(mut! foo)` with `E_CALLSITE_MUT_REQUIRES_BORROW`. A lexical `val writer = borrow! mut foo;` still names an exclusive loan. Earlier argument spellings belong to historical profiles. Use `take! foo` at consuming parameters. `share!` and `copy!` require their own proofs and never grant a writable loan.

## Qualification: distinguish declarations, calls and compatibility profiles

In the strict borrow-default target, even an uncalled writer with a plain or explicitly readonly formal is invalid. A call-site loan cannot upgrade a readonly signature. Historical inferred-writer receipts remain scoped to their original profile; they are not evidence of the strict target. No implicit conversion between owned, shared and loan modes is permitted.

During migration, record the selected source dialect, effective ownership profile, exact compiler revision and source digest. Legacy owned-formal semantics are not evidence of borrow-default support; selecting the new profile may not silently fall back to the legacy one. Where inference or lowering is unsupported, record a blocked capability rather than a passing compiler receipt. Do not change a historical rejection fixture or its expected diagnostic without identifying the profile it tested and preserving the historical result.

The executable qualification minimum for a compiler claiming this profile is:

| Case | Expected outcome |
| --- | --- |
| Explicit read-only formal attempts a field write | Semantic ownership rejection, no emitted artifact |
| Explicit exclusive loan writes a field | Actual guest observes the write, owner remains live |
| Shared read call, then caller reads same owner | Actual guest observes both reads |
| Plain formal writes, even if uncalled or called with `borrow!` | Semantic ownership rejection, no emitted artifact |
| Explicit `mut Foo` writer called without mutable authority request | Semantic ownership rejection, no emitted artifact |
| Explicit `mut Foo` writer called with `borrow!` | Actual guest observes the write, owner remains live |
| Implicit read call, then caller reads same owner | Actual guest observes both reads |

Do not accept a parser error, reserved nominal collision, process crash, skipped guest or partial IR as an ownership rejection. Use a nonreserved nominal in test sources. Retain explicit ownership diagnostics and prove positive controls on the same pinned compiler tree. The shared corpus is proposed in [atto-platform-conformance#1268](https://github.com/atto-lang/atto-platform-conformance/pull/1268); it is a qualification target, not a claim that any backend has passed. This clarification does not enable a global profile switch or relax the existing lifetime and effect obligations.

## Explicit parameter rebinding v1

**Status: TARGET, opt-in borrow-default profile; guest execution unverified.** Parameter bindings are fixed by default in the borrow-default profile. A function or method implementation can opt an individual parameter into local assignment with the declaration modifier `rebind`. The operation is `set f <- expression;`, never `set f = expression;`, `rebind f = expression;` or bare `f = expression;`. `mut` governs writes through the binding. A `mut` or `rebind` parameter can receive ownership: the caller writes `take!`, and the declaration does not repeat it.

```atto
define class Foo as
  pub let int foo = 5;
end

fnc handle_foo(rebind mut Foo f): void {
  block {
    val z = borrow! mut f;
    z.foo = 8;
  }
  f.foo = 6;
  set f <- new Foo();
  f.foo = 9;
}

pub fnc main(): int {
  val mut Foo foo = new Foo();
  handle_foo(borrow! foo);
  return foo.foo; // 6
}
```

- **Syntax.** `rebind` is contextual in a named formal with a body. The canonical type-first form is `rebind mut Foo f`. The equivalent name-first form is `rebind f: mut Foo` where name-first formals are supported. A copied scalar can use `rebind int n`. Parse a single marker before the existing formal and preserve it through formatting. Existing identifiers spelled `rebind` remain valid. An implicit receiver has no parameter binding eligible for this modifier. A bodyless signature may carry it to say that the parameter accepts `take!`.
- **Call contract.** The call ABI, argument evaluation, parameter label, and entry ownership and access mode follow the ordinary formal rules. `rebind` does not participate in overload selection. Because it decides whether a caller may write `take!`, exported metadata records it, and an override or implementation must accept every transfer its interface accepts. Effects inferred from the body must remain within the declared incoming authority. A write proven to target only a locally owned replacement does not imply a write to that argument.
- **Assignment.** `set` resolves an existing binding and requires its rebinding permission; `let` creates a fresh shadowing binding under the ordinary lexical rules. `rebind` is not a statement and never grants write access to the referent. It lets the parameter receive ownership, but only a caller's `take!` grants it. `set!` remains subject to its separate language contract; this section does not define a second rebind operation. The binding keeps its declared type and access permissions. A scalar assignment replaces the local copy. A reference-backed binding may receive a compatible, lifetime-checked loan or an owned value under the usual ownership rules. In particular, `new Foo()` produces a locally owned replacement. Assigning a loan cannot promote the borrowed object to ownership. A formal explicitly typed `Borrow<T>` still accepts only values assignable to `Borrow<T>`. Reassigning any fixed parameter is a compile error, independent of field-write permission.
- **Loan checking.** Track the current value's origin, access and ownership across assignments and control-flow joins. A reassignment that invalidates a live loan or reborrow is illegal. A replacement loan must outlive its uses. A consuming use requires ownership on every reaching path. Borrowed results and captures use the actual current origin, so an owned replacement cannot escape as a borrow tied to the original argument. Existing cross-actor, suspension and cancellation checks apply to both the incoming value and the replacement.

### Borrowed-reference reuse and copy-on-rebind

For ordinary nonprimitive parameters the language default is borrowing; opt-in backend flags are migration mechanisms only. A call evaluates arguments once, establishes the same scoped loan as explicit borrowing, and may pass the existing reference/access path directly. Do not require a copied reference cell, additional pointer indirection, heap box, retain/release pair, or object copy merely to enter a callable. Primitive value-copy types retain value semantics.

`rebind` authorizes a callee-local independent binding, not caller write-back. A compiler may copy the reference word into independent local storage at entry if ABI or observability demands it, but should otherwise preserve the incoming SSA value and create a new SSA definition only at an executed `set`. A conditional set uses an SSA join or equivalent verified control flow. Rebind declared but never used must be eligible for the same lowering as a fixed parameter. Mandatory ABI register moves, spills, GC roots and lifetime guards are not forbidden. Never pass a mutable address of the caller's reference slot in place of the borrowed reference, or infer noalias/ownership merely from fixedness. No pointer-to-pointer source type is created. A stable incoming value and its provenance must survive until last use even if other code changes the caller's binding.

```atto
fnc void • example(rebind Person p, bool change) {
    stdio.out.write(p.name);
    if change {
        set p <- bob;
    }
    stdio.out.write(p.name);
}
```

Here `bob` denotes an in-scope lifetime-compatible Person. Both branches preserve the caller's binding. The target for every callable/backend is unchanged-input reuse, independently proven replacement authority, exactly-once RHS and cleanup, and no unnecessary reference copies. Compare fixed vs unused-rebind vs conditional-rebind optimized IR and allocation/retain evidence; do not claim a speedup against Java without matched measurement.

### Zero-GC lowering and cleanup

Evaluate the right-hand side once using normal checked assignment order. Keep the old binding in force until the right-hand side succeeds. On replacement, end access through the old binding, release its loan when permitted by liveness, or retire the previous value exactly once if the binding owned it. If evaluation fails, unwind using the current ownership state and ordinary temporary cleanup. A live owned replacement must be moved onward or cleaned up exactly once on normal exit, unwind, or supported cancellation. Releasing the incoming loan never destroys the caller's object.

Use compile-time ownership and drop facts where a path is known. At control-flow joins that need a runtime distinction, a frame-local drop flag or equivalent control flow is sufficient. The binding itself must introduce no heap box, reference-count operation, or tracing requirement. `new Foo()` retains its ordinary allocation semantics. On a [zero-GC target](../spec/24-aot-zero-gc-controlled-dynamism.md), admit this form only when allocation provenance and destruction or reclamation are proven under the target's ownership and region rules. A backend with unproven cleanup or lifetime tracking must reject the affected case before artifact emission.

### Conformance cases

- Compile and execute the example for both a free function and a method. Verify that the caller still holds the same object with field value `6` and that writing through the replacement affects only that replacement. Check scalar reassignment and type-first/name-first formatter round trips.
- Reject assignment to a formal without `rebind`, writes through a read-only current value, an invalidated live reborrow, a dangling replacement loan, consuming a borrowed value, and returning a replacement as a borrow tied to the incoming argument. Reject overloads distinguished only by `rebind`.
- Execute both arms of a borrowed/owned join, repeated replacement, RHS failure, and all admitted exits including unwind and cancellation. Instrument guest allocations and cleanup to verify that the original survives, owned replacements retire exactly once, and repeated calls reclaim their storage under the target's region rules. Inspect lowered IR for the absence of boxing, tracing and reference counting introduced by the rebinding operation. Run the same semantic cases across admitted backends and record compiler, target, exact revision, and executed results.

Rust separates reassignment of a local binding from writes through a mutable reference. Kotlin fixes parameter bindings while allowing mutable object fields to be updated. C# demonstrates local reassignment of a class-reference parameter to a newly constructed object. Swift removed its former `var` parameter after confusion with `inout` write-back. The Atto rule combines explicit local reassignment with checked ownership of the replacement. [Rust variables](https://doc.rust-lang.org/reference/variables.html), [Rust mutable references](https://doc.rust-lang.org/std/keyword.mut.html), [Kotlin functions](https://kotlinlang.org/docs/functions.html), [C# method parameters](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/keywords/method-parameters), [Swift Evolution SE-0003](https://github.com/swiftlang/swift-evolution/blob/main/proposals/0003-remove-var-parameters.md).

## Resolution, inferred loans and explicit ambiguity

1. Resolve receiver/callee, overload, generic instantiation, named-argument binding and checked parameter modes **before** selecting an ownership action. Prefer no ownership-sensitive overload selection: an owned vs borrowed variant with identical nominal signature must not silently dispatch differently.
2. Type-check and evaluate receiver and supplied arguments exactly once, in lexical source order. An implicit loan starts at its argument evaluation and remains active through subsequent argument evaluation and the synchronous call, ending no sooner than the callee's proven last use. Named labels, defaults, spreads and pipelines do not reorder effects or shorten loans.
3. Materialize borrow operations with the **same typed loan/provenance and CFG facts** as explicit `borrow!`: exact place/root, origin, allocation domain, exclusivity, lifetime and exceptional cleanup. Every use, move, mutation, reborrow and drop edge must be accounted for, including branches, exceptions, cancellation and closures. No `Borrow<T>` to owned-`T` erasure that grants drop/move authority.
4. Reject and require explicit ownership/lifetime clarification when provenance is ambiguous, e.g. unverified aliases, borrowed-return relationships, escaping references, temporary aggregate projections, multiple unresolved candidate owners, borrowed generic substitutions, FFI/dynamic calls or uncertain effect summaries. **An explicit `borrow!` documents intent but cannot bypass a missing proof.**
5. Loan checks must be at least as strong as the existing explicit-borrow checker: shared readers coexist, exclusive writers exclude all other access, owners cannot be moved while loaned, no dangling return/capture or unproven `await`/select/actor-boundary escape. Failure must happen before artifact emission.
6. A proven ordinary loan needs no heap allocation, deep copy, reference-count increase or new long-lived owner. Borrowed values have no destructor/drop/transfer authority. An explicitly rebindable formal may hold an independently owned replacement; an incoming loan never becomes owned.

## Explicit ownership actions remain explicit

| Expression | Required semantics |
| --- | --- |
| `inspect(foo)` | implicit read loan for a nonprimitive read-only parameter |
| `inspect(borrow! foo)` | explicit read loan, same proof and duration |
| `adjust(borrow! foo)` | explicit exclusive writable loan to a declared writable parameter |
| `adjust(mut foo)` | reject with `E_CALLSITE_MUT_REQUIRES_BORROW` |
| `consume(take! foo)` | intentional ownership transfer **only when the resolved formal is marked `mut` or `rebind`** |
| `consume(take! clone)` | explicit transfer of a named, independently owned value (e.g. `val clone = copy!! foo;`), requiring a `mut` or `rebind` formal |
| `retain(share! handle)` | explicit shared-owner handle duplication, not borrowed-object promotion |
| `share! foo` | explicit unique-to-readonly-shared conversion within verified domain, not ordinary call lowering |

For the borrow-by-default call profile, `inspect(copy! foo)` creates a
fresh *shallow* root and lends that temporary root to the non-owning callee.
`inspect(copy!! foo)` lends a fresh deep graph. Neither transfers ownership
to the ordinary callee, and neither means just duplicating the original
pointer. Only proven shareable nested references may remain aliased in the
shallow copy. The backend may physically pass a pointer to the *new* root,
but must keep the logical owner and lifetime separate from the original.

`take!` does not accept bare `copy! foo`
or `copy!! foo` rvalues in phase 1. Bind the copy to a live named owner
first, then invoke `consume(take! clone)`. This is intentional: the phase-1
grammar only admits named live owning places as take! operands. In particular,
`consume(copy!! foo)` must NOT be presented as a valid implicit owned
handoff. Borrowed temporaries cannot escape through a retained parameter,
return value, task, actor send, or deferred callback without a separately
verified lifetime/ownership transfer contract.

The compiler MUST NOT quietly interpret `take!`/ `copy!!` / `share!` as an implicit borrow to suppress a type error. Conversely, passing `foo` to an ordinary `Foo` formal MUST NOT consume it. A parameter that can receive
ownership is written `rebind Foo f`, `mut Foo f` or `rebind mut Foo f`
(type-first), or `rebind f: Foo` and `f: mut Foo` (name-first). A backend must never invent an
implicit transfer ABI or continue silently moving plain class parameters.

## Receiving ownership in class formals (versioned phase 1)

```atto
define class Foo as
  pub let int value = 42;
end

fnc identity(rebind Foo owned): Foo { return owned; }
fnc read_once(rebind owned: Foo): int { return owned.value; }

pub fnc main(): int {
  let foo = new Foo();
  let moved = identity(take! foo); // the caller transfers
  // identity(foo);               // E_OWNERSHIP
  // foo.value;                   // E_MOVED
  return read_once(take! moved);
}
```

When the caller writes `take!`, a `mut` or `rebind` formal is **owned**, and it
may consume, return, or otherwise transfer the class handle according to normal ownership/move rules. In contrast,
an unmarked `Foo f` is a read-only loan in the versioned borrow-default profile.
The call-site operator must have an attached `!`. `take ! foo`, taking a
scalar, taking a `Borrow<Foo>`, and unproven
class/actor/method/constructor transport are not valid in phase 1. If the body
keeps, returns or moves the value, a call that only lends it is rejected. No consuming contract can be reconstructed from runtime behavior.

To transfer, the caller **must** supply `take! live_owner`,
where the expression is a named live owning class place. Bare `foo`,
`borrow! foo`, `take! make()`, and a borrowed alias are invalid. The
typechecker must propagate the effect through the resolved signature,
type-check every argument in order, retain an earlier shared loan while later
arguments are checked, forbid transfer under a live loan, and enforce
use-after-move. Reversing a mixed `borrow/take` argument order must reject
the already-moved owner as well. Only the callee receiving the transferred
handle may assume ownership.

**Superseded syntax:** the two evidence paragraphs below record compilers that accepted `take!` in the declaration. The [2026-12-31 decision](../decisions/2026-12-31-ownership-operators-call-site-only.md) removes that form; the runs remain evidence only for the revisions they name.

**Implementation status (19 November 2026 UTC):** Both type-first `take! Foo owned` and name-first `owned: take! Foo` consuming **class** formals are implemented in the *bounded opt-in, synchronous top-level Rust/browser compiler* draft `atto-source.rs#346`, now at head `113c67300da901dd3654eb3da651ab90cb7df094`, full source tree `14ff215da67fa52db6a7c244a0693fc19d1b1462`. [Successful source-exact CI #44468194359](https://github.com/gha-indie-worker/atto-ci/actions/runs/44468194359) verifies that tree, pinned Rust tests, native and wasm32 compiler builds, **570 compiled guest assertions** and **522 native/wasm32 compiler-host comparisons**, zero failures (Java skipped). The suite includes name-first consuming-positive compiled guest, missing-transfer and duplicate-mode typed negatives, and five new whitespace/comment adjacency negative cases. The stacked mutable-loan compiler `atto-source.rs#347` at head `104c0bcd76163c127c06f93986708d28a3af70d3`, exact tree `0e79c4a974ca1c738c3bcf1367c2b4ca1de71d9c`, **also passed** [source-exact private CI #44468335941](https://github.com/gha-indie-worker/atto-ci/actions/runs/44468335941): **586 guest conformance assertions**, **538 native/wasm32 compiler comparisons**, zero failures, plus all four targeted BCV1 dual-compiler positive/negative checks. Independent review remains required for both compiler drafts.

**Lexical adjacency proof (bounded Rust/browser compiler):** The compiler now checks recorded lexical token line/column and emits `E_SYNTAX` before consuming a separated `take !` marker. Executed exact-head #346 native/Wasm tests reject spaces in both formal spellings and call arguments, newline-separated arguments, and comment-separated formals; these compile-fail fixtures emit no guest artifact. The grammar restriction is proven for this compiler subset, **not** for Java/LLVM/.NET/Forge or every syntax surface.

This specification does not assert general Java/LLVM/.NET/Forge parity or full lifetime inference. Compatibility requires the explicit versioned opt-in profile; source marker, CLI/package selection precedence, formatter policy and cross-module exported ownership metadata are not fully ratified. Legacy unversioned compilers must reject `take!` into a `mut` or `rebind` formal rather than silently interpreting them as legacy moves, until a reviewed source/module compatibility migration is approved.



## Lifetime inference and borrowed results

Ordinary nonprimitive `fnc inspect(Foo foo)` or `class M { read(Foo foo) }` inputs have an **inferred lifetime tied to the actual caller owner**, just as `Borrow<Foo>` would. The default hides *notation*, never lifetime constraints.

1. **Ordinary synchronous nonescaping call:** infer a short read loan for each argument. Track its origin, exclusivity, full argument-evaluation window, body last use, cleanup and NLL end. The incoming value remains tagged `borrowed` even after its active loan ends; expiry does not grant drop/move authority. Any replacement has separately tracked origin and ownership.
2. **Borrowed result, single input:** require return type `Borrow<Child>` (to distinguish from an owned `Child`). If every returned view is provably rooted in the sole borrowed parameter or method `self`, elide the result lifetime by associating it with that input. On return the *input's* loan survives as needed for all caller uses; callee's stack cannot be the owner. Strings and scalars are values, so a callable that declares `string` or `int` may return such a field directly ([decision](../decisions/2026-12-31-returning-fields-from-a-borrow.md)).
3. **Borrowed result, multiple inputs:** require an explicit owner-to-result lifetime relation when it cannot be independently and unambiguously proven from the exported signature. Canonical `lt! a` binder and `lt=a` named reference; `lifetime! a` is a source alias. Never accept Rust apostrophes or positional lifetime arguments. `Borrow<T>` remains available for such formal annotations.
4. **Stored/escaping borrows:** require a containing type/closure/task lifetime contract and a proven outlives relationship. Without it, return, field-store, callback capture, FFI export, `await`, actor messaging, or detached task escape rejects with no output artifact. `borrow!` cannot override this.
5. **Public signature metadata:** preserve the borrowed-formal mode, origin/region, mutable effects and quantified lifetime relationships across compilation units, virtual/interface dispatch, closed-world AOT and error/unwind paths. Unknown effects are not treated as read-only.

```atto
// A) Ordinary borrowed parameter: no Borrow<T> required.
fnc inspect(Foo foo): int { return foo.value; }

// B) Explicit borrowed result, but the lifetime is elided because there
//    is exactly one unambiguous origin: the borrowed Parent argument.
fnc get_child(Parent p): Borrow<Child> { return p.child; }

// C) Explicit source/result relationship where multiple roots exist.
fnc choose_left<lt! a, lt! b>(
  Borrow<Foo, lt=a> left,
  Borrow<Foo, lt=b> right
): Borrow<Foo, lt=a> { return left; }
```

The grammar **does not** introduce `Foo<lt=a>` for ordinary formals. `Borrow<Foo, lt=a>` is the accepted target for explicit lifetime-bearing parameter types. Neither target signature above is claimed to compile yet. Consult [current AttoLang specification and lifetime contracts](https://github.com/atto-lang/atto-spec) and the separate [fifteen-case conformance registry #74](https://github.com/atto-lang/atto-platform-conformance/pull/74).

## Scope, compatibility and staged implementation

This is a **breaking ownership default** for code that currently treats `fnc consume(Foo f)` as an owned/moving formal. Preserve old semantics only in an explicit versioned compatibility profile; no mixed silent behavior in one module. Compiler admission should (a) report unsafe ambiguous/legacy owned calls with a migration diagnostic, (b) require a `mut` or `rebind` formal plus `take!` at the site, and (c) reject unsupported positions rather than inferring ownership from the caller.

Implementation order:
- Reconcile draft Rust compiler class-call-loan PR #332 and lifetime PR #311; stop treating bare `Foo` top-level formals as owned once the versioned feature is enabled.
- Resolve direct `borrow! foo` arguments against declared formal modes; validate body/transitive-call effects against the declared ceiling; use deterministic E_BORROW / E_BORROW_MUT_REQUIRED / E_BORROW_AMBIGUOUS diagnostics, all with zero emitted guest.
- Preserve `Borrow<T>` surface for explicit read loans while fixing typed IR so argument and formal provenance cannot become an owned class handle; verify slots, drop glue and signatures.
- Prove methods, constructors, lambdas, generics, named arguments, suspend/actor boundaries and separate Java, LLVM, .NET NativeAOT, Forge and Wasm backends before calling this feature general.

**No general cross-backend, actor/async, package ABI or formatter certification is asserted here.** The bounded Rust/browser native-versus-wasm compiler evidence is linked above; language-wide conformance targets and execution receipts belong in `atto-platform-conformance`, with exact source/tree SHAs, executed positive/negative guests, no-artifact checks, and separate backend states.
