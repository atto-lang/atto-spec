# Decision 2026-12-26 — Field writes name their receiver

**Status:** Normative from 2026-12-26 (owner direction). Refines the
`set place <- expression` reassignment rule in
[`spec/27-optional-and-named-arguments.md`](../spec/27-optional-and-named-arguments.md)
for fields of classes, structs and state containers.

## Rule

1. **A field write always names its receiver.** Assigning a field is written
   `set self.f <- v` (or `set obj.f <- v`, `set obj.f.g <- v`). The update
   forms follow the same rule: `set self.f += v`, `set self.f++`,
   `set ++self.f`.
2. **A bare name in write position is never a field.** `set f <- v` and the
   legacy `f = v` target only a lexical binding: a local, a parameter or a
   capture. If no such binding exists and `f` is a field of the current
   receiver, the program is rejected with `E_FIELD_WRITE_REQUIRES_SELF`, and
   the diagnostic suggests `set self.f <- ...`. A bare write can therefore never
   silently land on a field, or on a local that happens to shadow one.
3. **`set` grants no extra authority.** `set self.f <- v` checks the same
   field visibility, binding mutability (`let` versus fixed fields) and
   referent mutability (`let mut` for nested writes) as `self.f = v`. A field
   arrow is simple checked reassignment, not a transfer.
4. **Actor state is outside this rule.** Which actor fields may be written
   directly, and which only inside `handle_state(critical-write |s| -> { ... })`,
   is decided by [method receivers and field writes](2026-12-31-method-receivers-and-field-writes.md).
   Where a direct write is allowed, it names its receiver as rule 1 says.

## Open question: unqualified field reads (not decided here)

Proposed, pending owner confirmation: inside an instance method, a bare `f` in
**read** position resolves to a lexical binding first, then to a field of
`self`, as in Java. This mirrors the existing lookup order for unqualified
calls in [`language/implicit-receiver-qualified-calls-v1.md`](../language/implicit-receiver-qualified-calls-v1.md).
A name that is both a field and a module, class or function in scope would be
ambiguous and must be written `self.f` (or qualified). The Java backend does not
resolve bare field reads today (`unknown name 'f'`).

## What backends must do

- Accept `set <receiver>.<field>[.<field>...] <- v` and the `+=`, `-=`, `*=`,
  `/=`, `++` and `--` forms, with the checks in rule 3.
- Reject a bare-name write to a field with `E_FIELD_WRITE_REQUIRES_SELF`
  before emitting an artifact.

## Conformance

Obligations: [`conformance/field-writes-name-receiver-v1.json`](../conformance/field-writes-name-receiver-v1.json).
Negative cases: `field-write-bare-set` and `field-write-bare-assign` in
[`conformance/negative/`](../conformance/negative/). A positive case earns
PASS only with guest execution on at least two independent backends.

Implementation in progress:
`atto-lang/atto-source.java` branch `feat/set-arrow-field-targets-20261226`
(Java backend only).

The two negative cases are not in `conformance/negative/manifest.json` yet, because
each listed case needs recorded results from four backends.
