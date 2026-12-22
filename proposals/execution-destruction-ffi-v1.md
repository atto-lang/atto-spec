# Destruction dependencies and FFI callable contracts

Draft reconciliation proposal tracking #989. Existing normative contracts remain authoritative.

Declare destructor effects and dependency ordering; separate asynchronous shutdown from ordinary drops. Foreign contracts must state retention, ownership, invocation bounds, affinity and retirement acknowledgment. Reject unverifiable safe assumptions; test partial construction, dependency cycles and late callbacks. Reconcile #968/#969/#973.

## Qualification
Reconcile exact competing diffs before ratification. Add accepted/rejected guest fixtures and formal safety/liveness obligations; qualify exact heads across Tier-1 backends and both guest scheduling modes. Full AOT, automatic zero-GC reclamation, stackless continuations and actor isolation mandatory. NOT_EXECUTED. AI attribution: OpenAI GPT-6.2 Sol.
