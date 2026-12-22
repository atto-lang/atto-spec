# Callable invocation cardinality and retirement

Draft reconciliation proposal tracking #986. Existing normative contracts remain authoritative.

Define interval bounds per callable instance; consuming calls are at most once, not necessarily exactly once. Track invocation start and completion separately. Successful exits must satisfy lower bounds; exceptional exits have explicit obligations. Retirement closes admission atomically, drains active calls, and drops captures exactly once including zero-call paths. Model aliasing, loops, recursion, cancellation and late admission races. Reconcile #966–970/#972/#975 and legacy #70/#67.

## Qualification
Reconcile exact competing diffs before ratification. Add accepted/rejected guest fixtures and formal safety/liveness obligations; qualify exact heads across Tier-1 backends and both guest scheduling modes. Full AOT, automatic zero-GC reclamation, stackless continuations and actor isolation mandatory. NOT_EXECUTED. AI attribution: OpenAI GPT-6.2 Sol.
