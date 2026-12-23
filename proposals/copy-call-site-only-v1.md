# Call-site-only `copy!` / `copy!!` — no copy formals

Status: **Draft proposal; NOT_EXECUTED.** Ratifies and clarifies existing
contracts in `language/implicit-argument-borrow-v1.md`,
`language/callable-invocation-intrinsics-v1.md`,
`language/copyable-ownership-v1.md`, `spec/04-ownership-and-memory.md` and
`spec/16-lexical-and-grammar-reference.md`. No new grammar, keyword, or
formal mode is introduced.

## Decision

`copy!` and `copy!!` are **call-site unary operators only**. They are never
formal (parameter) qualifiers.

```atto
// REJECTED — not grammar. There is no `copy!` formal.
fnc process(copy! Point p) { }

// Call-site only. Both spellings are identical:
process(copy! p);
process.call(copy! p);
```

The formal modes remain the exhaustive set already specified:

| Formal | Meaning |
| --- | --- |
| `Foo f` | Read-only scoped loan (default for nonprimitive formals) |
| `mut Foo f` / `borrow! mut Foo f` | Exclusive mutable loan |
| `borrow! Foo f` | Read-only scoped loan (explicit spelling) |
| `take! Foo f` | Consuming formal; ownership transfers at entry |
| `Borrow<T> f` | Read-only, lifetime-constrained loan spelling |
| `rebind` (with `mut`) | Local binding may be reassigned with `set f <- e;`; grants no referent or caller write-back authority |

`rebind` is a binding permission, not an ownership mode, and does not
create a by-value formal.

## Call-site semantics

`process(copy! p)` / `process.call(copy! p)`:

1. Evaluate `p` exactly once.
2. Make a fresh **shallow** root (`copy!`) or a fresh **deep graph**
   (`copy!!`), subject to the `Copyable` / `DeepCopyable` witnesses.
3. Lend that temporary root to the callee as an ordinary non-owning
   formal. The caller keeps its owner, unchanged.
4. The callee may not retain, escape, return, drop, or transfer the
   temporary. Nested references in a shallow copy may remain aliased
   only where proven transitively read-only.
5. A backend may physically pass a pointer to the *new* root, but the
   logical owner and lifetime stay separate from the original.

`copy!` / `copy!!` at the call site therefore do **not** transfer
ownership to the callee, and do not mean "duplicate the pointer".

## `take!` formals do not accept bare copies (phase 1)

An explicitly consuming `take! T` formal does not accept bare
`copy! foo` or `copy!! foo` rvalues. Bind a named owner first, then
transfer it:

```atto
val clone = copy!! p;
consume(take! clone);   // matching `take! T` formal
```

`consume(copy! p)` and `consume(take! (copy! p))` are rejected in
phase 1: the grammar admits only named live owning places as `take!`
operands. This is intentional and must not be "fixed" by silently
interpreting a copy as a borrow or a transfer.

## Qualification

Positive and negative fixtures, executed as compiled guests on at
least two backends, for both `process(copy! p)` and
`process.call(copy! p)`:

- Caller owner still live and unchanged after the call; callee
  observed the fresh root.
- `copy!` formal declaration rejected with a semantic diagnostic
  (a bare parser error is not sufficient evidence).
- Bare `copy!` / `copy!!` rvalue passed to a `take!` formal rejected;
  named-owner-then-`take!` accepted.
- Callee attempting to escape, return, or retain the temporary
  rejected.
- Shallow copy with unproved mutable aliasing rejected; deep copy
  preserves internal alias/cycle topology.

Exact-diff reconciliation and executable qualification outstanding.
NOT_EXECUTED. AI attribution: Muse Glimmer 1.5 (local).
