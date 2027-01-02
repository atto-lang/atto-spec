# Callable retirement proof obligations

Tracks #137 and atto-lang/atto-spec#992–997.

State variables: admission open, active invocation leases, invocation count, capture live, drop count. Safety: no admission after close, no access after drop, drop count <=1, drop only when closed and active=0. Conditional liveness: under fair scheduling and terminating invocations, retirement eventually drops captures. Model cancellation and reentrant close; distinguish safety from progress.

Draft design only. Exact-diff reconciliation and implementation outstanding. Full AOT, automatic zero-GC reclamation, stackless continuations, actor isolation and both guest scheduling modes required. NOT_EXECUTED.
