# Earliest Ready policy eligibility: deadline refinement

Status: mathematical argument and bounded host evidence; no scheduler or guest certification.

For fixed committed state and observation tick n, assume monotonic integer time and no intervening commits. Let M be the largest representable tick. If lifetime credit is exhausted, no future tick qualifies. Otherwise:

- Cooldown threshold C is n if no commit exists, else max(n, last+cooldown).
- Rolling-window threshold W is n if rate history is not full at n, else max(n, oldest_unexpired+period). The retained history contains at most R events and is sorted by commit time. If full, expiration of its first element frees at least one slot; before that, no slot frees.
- Burst threshold B is n if burst is disabled or available credit A(n) >= P, else n+ceil((P-A(n))/R). Capacity is at least P. In the absence of commits refill is monotone, and the first time the missing credit is replenished is the stated ceiling. No extra rounding is applied.

Eligibility at tick t >= n is exactly t >= C and t >= W and t >= B, provided lifetime is not exhausted. Hence D=max(C,W,B) is eligible and every tick from n to D-1 fails at least one constituent constraint. If D>M there is no representable eligible tick. Overflow is not an infinite wait that can silently wrap to zero.

On bounded native arithmetic, compute additions with checked add or compare delay to M-base before addition. Compute ceil(x/R)=x/R+(x%R != 0). Do not multiply an arbitrary elapsed tick by rate before saturating. The existing refill SMT argument covers that multiplication.

The target coordinator must distinguish exhausted, deadline out of range, immediately eligible and future timer. A temporary host API returning null for either of the first two cases is insufficient to decide guest error or permanent disable behavior. The timer is advisory; a callback must revalidate the activation identity, registration generation, clock and policy under the authoritative commit boundary. A sibling commit invalidates the prediction. A cancelled registration must not be resurrected. Endpoint readiness is independent of time eligibility; an expired deadline never consumes an endpoint. Immediate do select must not install a timer.

JavaScript host differential check (atto-source.js#1227): exact source/test blobs executed with Node 22.16.0, 242757 finite action traces, 1456542 transitions, 2913084 comparisons against a brute-force earliest-tick oracle; seven invalid descriptors rejected, plus directed signed-i64 boundary and exhausted cases. Java and LLVM deadline APIs and the actual scheduler are not yet qualified. No liveness, wait-free, wall-clock, GC, or guest-AOT claim.
