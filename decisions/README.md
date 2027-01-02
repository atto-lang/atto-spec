# Language decisions

Dated, explicit decisions that close open questions in
[`spec/12-open-questions.md`](../spec/12-open-questions.md). A decision
here is normative from its date; it supersedes conflicting prose in
chapters and legacy repositories. Decisions are never edited in place —
a later decision supersedes an earlier one by reference.

| Date | Decision | Closes |
| --- | --- | --- |
| 2026-12-22 | [Arithmetic: checked per type](2026-12-22-arithmetic.md) | S-24, S-25 |
| 2026-12-22 | [Suspension semantics](2026-12-22-suspension.md) | S-13, S-17 |
| 2026-12-22 | [Actor-hop fences](2026-12-22-actor-hop-fences.md) | S-06, S-57 |
| 2026-12-22 | [Drop and cleanup ordering](2026-12-22-drop-cleanup-ordering.md) | S-27 (cleanup half) |
| 2026-12-22 | [Full-AOT, zero-GC invariant](2026-12-22-aot-zero-gc-invariant.md) | S-15 |
| 2026-12-26 | [Grammar tracks the spec tip](2026-12-26-grammar-tip-sync.md) | — |
| 2026-12-31 | [An actor may use a plain-data enum from its own file](2026-12-31-plain-data-enums-in-actors.md) | S-73 |
| 2026-12-31 | [Execution modes per backend](2026-12-31-backend-execution-modes.md) | — |
| 2026-12-31 | [Method receivers and field writes](2026-12-31-method-receivers-and-field-writes.md) | — |
| 2026-12-31 | [Ownership operators are call-site only](2026-12-31-ownership-operators-call-site-only.md) | R3 of the grammar tip sync |
| 2026-12-31 | [Dotted module names](2026-12-31-dotted-module-names.md) | — |
| 2026-12-31 | [Equality: `eq` for values, `==` for identity on reference types](2026-12-31-equality.md) | S-56 (operator meaning) |
| 2026-12-31 | [Function type spellings, and `async fnc` means `susp fnc`](2026-12-31-function-types-and-async.md) | chapter 21, item 2 |
| 2026-12-31 | [`int / int` gives a `double`](2026-12-31-int-division.md) | S-25 (supersedes the 2026-12-22 division rule) |
| 2026-12-31 | [`int`, `i64` and `int64` are the same type](2026-12-31-int-is-i64.md) | S-71 (64-bit signed part) |
| 2026-12-31 | [`/` on any two integers gives a `double`](2026-12-31-sized-integer-division.md) | S-71, S-74 |
| 2026-12-31 | [Import from files inside a package, from namespaces across packages](2026-12-31-module-import-visibility.md) | — |
| 2026-12-31 | [Files share the namespace of their folder by default](2026-12-31-folder-namespaces.md) | — |
| 2026-12-31 | [Files of one namespace see each other's top-level declarations](2026-12-31-same-namespace-access.md) | S-72 |
| 2026-12-31 | [`core` may borrow arrays](2026-12-31-core-borrowed-arrays.md) | — |
| 2026-12-31 | [Open surface forms](2026-12-31-open-surface-forms.md) | — |
| 2026-12-31 | [Grammar gaps found by the atto-poc corpus](2026-12-31-grammar-corpus-gaps.md) | — |
| 2026-12-31 | [`set a <- b` borrows, `set a <- take! b` moves](2026-12-31-arrow-borrows.md) | — |
| 2026-12-31 | [`T: Sendable` lets generic code start tasks](2026-12-31-sendable-bound.md) | — |
| 2026-12-31 | [`Future.settle` reports how one Future ended](2026-12-31-future-settle.md) | — |
| 2026-12-31 | [A worker function may capture copyable values only](2026-12-31-sendable-functions.md) | — |
| 2026-12-31 | [Old mail finishes on the old code in a hot upgrade](2026-12-31-upgrade-old-mail-finishes.md) | chapter 27, rule 19 (rejection to the sender) |
| 2026-12-31 | [Returning a field through a borrowed receiver](2026-12-31-returning-fields-from-a-borrow.md) | — |
| 2026-12-31 | [How a `double` prints, and `int` next to `double`](2026-12-31-double-text-and-mixing.md) | S-56 in part |
| 2027-01-01 | [What a lambda does with an object from outside](2027-01-01-objects-in-lambdas.md) | rule in [canonical lambdas](../language/canonical-lambdas-and-closures-v1.md#closures-ownership-actors) against implicit moves |
| 2027-01-01 | [A cancelled upgrade loses old mail only when it switches](2027-01-01-cancelled-upgrade-keeps-old-mail.md) | rule 4 of "Old mail finishes on the old code" (loss at the deadline) |
| 2027-01-01 | [An upgrade keeps the old state until the new code has proven itself](2027-01-01-upgrade-keeps-old-state.md) | CBC21, "Commit point" (the old state was not kept); chapter 18 (state only in a table outside the actor) |
| 2027-01-01 | [A failing child also stops the scope body](2027-01-01-scope-failure-stops-the-body.md) | — |
| 2027-01-01 | [std.async is written once, in atto-common-source](2027-01-01-std-async-is-shared-library-code.md) | — |
| 2027-01-01 | [Type arguments of a generic enum's variant](2027-01-01-generic-enum-variants.md) | — |
| 2027-01-01 | [`define type X = T`, and a bare `{x: int}` type is closed](2027-01-01-type-definitions-and-bare-shapes.md) | — |
| 2027-01-01 | [Batch receive and urgent mail](2027-01-01-batch-receive-and-urgent-mail.md) | S-77, S-78 |
| 2027-01-01 | [How the native actor image may grow](2027-01-01-actor-image-growth-rules.md) | — |
| 2027-01-01 | [What an `.attoi` file contains](2027-01-01-attoi-contents.md) | open point of the actor image decision |
| 2027-01-01 | [`with <...>` is the clause for compile-time arguments](2027-01-01-type-argument-clause.md) | rules 11 and 12 of the grammar corpus decision (spelling) |
| 2027-01-01 | [A message may hold an `ActorRef` of the same TenantVM](2027-01-01-actor-refs-in-tenant-messages.md) | S-76 |
| 2027-01-01 | [Socket reads and writes, and file changes, need `mut`](2027-01-01-socket-reads-need-mut.md) | — |
| 2027-01-01 | [`std.fs` and `std.http` work inside a TenantVM](2027-01-01-std-fs-and-http-in-tenants.md) | S-79 |
| 2027-01-01 | [An enum owns its fields, and may contain itself](2027-01-01-enums-own-their-fields.md) | — |
| 2027-01-01 | [Where a function value may be kept](2027-01-01-stored-function-values.md) | — |
| 2027-01-01 | [Actors declare their state in `state { }`](2027-01-01-actor-state-block.md) | — |
| 2027-01-01 | [A conversion between integer types is always written](2027-01-01-integer-conversions.md) | S-82 |
| 2027-01-01 | [A loop may move an outer object if it then leaves the loop](2027-01-01-move-and-leave-a-loop.md) | rule "repeated positions cannot move outer owner" in `language/ownership-lifetimes-v1.json` |
| 2027-01-01 | [An error from `finally` while another is on its way](2027-01-01-error-from-finally.md) | — |
| 2027-01-01 | [An actor may call the functions of its own file](2027-01-01-actors-call-functions-of-their-file.md) | — |
| 2027-01-02 | [One meaning for each word before `readch` and `writech`](2027-01-02-channel-words.md) | — |
| 2027-01-02 | [Calls and `new` inside `handle_state`](2027-01-02-calls-inside-handle-state.md) (proposed) | — |

Every decision states: the rule, what backends must do, what must be
rejected, and the conformance obligations that prove it. Host-only
models are not guest evidence.
