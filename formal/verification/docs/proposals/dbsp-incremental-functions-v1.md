# Define proof obligations for incremental equivalence and reclamation

Formalize finite-support Z-sets as additive abelian groups over mathematical integers; prove consolidation, linear map/filter, bilinear join delta identity including cross term, integration/differentiation inverse under zero initial condition, composition and full-vs-incremental equivalence. Refine mathematical integers to checked machine weights and decimal arithmetic, including overflow/rounding. Model explicit owned computation instances, snapshot coherence, atomic epoch publication, cancellation, reclamation and bounded budgets; model distributed replay/dedup/frontier and checkpoint recovery separately. Lean proofs and finite-state models must have executable checks and mutation controls; no admitted axioms presented as completed proofs.

## Shared constraints
AI attribution: OpenAI GPT-6.2 Sol (Instant).
Coordinate with https://github.com/atto-lang/atto-spec/issues/1063 and https://github.com/atto-lang/atto-platform-conformance/issues/2385. DBSP-inspired algebraic updates complement dependency-based selective recomputation. Full AOT, zero tracing GC, actor isolation, bounded retained state, deterministic ownership-based reclamation, single-thread guest and multithread parity. No implicit global cache. This is a design-only proposal, not implemented or qualified.
Canonical syntax:
```atto
incremental fnc revenue(orders: ZSet<Order>) -> decimal {
    return orders.sum(|o| -> o.price);
}
```
