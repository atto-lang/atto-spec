# Single-incarnation actor temporal model

Finite tickets, atomic operations, one actor incarnation. No scheduler fairness, multi-generation restart, physical memory, distributed delivery or liveness guarantee. A closed mailbox cannot reopen; existing work may drain or cancel. Termination cancels unsettled work; completed tickets can still be acknowledged. Acknowledgement is a set transition guarded against repeated acceptance (not exactly-once external delivery).

Run TLC with the positive config, then the mutant config against the same module. Acceptance: all invariants and temporal safety properties pass in the positive model; mutant produces a counterexample to terminal/closure stickiness. Record tool version, configuration, model hash and states checked. This complements the finite generation model at atto-formal-verification#11 and FIFO conservation #5; it is not a replacement or implementation proof. Exact-head TLC execution NOT_EXECUTED.
