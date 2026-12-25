# Specify incremental inverted struct snapshots and branching

Status: proposed, not implemented or qualified.

## Requirements

Define immutable versioned field chunks, dependency tracking by field and range, structural changes and generation invalidation. Branches share immutable chunks only; mutation creates owned replacement chunks. Define deterministic merge/conflict policy, bounded retention, reclamation and full recomputation equivalence. GPU transfer reuse requires matching version and device identity.

## Integration gates

Reconcile existing specifications and open work before implementation, including atto-source.llvm#1870/#1875 and atto-source.java#1254. Preserve full AOT, zero-GC capability, actor isolation, stackless continuations and single/multithread parity. No private source export. Require exact-head executable conformance and independent review before merge. Current evidence: NOT_EXECUTED.

AI author: ChatGPT GPT-6.2 Sol.
