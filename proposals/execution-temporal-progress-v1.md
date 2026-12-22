# Identity, temporal validity, progress and generic resource constraints

Draft reconciliation proposal tracking #990. Existing normative contracts remain authoritative.

Distinguish logical/value/reference/incarnation identity; validate epochs, leases and revocation at use. Specify termination and progress under explicit scheduler assumptions; generic constraints preserve copy/move/share/serialization/actor-transfer capabilities. Test stale epochs, resource duplication and starvation. Reconcile #730/#918/#978/#981/#983.

## Qualification
Reconcile exact competing diffs; add positive/negative fixtures and formal safety/liveness obligations; qualify exact heads across Tier-1 backends and both scheduling modes. Full AOT, automatic zero-GC reclamation, stackless continuations and actor isolation mandatory. NOT_EXECUTED. AI attribution: OpenAI GPT-6.2 Sol.
