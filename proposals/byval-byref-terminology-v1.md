# Parameter passing and a candidate direct ABI constraint

**Draft decision for AttoLang. Guest and ABI qualification NOT_EXECUTED.**
Keep ordinary calls unchanged. Defer reserving any keyword. The only
candidate below is a contextual `byval` for a checked ABI boundary.

## What does the callee need?

For synchronous functions and methods, use the
[borrow-default profile](../language/implicit-argument-borrow-v1.md).
Primitive value scalars already pass by value. An ordinary nonprimitive
parameter borrows the argument. The caller may omit `borrow!` on a read.
Adding `byref` to say the same thing would give one loan two names
without providing a new guarantee.

For a writable, copyable Point with an integer field x, consider these
independent calls starting with x equal to 4.

```atto
fnc read_x(Point p): int { return p.x; }
fnc increment(mut Point p): void { set p.x += 1; }
```

| Call | Observable result |
| --- | --- |
| `read_x(p)` or `read_x(borrow! p)` | Returns 4. The caller retains p. |
| `read_x(copy! p)` | Returns 4 from a loan of a fresh shallow root. |
| `increment(mut p)` | The caller observes 5 in the original Point. |
| `increment(p)` | Reject for missing explicit mutable access. |
| `val q = copy! p;` then `increment(mut q)` | q.x becomes 5 and p.x stays 4. |

`mut` permits writes through the current binding. `rebind` permits
replacing that local binding with `set p <- replacement;`. Combined as
`rebind mut Point p`, a write before replacement affects the incoming
Point. A later write through a distinct replacement affects that replacement.
The caller's variable still names the original. An unused `rebind` requires
no extra reference cell.

Ordinary processing needs no ownership annotation in the signature.
The caller chooses a compatible action under the
[ownership vocabulary](../language/ownership-vocabulary-v1.md).
As in [draft #1012](https://github.com/atto-lang/atto-spec/pull/1012),
`copy!` and `copy!!` are expressions, never formal modifiers. A shallow
copy may retain permitted nested aliases. A deep copy requires its own
proof. Neither implies a particular machine calling convention.
`take!` still requires a consuming contract in the current profile.
`share!` requires compatible shared ownership and cannot confer exclusive
access. No caller action upgrades a read-only declaration.

## When would byval add a guarantee?

A [reference-free Struct](../language/primitive-object-storage-java-llvm-v1.md)
can travel in registers while the checker still enforces a loan.
Conversely, a copied aggregate can travel via the address of the copy.
Ordinary code needs neither a guarantee about the address nor a promise
about the register count.

Consider a binding to a native routine whose published ABI takes two
coordinate components directly. A compiler upgrade that substitutes a
pointer to a temporary could break separately compiled callers even if
all inlined tests pass. A checked declaration can make this mismatch a
compile-time error. If the existing foreign signature already enforces
that exact layout, use it alone.

### Candidate for an opt-in ABI profile

```atto
fnc read_x(byval Point p): int { return p.x; }
```

This is an alternative declaration of the example above. Enable it only
if a named target profile demonstrates a boundary that needs this check.

1. Recognize one contextual `byval` before a named type-first formal
   on a synchronous function or explicit method parameter. Preserve
   identifiers named `byval`. Allow `rebind byval Point p` in a body.
   Preserve the marker on formatting. No receiver, variadic, asynchronous
   or unresolved generic form is admitted in this first profile.
2. Admit only a proven fixed-layout, reference-free, identity-free,
   trivially copyable aggregate with no drop obligations. Keep its
   ordinary read loan, argument order, lifetime and alias checks.
   Reject address-dependent uses and escaping views of local materializations.
   Reject `byval mut`, including qualifier aliases, because a private
   value cannot generally preserve caller-visible writes. No copy-back.
3. At the declared boundary the target ABI must carry the aggregate
   components directly in registers or by value in argument stack slots.
   Passing an address to caller storage or a temporary fails this check.
   Internal spills, local materialization and inlining remain legal.
   A backend IR attribute alone cannot establish the machine ABI.
4. Preserve the constraint and target layout in exported metadata and
   check both ends, including indirect calls and overrides. Reject a
   mismatch before linking. Changing the constraint requires ABI review.
   It creates neither a new Point type nor an overload discriminator.
   Reject unsupported targets and invalid combinations before emission.
   Never silently fall back to indirect passing.

No `byref` counterpart is proposed. An ABI requiring an actual pointer
needs an independently checked pointer contract. Ordinary borrowing
provides no stable address guarantee. Keep `ValueOf<T>`, `nptr`, `&`
and `*` out of parameter-mode syntax.

## Evidence required before adoption

- Run the table for both functions and methods. Check that a read-only
  writer fails even when uncalled. Exercise both paths of conditional
  rebinding and verify which object each write reaches.
- Compare ordinary and direct calls with a later argument that tries to
  mutate the loaned Point. Both must reject the conflict even when the
  first argument has already been loaded into registers.
- For the candidate, compile caller and callee separately without inlining.
  Check both directions against an independent native fixture using
  distinct coordinate values. Inspect the actual call boundary and verify
  field order, widths and locations against the named target ABI.
- Require negative controls for an indirect-only aggregate, a reference
  field, a mutable loan, a borrowed result into temporary storage, duplicate
  markers, an unsupported target and conflicting imported metadata.
  Record the diagnostic stage and absence of a runnable artifact.

Until a concrete target needs this additional check and passes those
controls, retain the existing grammar and compiler-selected representation.
