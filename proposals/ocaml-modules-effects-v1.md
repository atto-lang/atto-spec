# Candidate static module and effect contracts

Non-normative; tracks #912 and #903. Reconcile spec/09-modules-and-aot.md, spec/23-effects-and-lifetimes.md and spec/23-functors-and-nested-adts.md.

Abstract types expose only their declared operations; specialization cannot reveal hidden representation. Module composition must resolve statically for full AOT; data functors are distinct from module functors. Separate compilation records public interface, dependency and ABI fingerprints. Explicit partial application must preserve ownership and effect contracts; do not assume implicit currying.

A one-shot continuation has a unique live token and exactly one terminal resume or retirement. Cancellation retires captured resources according to their ownership contracts. Reject duplicate resume, escaping local captures and untracked suspension. Deterministic simulation may substitute approved effect providers but cannot erase declared effects.

Open decisions: abstraction identity, specialization boundaries, handler syntax if needed, cancellation ordering and continuation ABI. No new syntax or compiler changes. NOT_EXECUTED.