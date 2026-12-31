# Mailbox atomic handoff qualification

Proposed single-slot cancel-pending profile, not normative compiler semantics.
A 64-bit atomic word uses 60 bits for nonwrapping generation and 4 bits
for phase and closure. Reserve changes generation. Writer publication
releases the payload to the acquiring consumer; close revokes a writer
but does not remove its physical pin until the writer acknowledges.
Closing during reading preserves reader ownership through finish.
Closed empty is terminal for payload access; backing reclamation additionally
requires a stable independently owned control block and a single reclaimer.
Do not reuse this representation if a full 64-bit generation is required.

Local qualification scope: independent host references only.
SC finite model: 57 states, 2166 candidate transitions, 6/6 mutations.
Packed-word SMT: 15 UNSAT safety obligations, 7 SAT negative controls.
C11 pthread GCC O0/O3, Clang ASan+UBSan+LSan, GCC TSan, Java default
and interpreter: six successful runs, 553472 aggregate admitted messages,
all settled and backing released or managed references dropped.
No production compiler, weak-memory axiomatic, lock-free progress,
multi-slot FIFO, issued capability authenticity, or arbitrary control
block lifetime claim. Actual concurrent reclamation before joining
all worker threads is not covered by the threaded stress test.
