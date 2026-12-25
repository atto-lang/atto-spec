# Candidate weighted blocking bound

This extends conditional priority donation to finite multi-step owner work.
For a fixed acyclic exclusive wait chain with a uniquely highest-priority
target, no dynamic arrivals or urgent CONTROL interference, and independently
bounded remaining owner work, each eligible highest-donated owner consumes
one positive declared unit on each dispatch. It releases its dependency only
after physical completion. The sum of remaining units strictly decreases.
If the target's own work is T and the remaining owner work sums to B,
at most B owner work units precede target completion; total work is B+T.
No wall-clock, WCET, resource acquisition latency, scheduler fairness outside
the profile, or actual critical-section cost is proved. A compiler must
independently attest a complete typed cost/effect inventory including branch,
memory, unlock, cleanup and runtime operations. Unknown costs or waits must
not be treated as zero; use checked arithmetic and reject overflow.
The static analyzer's declared compute-only per-lock bounds are not full
holding costs and cannot by themselves instantiate this theorem.
No new runtime policy or guest certification.
