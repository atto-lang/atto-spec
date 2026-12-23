# By-value / by-reference terminology — decision record

Status: **Draft proposal; NOT_EXECUTED.** Decision record only. No new
grammar, keyword, type constructor, or formal mode is introduced.
Grounds: `language/implicit-argument-borrow-v1.md`,
`spec/04-ownership-and-memory.md`, `spec/16-lexical-and-grammar-reference.md`,
`spec/23-keyword-taxonomy-and-highlighting.md`, and companion draft PR
#1012 (call-site-only `copy!`). No grammar, formatter, or typing change
is proposed; this record only names the existing distinction.

## Question

Does Atto need a by-value / by-reference distinction in the Go sense —
e.g. a `ValueOf<T>` type, an `nptr` / non-pointer keyword, or `&`
notation — to pass an actual value instead of a pointer to a value?

## Decision: no. The distinction already exists, in ownership terms.

| Other languages' term | Atto equivalent | Where it is decided |
| --- | --- | --- |
| Pass by value (Go, C) | Primitive / proven inline value-copy scalars (`int`, `bool`, `float`, …) | Implicit; physical ABI passing is not ownership |
| Borrowed reference (closest analogue; **not** Go/C pass-by-reference) | Default nonprimitive formal: a scoped, non-owning **loan**, not a pointer | Callee declares `Foo f`; caller may omit `borrow!` |
| Mutable by-reference / `inout` | `mut Foo f` / `mut! Foo f` / `borrow! mut Foo f` — exclusive mutable loan | Callee declares `mut`; caller requests with `mut` / `borrow! mut` |
| Move / transfer | `take! Foo f` formal + `take! owner` at the call site (`move!` is a synonym of `take!`) | Both sides, explicitly |
| Independent shallow copy | `copy! owner` at the call site | Caller only; callee formal stays a loan |
| Independent deep copy | `copy!! owner` at the call site | Caller only; callee formal stays a loan |
| Shared ownership | `share! owner` | Caller only, with a sharing proof |
| Consuming conversion | `freeze! take! owner`, `pin! take! owner` | Caller only; separate consuming contracts |
| Reassign the parameter | `rebind` + `set f <- e;` | Callee-local binding only; never caller write-back |

Key points:

- The default nonprimitive formal is **not a pointer**. It is a
  scoped loan with provenance, exclusivity, and NLL lifetime checks.
  There is no address-of and no dereference; the loan is retained
  only for the call and may not escape, be returned as owned, or be
  retained beyond the caller's loan scope.
- The caller decides the *action* at the call site
  (`mut`, `borrow!`, `take!`, `copy!`, `copy!!`, `share!`); the callee
  declares the *authority* in the formal. A caller marker cannot
  upgrade a read-only formal, and an explicit `borrow!` cannot repair
  a missing lifetime proof.
- `mut` governs writes through the referent; `rebind` governs
  reassignment of the local binding. Neither implies the other, and
  neither writes back to the caller.
- `copy!` / `copy!!` are call-site operators only — see
  `proposals/copy-call-site-only-v1.md`. There is no `copy!` formal.

## Rejected alternatives

- **`ValueOf<T>`** — a type constructor duplicating `copy!` / `take!` /
  `borrow!`. No evidence has been offered that it would not create a
  second ABI and overload identity for what is already a call-site
  ownership action, or invite `ValueOf<T>` to owned-`T` erasure that
  grants drop/move authority (the same risk `Borrow<T>` is explicitly
  barred from). The burden of proof is on the proposal, not on this
  record.
- **`nptr` / non-pointer keyword** — redundant. The default is already
  a non-pointer loan, and primitives are already by-value. A keyword
  would have to be redefined for every ownership mode (`nptr mut`?
  `nptr take!`?) without adding a proof obligation.
- **`&` / `*` notation** — explicitly forbidden by `spec/16` and
  `spec/23`. Pointer capabilities, where admitted, use the separate
  `Pointer<T>` profile with its own authority, lifetime, and
  retirement rules; they are not a by-reference spelling for ordinary
  formals. Legacy `rt borrow` / `rt take` / `rt share` / `rt copy`
  spellings are migration aliases with identical typed events, not
  by-reference syntax.

## Qualification

No implementation work is implied by this record. Backends claiming
the borrow-default profile must already pass the qualification table
in `language/implicit-argument-borrow-v1.md` (read-only formal write
rejection, exclusive-loan guest write, caller reuse after a shared
call, `mut` required for writes). Any future proposal to add a
by-value/by-reference keyword must first show a use case that cannot
be expressed with `mut` / `take!` / `copy!` / `copy!!` / `share!` /
`rebind`, and must reconcile with this record.

Exact-diff reconciliation and executable qualification outstanding.
NOT_EXECUTED. AI attribution: Muse Glimmer 1.5 (local).
