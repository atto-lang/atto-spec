# P0: Distributed coordination, leases and transaction contracts

> **Superseded (2026-12-31).** Transactions, quorum and resource leases are in [`theatre-transactions-v1.md`](../architecture/theatre-transactions-v1.md), actor ownership leases in [`fleet-ownership-and-actor-storage-profiles-v1.md`](../architecture/fleet-ownership-and-actor-storage-profiles-v1.md), and consistency profiles in [`nonstop-actor-durability-profiles-v1.md`](nonstop-actor-durability-profiles-v1.md). This document is kept for history; do not extend it.

DRAFT / NOT_EXECUTED. Illustrative syntax only; reuse existing canonical constructs and reconcile linked proposals before adoption. Prefer contextual syntax; library APIs where compiler-specific grammar is unnecessary.

```atto
// contextual candidates: transaction, lease, quorum, saga
```

## Semantic obligations

Typed transaction outcomes including unknown commit, lease epochs and fencing, quorum membership, consistency models, idempotency, atomic publication and recovery; no availability guarantees under arbitrary partitions. Algorithms remain library implementations. Reconcile #766, #990, #1026.

## Implementation and qualification

Preserve full AOT, zero GC, actor isolation, stackless continuations, explicit effects and deterministic cleanup. Specify typed HIR/ownership IR, failure and cancellation, resource bounds, single/multithread guest parity. Require positive and negative executable fixtures, independent oracles, formal safety obligations, exact artifact identity and per-backend evidence. Unsupported profiles fail closed. No implementation claimed.
