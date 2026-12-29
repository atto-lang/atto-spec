# UTF-8 StringBuilder v1

Draft library contract for [shared source #547](https://github.com/atto-lang/atto-common-source/pull/547)
and [guest fixtures #2475](https://github.com/atto-lang/atto-platform-conformance/pull/2475).
This proposal confers no compiler support or new language syntax.

## Storage and capabilities

An alloc-enabled profile may offer StringBuilder with a unique owned byte
region. A hosted buffer adapter is optional. Core provides scalar validation
and size arithmetic without allocator access. A profile lacking the sealed
allocator rejects admission before artifact emission. Host allocation or
interpreted fallback cannot silently satisfy a missing capability.

At every public boundary the committed prefix is well-formed UTF-8 and
0 ≤ length ≤ capacity ≤ limit ≤ signed i64 maximum. Counts are bytes.
An empty prefix is valid. Preserve NUL, BOM and normalization form exactly.
Neither raw capacity bytes nor unwritten tail data are text. Reads outside
the committed prefix fail, including through a trait or after clear.

StringBuilder implements the Utf8Source read contract. Implementing the
trait does not certify arbitrary input as well formed. A decoder validates
input before granting String invariants. Read loans exclude mutation, moves,
destruction and reallocation for their lifetime. Mutating calls require
exclusive access even when spare capacity suffices. Reject self-append via
an overlapping loan. No implementation may hide a suspension or blocking
operation inside a synchronous append, including through a source callback.
Effects must be checked at dispatch. Borrowed views cannot escape into
mailboxes, checkpoints, suspended frames beyond the loan, or other owners.

## Operations

| Operation | Successful outcome |
| --- | --- |
| Construct with initial capacity and optional limit | Empty prefix with the requested logical capacity. Negative sizes and capacity above limit fail. |
| reserve(n) | Accommodate n additional bytes. Preserve capacity if sufficient. Otherwise grow geometrically within limit. |
| reserve_exact(n) | Set logical capacity to max(old capacity, length + n). |
| shrink_to_fit() | Reduce logical capacity to length without changing text. |
| clear() | Set length to zero, retain capacity. No secure erasure guarantee. |
| append, append_source, append_utf8 | Append exactly the supplied text or complete validated range, with no replacement characters. |
| append_scalar | Accept U+0000 through U+10FFFF excluding surrogate code points. |
| append_int | Append shortest signed base-ten ASCII, including zero and −9223372036854775808. |
| write_to | Preflight destination extent and copy the prefix, leaving the builder unchanged. |
| to_string | Produce an independent owned snapshot. Later changes to the builder cannot affect it. |

Reject negative reservations and check n ≤ limit − length before addition.
Guard doubling before evaluation. A logical limit does not override actual
allocator quotas. Charge temporary allocations and both regions during
replacement. Release old storage exactly once after a successful swap.
On failure, preserve committed text and release unpublished allocations.
Capacity may have increased. External destination writes need not roll
back after an interruption. A lost actor must not leave an uncharged
allocation or a usable stale region capability.

## Consuming conversion and optional optimizations

A future into_string consumes the owner. A later read or second consume is
a static error. Direct transfer requires proven unique ownership, no live
loans, valid committed UTF-8, compatible representation and deallocator,
and continued accounting under the correct heap authority. Transfer exactly
one reclamation obligation. Retained spare capacity stays charged and
inaccessible. Incompatible targets may transcode or copy under the same
failure and quota rules. If conversion throws after consumption, cleanup
owns the source and any partial destination. No second drop by the caller.

Concatenation fusion requires preservation of operand evaluation order,
observable aliasing, error and cancellation points, quota behavior and
declared effects. Do not advertise zero copying from source inspection.
Measure prefix traffic, input snapshots, final conversion, peak live bytes
and retained capacity independently on each target.

## Qualification

Require executed positive and negative cases on identical pinned fixtures.
A scalar growth pass cannot qualify a class. Import rejection cannot qualify
a loan diagnostic. Additional gates include injected allocation failure,
invalid UTF-8, callback failure after partial writes, quota recovery on
actor termination and cancellation, and exactly-once cleanup on unwind.
For consuming conversion require transfer identity on compatible targets
and independent text equality on copying targets. Report target-specific
results with compiler, shared source and fixture revisions.
