# Candidate bounded priority-inversion profile

This reference model is a proposed analysis profile, not a ratified scheduler
policy, guest ABI or new source syntax. It complements conditional DATA fairness
and does not demote mandatory CONTROL, STOP, cleanup or supervisor safety work.

Model a finite set of participants, each waiting on at most one exclusively
owned resource. The wait relation must be acyclic. Multiple waiters may have
the same owner. Each participant has a base priority; a larger integer denotes
higher priority. The effective priority of each owner is the maximum base
priority of all participants reaching it (including itself). Recompute the
least fixed point from current base priorities and current edges, not a
monotonically increasing historical cache. Removing an edge can revoke a
donation. Generation, execution turn, resource identity and owner capability
must be authenticated before a runtime implementation may construct an edge;
donation is a scheduling preference, never ownership, tenant, affinity or
execution authority. Do not cross isolation or admission boundaries.

Under a unique highest base priority target, a fixed acyclic wait graph,
no new work, and a ready owner that completes its entire one-shot obligation
on each dispatch, transitive donation makes the terminal owner of the target
chain the unique highest effective ready participant. Removing that owner and
its incoming edges shortens the chain by one. For a chain of L participants
including the target, at most L-1 blocking owner dispatches precede target
completion, exactly L dispatches including the target in the modeled profile.

This is not a wall-clock bound or a claim that actual critical sections fit in
one dispatch. For real code, derive resource-specific maximum holding time,
nested critical-section effects, scheduler/interrupt overhead, higher/equal
priority interference, release/cancellation behavior and physical retirement.
Noncooperating code, dynamic dependencies, shared-reader sets, lock upgrades,
external events and remote actors are outside this proof. A cyclic wait graph
requires a separate deadlock diagnosis; priority donation cannot break it.

The exhaustive reference enumerates four participants, one optional owner per
participant and three base priorities, rejects cyclic graphs from this profile,
compares propagation against an independent reachability oracle, tests edge
revocation and one-shot retirement, and detects direct-only donation,
base-priority-only selection and stale retained donation. The SMT model checks
local integer implications and negative controls. Native implementation
refinement, elapsed-time bounds and all guest parity remain NOT_EXECUTED.
