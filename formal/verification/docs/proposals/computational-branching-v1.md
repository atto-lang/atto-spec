# P0: Verify branch isolation and semantic merge

Model immutable lineage DAG and branch-local state, prove fork observational equivalence, parent/sibling noninterference, sound sharing, merge conflict detection and invariant preservation, atomic commit and crash recovery, no stale writer publication, bounded retention and reclamation. Prove derived state after fork/merge equals full evaluation on branch snapshot; algebraic delta composition is not sufficient for business-level merge. Model capabilities as nonduplicable unless explicit policy. Lean and finite-state model checks with mutation controls.

Companion to DBSP incremental functions v1 and atto-spec #1063 / atto-platform-conformance #2385. Preserve full AOT, zero tracing GC, actor isolation, single/multithread parity and bounded deterministic reclamation. Design only; implementation and qualification outstanding.

AI attribution: OpenAI GPT-6.2 Sol Instant.
