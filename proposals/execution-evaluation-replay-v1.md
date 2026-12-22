# Evaluation multiplicity, replay and cancellation

Draft reconciliation proposal tracking #988. Existing normative contracts remain authoritative.

Define expression evaluation count and order; preserve observable effects through macro/lazy expansion. Distinguish idempotent, replay-safe and nonrepeatable operations; cancellation before commit, committed and unknown outcomes. Require invariant revalidation after suspension. Reconcile #955/#971/#973/#974/#983.

## Qualification
Reconcile exact competing diffs before ratification. Add accepted/rejected guest fixtures and formal safety/liveness obligations; qualify exact heads across Tier-1 backends and both guest scheduling modes. Full AOT, automatic zero-GC reclamation, stackless continuations and actor isolation mandatory. NOT_EXECUTED. AI attribution: OpenAI GPT-6.2 Sol.
