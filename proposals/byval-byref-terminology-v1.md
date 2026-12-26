# Parameter passing and a candidate direct ABI constraint

**Draft decision for AttoLang. Guest and ABI qualification NOT_EXECUTED.**
Keep ordinary calls unchanged. The proposed opt-in ABI profile adds only contextual `byval`.
It reserves no global keyword and adds no `byref` mode.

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

### Direct aggregate ABI v1

```atto
fnc read_x(byval Point p): int { return p.x; }
```

This replaces the example declaration above. The promise applies at the
declared machine call boundary. It gives the callee no new rights over p.
An ordinary call and an explicit read borrow have identical loan checks.
A call-site copy still lends its own temporary. A transfer or shared-owner
argument cannot satisfy this loan by silently discarding its ownership mode.

1. Recognize one contextual `byval` before a named type-first formal
   on a synchronous function or explicit method parameter. Recognize the
   marker only in a complete modifier, type and name sequence. Preserve identifiers named `byval`. The canonical form is
   `[rebind] byval [borrow!] T name`. Allow `rebind` only for a local
   parameter binding in a definition. An explicit read marker has the
   same signature as the implicit one. Reject reordered or conflicting
   modifiers, including consuming formals.
   Preserve the marker on formatting. Exclude receiver annotations,
   variadic and asynchronous calls, and unresolved generic layouts.
2. Admit only a proven fixed-layout, reference-free, identity-free,
   trivially copyable nonempty aggregate with no drop obligations.
   Verify every nested field after substitution. Exclude pointers,
   handles, interior mutability and unverified layouts. A shallow-copy
   witness alone is insufficient. Keep the ordinary read loan, argument order, lifetime and alias checks.
   Reject address-dependent uses and escaping views of local materializations.
   Reject `byval mut`, including qualifier aliases, because a private
   value cannot generally preserve caller-visible writes. No copy-back.
3. Classify the complete lowered signature, including receiver, hidden
   return storage, preceding arguments and the selected calling convention.
   Use the declared target layout and ABI version. Never infer the result
   from a size threshold, the host ABI or a type-only cache.
   At the declared boundary the target ABI must carry the aggregate
   components directly in registers or by value in argument stack slots.
   Passing an address to caller storage or a temporary fails this check.
   Internal spills, local materialization and inlining remain legal.
   Registers plus stack slots are legal if the ABI specifies that split.
   A backend IR attribute alone cannot establish the machine ABI.
   Do not change calling conventions, flatten a foreign signature or insert
   a pointer-taking adapter at the promised boundary to force success.
4. Preserve the constraint and target layout in exported metadata and
   check both ends, including indirect calls and overrides. Reject a
   mismatch before linking. Compare the mode, ABI, field offsets,
   widths, alignment and complete argument classification. For foreign
   imports require a trusted matching declaration. A symbol name alone
   cannot verify the remote implementation. Changing the constraint requires ABI review.
   It creates neither a new Point type nor an overload discriminator.
   Reject duplicate declarations differing only in this marker. Never erase
   it on conversion to a callable type that cannot carry its contract.
   Reject unsupported targets and invalid combinations before emission.
   Never silently fall back to indirect passing.

No `byref` counterpart is proposed. An ABI requiring an actual pointer
needs an independently checked pointer contract. Ordinary borrowing
provides no stable address guarantee. Keep `ValueOf<T>`, `nptr`, `&`
and `*` out of parameter-mode syntax.

## Native witness and decision table

Run [the host probe](byval-abi-witness-v1.sh) from the repository root
with `sh proposals/byval-abi-witness-v1.sh` on Linux x86-64 with GCC.
It separately compiles a C caller and assembly observers at the machine
boundary. Pair contains two unsigned 64-bit integers at offsets 0 and 8
with alignment 8. The following expectations concern this layout only.

| Complete input sequence | Observed entry locations | Proposed decision |
| --- | --- | --- |
| SysV AMD64, Pair | RDI and RSI | Accept direct |
| SysV AMD64, five unsigned 64-bit integers then Pair | Stack at entry RSP + 8 and + 16 | Accept direct |
| Microsoft x64 convention, Pair | RCX holds an address | Reject indirect |

The [Microsoft x64 calling convention](https://learn.microsoft.com/en-us/cpp/build/x64-calling-convention?view=msvc-170)
requires indirection for this aggregate. The probe uses GCC's `ms_abi`
on Linux. Success in the last row means the probe observed indirection.
An Atto compiler accepting that row under `byval` would fail qualification.
A host probe cannot establish Atto code generation or Windows execution.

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

A compiler claiming this profile must reject unsupported or unprovable
boundaries before code generation, even for unused or fully inlined calls.
Report the parameter, target, convention and failed requirement. A later
import conflict must prevent final linkage. Keep ordinary representation
selection unchanged outside the profile.
