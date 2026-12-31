# Ownership operators are call-site only

Date: 2026-12-31. Status: **owner decision; TARGET, backends NOT_EXECUTED**.
Settles rule R3 of the
[grammar tip sync](2026-12-26-grammar-tip-sync.md) and supersedes every
earlier passage that puts an ownership operator in a declaration.

## Rule

1. `borrow!`, `take!`, `share!` and `copy!` are written at **call sites
   only**. None of them may appear in a function, method, constructor,
   closure, interface or callable-type signature. The same holds for their
   spellings `borrow! mut`, `move!` and `copy!!`.
2. `mut`, `rebind` and `byval` are the modifiers a parameter may carry.
3. A parameter that can receive ownership is marked `mut`, `rebind` or
   `rebind mut`. The caller transfers with `take!`; the declaration does not
   repeat it.
4. `byval` asks for passing by value instead of by pointer. It says nothing
   about ownership.

```atto
fnc inspect(T value)              // inspect(value) or inspect(borrow! value)
fnc consume(rebind T value)       // consume(take! value)
fnc consume(mut T value)          // consume(take! value)
fnc consume(rebind mut T value)   // consume(take! value)
```

The three `consume` lines are alternatives, not overloads.

To lend a value to a `mut` parameter, write `consume(borrow! value)`. `mut` is not
a call-site operator: reject `consume(mut value)` with
`E_CALLSITE_MUT_REQUIRES_BORROW`. See
[call sites](../language/implicit-argument-borrow-v1.md).

| Parameter | Write through it | Reassign it with `set` | Accepts `take!` |
| --- | --- | --- | --- |
| `T x` | no | no | no |
| `mut T x` | yes | no | yes |
| `rebind T x` | no | yes | yes |
| `rebind mut T x` | yes | yes | yes |

## Migration

| Old declaration | New declaration |
| --- | --- |
| `borrow! T x` | `T x` |
| `borrow! mut T x` | `mut T x` |
| `take! T x`, `move! T x` | `rebind T x`; `mut T x` or `rebind mut T x` if the body writes through it |
| `share! T x` | `Shared<T> x` |
| `copy! T x`, `copy!! T x` | `T x`; the caller writes the copy |

The name-first forms change the same way: `x: take! T` becomes
`rebind x: T`. Call sites do not change.

## What backends must do

- Reject an ownership operator in a signature before emitting an artifact,
  and name the replacement from the table above.
- Reject `take!` passed to a plain `T x` parameter.
- After `take!`, treat the caller's binding as moved. The callee owns the
  value and must return it, store it, transfer it or clean it up exactly once
  on every exit.
- A `mut` or `rebind` parameter that is lent a value holds only a loan. If
  the body keeps, returns or moves the incoming value, reject a call that
  lends it. The marker alone never turns a loan into ownership.
- Record the parameter's modifiers in exported signature metadata, so that a
  separately compiled caller gets the same answer.

## Open

A declaration without a body (interface method, foreign function, callable
type) does not show whether a `mut` or `rebind` parameter keeps the value, so
a caller cannot tell from it whether lending is enough. Until this is decided,
a backend must reject a call it cannot prove.

## Conformance

GTS-06 in `conformance/grammar-tip-sync-v1.json` is now a required negative
case. Recorded evidence from compilers that accepted the old declarations
stays valid for the revisions it names; it is not evidence for this rule.
