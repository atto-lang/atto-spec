# Linear session protocols for supervised actors and tasks v1 (Par-inspired)

Status: PROPOSED / NOT_EXECUTED. No grammar, ABI, compiler implementation, global deadlock-freedom or GPU support is ratified here. Preserve actor sealed state, explicit suspension coloring, ownership and mandatory error handling. Complement ordinary typed actor mailboxes; do not make every message a session or import Par's automatic concurrency.

## Abstract session algebra

Use a finite/guardedly recursive protocol describing send(T).P, receive(T).P, choose{label:P}, offer{label:P}, end, and an explicitly modeled cancel/failure branch. These are mathematical constructors, not Atto syntax. A dual swaps send/receive, choose/offer, and preserves terminal agreement. Duality includes payload nominal identity, ownership mode, version, branch tags, and wire profile when remote. Each fresh session produces two distinct affine endpoint authorities with linear obligations: consuming a transition advances the endpoint type exactly once; the old state cannot be reused, copied or captured by a concurrent task. End requires explicit close or an approved scoped cancellation/cleanup path. No wildcard error discard. A transport/actor identity is not itself an endpoint authority.

Example abstract protocol, client view:

    send(Request)
    offer {
      accepted: receive(Result) . end,
      rejected: receive(Error) . end
    }

The peer receives Request and chooses exactly one label. A second request on the old endpoint, wrong payload, result before branch selection, dropped live endpoint or unhandled error branch is rejected. Repeated requests require an explicit recursive protocol and a quota. Session endpoints can move to a child actor/task only if the transfer is itself authorized, atomic with ownership change, and valid for its trust domain; shared endpoints need a separate service/admission abstraction. Do not expose raw linear capabilities through serialization.

## Runtime and security

- Authenticate session identity, both role bindings, generation/incarnation and monotonically increasing sequence or equivalent anti-replay mechanism. Decode and validate type/tag/length/version before admission; stale, out-of-order, duplicate or wrong-role messages must not advance the local state. Network delivery guarantees are not exactly-once execution. Use idempotency keys/receipts where the application requires deduplication, bounded state and an explicit retry contract.
- Bounded mailboxes, credit and backpressure; distinguish admission acknowledgement from processing settlement. A failed admission leaves ownership and protocol state with the sender unless a separately specified transfer commitment occurred. Commit atomically and preserve cancellation/error outcomes; no half-transfer. Do not bypass existing CONTROL priority, isolation or capability checks. A supervisor restart invalidates old endpoint incarnations; reconnect explicitly and do not resurrect stale authority.
- Explicit suspending receive, send-on-full, join and cancellation cleanup use existing susp/await rules; a non-suspending try operation returns a typed outcome. Never block a carrier or hold a forbidden mutable loan across suspension. A failure/cancel terminal result is single-assignment; physical retirement is independently tracked for in-flight work, particularly DMA and GPU launches.
- Wire validation is a runtime guard for untrusted participants, not an assumption that the peer compiled with Atto. Protocol version mismatch fails before payload delivery unless an explicit compatible adapter has independently verified transition and ownership preservation.

## Parallel composition and guarantees

Provide structured fork of disjoint endpoint ownership and join of all child obligations, not unrestricted shared mutation. Finite directed acyclic pipelines/task farms may have a provable progress profile under stated fair scheduling, capacity and nonfailure assumptions. Session fidelity alone does not establish deadlock freedom with multiple sessions, bounded queues, external I/O, recursion, actor restart or GPU work. Offer optional checked global protocol projection or a well-founded wait/dependency order; reject cycles for the strict profile unless a separate sound proof discharges them. Distinguish safety (no wrong action, duplicate authority or illegal transition) from liveness (eventual progress under assumptions); no universal progress claim. Explicit cancellation/control can escape a stalled data path but is not a proof that arbitrary application computations terminate.

## Verification and conformance

S1: duality and transition preservation; S2: unique live endpoint generation/authority; S3: admission/state atomicity and quota bound; S4: terminal outcome uniqueness and retirement; S5: wire replay/version/role rejection; S6: conditional progress of the restricted checked profile; S7: explicit suspension and exhaustive error/branch handling. Use typed transition derivations, bounded exhaustive adversarial state-machine exploration, then inductive proofs or verified refinement of the runtime. Include negative controls that mutate transition, replay, credit, cancel and restart rules. Bounded model checking is not an unbounded proof. Cross-check compiler diagnostics and actual runtime traces on every declared backend, with positive controls using the same feature; parser rejection of all syntax is not a semantic negative pass. Record exact source/head/toolchain/runner and evidence class. All guest statuses start NOT_EXECUTED.

## Open decisions

Candidate library types and optional future declaration syntax, recursive-protocol limits, transport negotiation, effect checking and progress proof profile. Keep these independent from Pia-inspired region placement and proof-guided GPU scheduling; use the session algebra to model submit/completion/retire, not to claim a CUDA kernel is an actor.

## References

- Par language and linear logic/session types: https://par.run/ and https://par.run/book/types_and_expressions
- Par process syntax: https://par.run/book/process_syntax
- Par nondeterminism: https://par.run/book/nondeterminism/
- Atto existing contracts: ../language/mailman-actor-delivery-v1.md, ../language/actor-job-envelope-v1.md, ../language/reference-capabilities-v1.md, ../language/task-future-control-v1.md, ../formal/specification-refinement-obligations-v1.md.
