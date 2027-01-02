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

## Declarations without a body

Owner decision, 2026-12-31. An interface method, foreign function or callable
type has no body that shows whether a parameter keeps its value. Its signature
alone decides:

| Parameter without a body | The caller may | An implementation may |
| --- | --- | --- |
| `T x` | only lend | only read it |
| `mut T x` | lend with `borrow!`, or transfer with `take!` | write through it, but not keep it |
| `rebind T x`, `rebind mut T x` | only transfer, with `take!` | keep the value or not |

```atto
define interface Sink as
  bump(mut Job job): void;       // sink.bump(borrow! a) or sink.bump(take! a)
  accept(rebind Job job): void;  // sink.accept(take! a) only
end
```

- Reject a call through the interface that lends to a `rebind` parameter with
  `E_OWNERSHIP`, also when every known implementation only reads the value.
- Reject an implementation that keeps a `mut T x` parameter where the
  implementation is declared, not at its callers.
- A call to a known class still follows that class's body, so it may lend to a
  `rebind` parameter that the body only reads.

The rule does not look at the implementations, because adding a class could then
break callers in other packages, and a separately compiled caller could not know
the answer.

## Backend status

As of 2026-12-31. All of these still accept `take! T x` in a signature, so that
libraries can move first. Rejecting it is the remaining step.

- Cranelift: atto-source.cranelift #1244 on `main`, and #1252 on
  `land/cranelift-demos-20261231`.
- LLVM: atto-source.llvm #2738, on `land/llvm-demos-20261231` and not yet on `main`.
- .NET: atto-source.net #1377, on `land/net-demos-20261231` and not yet on `main`.
- Rust: atto-source.rs #2478.
- Java: atto-source.java #4149, open.

## Conformance

GTS-06 in `conformance/grammar-tip-sync-v1.json` is now a required negative
case. Recorded evidence from compilers that accepted the old declarations
stays valid for the revisions it names; it is not evidence for this rule.
