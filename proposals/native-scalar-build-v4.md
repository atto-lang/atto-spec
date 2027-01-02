# Compiled scalar packages and build receipts

**PROPOSED.** Qualification target for the native SC-01 pilot in
[atto-source.rs #2640](https://github.com/atto-lang/atto-source.rs/pull/2640)
and [atto-index.rs #265](https://github.com/atto-lang/atto-index.rs/pull/265).
This is a build protocol under [native module interfaces](native-module-interfaces-v1.md).
It changes no grammar, formatter behavior, default compiler mode or ratified
[header name](../language/header-ratification-v1.md). It leaves the
[semantic interface decision](../decisions/2027-01-01-attoi-contents.md) intact.
A compiler can qualify the pilot without reading any .attoi file.

## Scope and resolution

A producer declares a module. The driver supplies its provider and dotted
package identity. A client supplies a qualified import.

```atto
import module common.math as m from pkg '@acme.math.base';
pub fnc main(): int { return m.bump(41); }
```

In this profile, plain `pkg` and `pkg:zed` resolve to provider `zed`.
Other selectors retain their explicit provider. No fallback search is allowed.
The key is (provider, package, declared module), and at most one artifact may
bind each key per build. The target must also match. Versions and publisher
policy live in the driver's trusted selection. An alias is local. An edge to
one module never puts a transitive dependency in scope.

A pilot build has one entry and 1–16 modules, supplied in dependency order
for local libraries. All dependencies must be present and reachable from the
entry. Independent siblings may share a provider. Reject duplicate identities,
cycles, missing pins, unused modules and unsupported targets. Only baseline
native Linux AOT with static object linking is in scope.

## Contract v4

The transport name is `*.contract.json`. The envelope has a maximum of
512 KiB. Encode UTF-8 JSON without a BOM, trailing LF or insignificant
whitespace. Sort object keys in ascending ASCII order at each depth.
The only accepted projection has these fields.

| Field | Constraint |
| --- | --- |
| format | `atto-native-contract-v4` |
| profile | `sc01-declared-checked-i64` |
| native | The declared SC-01 v3 header object with provider, package, module, target, ABI, ordered exports and optional ordered dependency pins |
| semantics | One member per exported function with all parameter and result contracts |
| linkage | Target-default calling convention, baseline CPU and the same member set with i64 argument and result types, symbols and ABI digests |

The v3 ABI string is
`atto-sc01-v3:baseline:checked-i64-by-value:sync:nonblocking:noheap:may-trap`.
Export names are unique and sorted. A module exports 1–128 functions with
0–16 parameters each. All parameters and results are checked signed
64-bit integers passed by value. The caller acquires no loan, disposer or
callback obligation. Execution is synchronous and nonblocking. Arithmetic
may trap. Heap allocation, unwinding across the ABI, actor state, cancellation
points, borrowing, nonempty lifetime relations, callbacks and generics have
no admitted representation here. Missing fields cannot stand for those facts.
Reject incompatible effects before linking. Additional declaration kinds
require a separately reviewed profile with explicit lowering and ABI tests.

The native record determines every other field. A reader reconstructs
the compact legacy v3 bytes in field order `abi, target, provider, package,
module, requires, exports`, omitting an empty requires list. The reader
regenerates the v4 projection and requires exact byte equality. Reject
unknown versions, duplicate fields, alternate encodings or altered claims.

For the pair pin, let H be lowercase hexadecimal SHA-256. Hash the ASCII
concatenation of `atto-native-pair-v1:`, H(legacy bytes), `:` and H(object).
This retains the pin of the same legacy release. Compare to an independent
trusted value. The envelope cannot establish publisher identity or prove
that arbitrary machine code obeys the contract. Frozen Zed archives retain
their existing member names, archive checks and publisher verification.
No cache hit may bypass that admission.

## Change propagation

For each local unit, check the current source, resolve each checked MIR call
to a concrete declaration, and retain only used import relocations. Record
calls by canonical module and export, including calls in helpers, locals
and arguments. Keep a separate set of direct pins for the complete link.
A binary with no available call inventory has unknown internal calls.

| Change | Required work |
| --- | --- |
| Same compiler, source, target and consumed facts | Eligible to reuse the verified object |
| Provider body only | Rebuild provider, refresh affected pins transitively and relink |
| Unused export changes | Revalidate imports and preserve compatible caller objects |
| Consumed semantic change | Recheck the caller, reject invalid source and regenerate valid affected code |
| Consumed symbol or ABI change | Regenerate affected relocations or reject the build |
| Compiler, source, target or code generation profile changes | Invalidate corresponding object eligibility |
| Embedded bodies, generics, layouts or unknown dependency kinds | Reject in this profile |

The closure pins must propagate even where the public declaration stops
changing. A wrapper can therefore reuse its object and acquire a new pin.
Always link the admitted current objects. A receipt from a prior executable
cannot authorize live replacement.

## Publication and qualification

Publish `atto-scalar-build-v1` only after successful linking in a new build
directory. Include the compiler and program digests, each unit's object
digest, its direct pins and its actual action. For local units include source
and compilation-input digests and resolved calls. Libraries also carry their
pair pins and declaration reports. The owner retains the exact receipt
digest outside the cache. Reject altered receipts and object bytes. A failed
build leaves the last complete generation available. Crash durability after
power loss requires stronger storage guarantees and is outside this pilot.

For each backend, independently test a cold build, warm build, producer
source deletion, an unused export edit, a changed called signature, a
failed build followed by recovery, a diamond with two aliases and a clean
rebuild of the edited inputs. Compare observable results and diagnostics.
Within deterministic configurations also compare produced objects.
Require independent regeneration of the declared symbols and digests.
Track Java, .NET, LLVM and Cranelift separately. A successful host codec
does not qualify guest execution or cross-backend binary compatibility.
