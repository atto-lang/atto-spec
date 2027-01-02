# Proposed formal obligations
Model state as committed versions, branches, read sets, cache entries, subscription groups, leases and outbox records.
Safety: published result equals evaluation at its snapshot; dependency validation implies reuse equivalence; committed transactions admit a serial order; grouped results share snapshot identity; branch writes do not mutate ancestors; cache reuse cannot cross unauthorized scopes; outbox intent is atomic with commit.
Liveness under explicit fairness and bounded admission: cancelled queries release leases; eligible subscribers progress or receive explicit overflow; committed outbox records remain recoverable.
Model phantom inserts, conditional dependency changes, conflicting commits, cancellation during publication, crash between commit and delivery, and branch deletion with live leases.
Use bounded TLC/Apalache models for interleavings and proof obligations for delta equivalence and ownership reclamation. Do not claim unbounded proof from bounded model checking. This document is a proposal, not a completed proof.

Tracking issue: #144
AI-assisted: GPT-6.2.
