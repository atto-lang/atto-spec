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
| 2026-12-26 | [Field writes name their receiver](2026-12-26-field-writes-name-receiver.md) | — |
| 2026-12-31 | [Execution modes per backend](2026-12-31-backend-execution-modes.md) | — |
| 2026-12-31 | [Method receivers and field writes](2026-12-31-method-receivers-and-field-writes.md) | — |
| 2026-12-31 | [Ownership operators are call-site only](2026-12-31-ownership-operators-call-site-only.md) | R3 of the grammar tip sync |
| 2026-12-31 | [Dotted module names](2026-12-31-dotted-module-names.md) | — |
| 2026-12-31 | [Equality: `eq` for values, `==` for identity on reference types](2026-12-31-equality.md) | S-56 (operator meaning) |
| 2026-12-31 | [Function type spellings, and `async fnc` means `susp fnc`](2026-12-31-function-types-and-async.md) | chapter 21, item 2 |
| 2026-12-31 | [`int / int` gives a `double`](2026-12-31-int-division.md) | S-25 (supersedes the 2026-12-22 division rule) |

Every decision states: the rule, what backends must do, what must be
rejected, and the conformance obligations that prove it. Host-only
models are not guest evidence.
