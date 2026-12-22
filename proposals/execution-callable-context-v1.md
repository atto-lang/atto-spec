# Callable capture, escape and execution context

Draft reconciliation proposal tracking #987. Existing normative contracts remain authoritative.

Separate capture ownership, noescape lifetime, serial/concurrent/reentrant behavior, immediate/deferred scheduling, actor/thread/device affinity and suspension. Inline syntax implies none of these. Reject escaping stack loans and overlapping exclusive captures. Test migration and foreign retention. Reconcile #941/#967/#971/#974 and legacy #53/#70/#67.

## Qualification
Reconcile exact competing diffs before ratification. Add accepted/rejected guest fixtures and formal safety/liveness obligations; qualify exact heads across Tier-1 backends and both guest scheduling modes. Full AOT, automatic zero-GC reclamation, stackless continuations and actor isolation mandatory. NOT_EXECUTED. AI attribution: OpenAI GPT-6.2 Sol.
