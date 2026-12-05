# Atto Runtime: reactor execution profile v1 (proposal)

This extends [Atto Theater v1](atto-theater-v1.md), not its naming or language grammar. Vert.x's [multi-reactor model](https://vertx.io/docs/vertx-core/java/) is motivation, not a requirement to use Netty. Existing susp/suspends, ownership and critical-state contracts take precedence.

## Observable contract
- A guest suspension releases its execution carrier; actual thread-parking host calls must be confined to an explicitly admitted, bounded worker context. Unknown foreign/callback effects fail closed in reactor context.
- Reactor affinity is an optimization, not permission to bypass sealed state. Migration occurs only with no outstanding thread-affine resource or live exclusive loan; preserve actor incarnation and ordering.
- DATA admission is bounded by count and bytes. Full admission returns the existing typed rejection or suspends only where declared; failed admission retains or returns the original ownership per the current spec. No implicit drop/coalesce.
- Supervisor CONTROL remains authenticated and independent of DATA congestion. Budgeted cooperation occurs only at safe points; no arbitrary preemption of native calls.
- Cancellation selection and physical retirement are distinct: a late completion may retire its own pin but never resume an already terminal continuation.

## Acceptance
Conformance must exercise a waiting socket alongside an unrelated runnable actor; overload then cancellation and close; read/write state overlap around suspension; unknown FFI call rejected before IR; completion racing retirement; CPU-heavy guest with bounded safepoint progress. Assert outcome and ownership rather than OS-thread identity, which is backend-specific. State scheduler progress assumptions explicitly. No new keywords in this RFC.

Existing integration: [conformance #659](https://github.com/atto-lang/atto-platform-conformance/issues/659), [Java #774](https://github.com/atto-lang/atto-source.java/pull/774), [legacy NIO #173](https://github.com/ores-truffle-oreslang/oreslang-platform-conformance/issues/173). Reconcile their approved contracts before ratification; no second scheduler. Draft only, no executable support claim.
