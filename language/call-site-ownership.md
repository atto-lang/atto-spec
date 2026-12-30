# Ownership operators at call sites

This is the canonical target for Atto source. It supersedes the parameter and argument spellings in [implicit argument borrowing](implicit-argument-borrow-v1.md) and the [ownership vocabulary](ownership-vocabulary-v1.md). Existing implementations may need a versioned compatibility mode. Selecting the canonical grammar must never fall back to a legacy grammar on error.

## Parameter permissions

| Declaration | Write through the incoming reference | Reassign the local name |
| --- | --- | --- |
| `T x` | No | No |
| `mut T x` | Yes | No |
| `rebind T x` | No | Yes |
| `rebind mut T x` | Yes | Yes |

These are independent permissions. `mut` requires an exclusive loan for a borrowed reference. It does not make immutable fields writable. `rebind` is local to a named parameter with a body and cannot write back to the caller. It contributes no overload, interface or ABI distinction. Copy scalars retain their value semantics. Receiver permissions such as `mut self` remain explicit where required.

Reject `borrow!`, `take!`, `share!` and `copy!` in formal parameters before emission, including type-first and name-first declarations, functions, methods, constructors, interfaces and anonymous callables. The same rule applies to operator aliases and deep-copy spellings. Report the offending operator. Never silently drop an ownership action during migration.

## Calls

```atto
fnc inspect(Box box): int { return box.value; }
fnc clear(mut Box box): void {
  set box.value <- 0;
  return;
}
fnc increment(rebind int n): int {
  set n <- n + 1;
  return n;
}
```

| Argument | Required behavior |
| --- | --- |
| `inspect(box)` or `inspect(borrow! box)` | Loan the value for reading. The owner remains usable. |
| `clear(borrow! box)` | The resolved `mut` parameter requires exclusive access. Reject overlapping access. |
| `consume(take! box)` | Transfer a live owner to a verified consuming operation. Invalidate the old owner. |
| `publish(share! box)` | Apply the checked sharing operation. Verify the resulting sharing contract. |
| `inspect(copy! box)` | Require a proven copy operation. Preserve the original. |

An argument cannot use `mut` or `rebind` as a call modifier. Local declarations and expression operations outside parameter lists keep their existing rules. Determine loan direction from the resolved parameter before evaluating the argument. Preserve source order and evaluate each argument once.

A plain parameter alone grants no permission to retain, move or drop the incoming value. A transfer requires a separately verified ownership contract at the destination. If a backend only represents consumption with a legacy consuming formal, reject the unsupported canonical transfer until it has a checked representation. Never infer consumption from a parameter's mutability or treat a transfer as a loan. A borrowed callback cannot keep an exchange across suspension.

## Qualification

Check each invalid spelling against a valid declaration with the same shape. A generic parse failure on an unsupported class or import provides no evidence for the operator rule. Test caller reuse after borrowing, overlapping loans, use after transfer, reassignment of fixed names and attempts to mutate through read-only parameters. Report syntax admission, ownership checking and guest execution separately.
