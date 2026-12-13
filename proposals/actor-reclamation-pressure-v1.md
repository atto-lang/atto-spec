# Actor heap pressure and retirement refinement

**Exploratory follow-up to #721; not a normative change.** Keep deterministic ownership, scratch regions, pools, RC and tracing as competing candidates. Any experimental tracing executes only on the actor's carrier under exclusive execution authority.

## Executed bounded model

Run `node research/actor-reclamation-pressure-model-v1.mjs`. Node 22.16.0 locally executed the exact Git blob `618b0a1f2bb0311a32c310be38ddae42992bca40` (connector-returned formatting reproduced locally before retesting). 19,194 reachable states and 151,079 transitions passed, including 224 rejected quota admissions, 4,557 logical sweeps, 720 physical releases and 15,693 mark-abort transitions. These are transition counts, not workload rates.

Three negative controls detected:
- omitted suspended root: allocate, suspend, drop ordinary root, start mark;
- premature sweep: allocate twice, store edge, drop root, start mark, sweep without scanning;
- premature quota refund: allocate, drop root, start mark, logical sweep.

## Safety argument and limits

The abstraction has two allocation slots, at most two incarnations per slot, allocation weights one or two units, total quota three units, ordinary and suspended/pin root bitmaps, and one incremental mark phase at a time. The independent DFS oracle checks reachability before logical sweep. The charge is the sum of weights for live and logically retired slots, not merely reachable objects. Allocation fits the remaining quota before publication; abort changes neither live storage nor charge; logical sweep moves dead slots to the retired set without refund; physical release removes exactly that slot's weight. Thus quota conservation holds inductively under the stated transition semantics. Marking uses root publication and insertion barriers; the logical sweep must be atomic under exclusive authority. Retired slots are not reused before physical release. Exhausted identities are not wrapped.

The implementation is an exhaustive finite-state model, not a proof of the implementation or an unbounded theorem. It assumes valid typed edges, synchronous atomic transitions, no hidden external references and reliable release. It represents pins/suspended roots as a single bit per slot; it does not model multiple holders, actual generation-bearing reference validation, asynchronous release receipts, actor migration, memory ordering, metadata quota, scrub cost or release failure. The next model should compose those with the earlier sweep-ticket model; do not claim that separate passing models establish the composition automatically. No allocation or collector timing measurements, native production tests, or compiled guest executions were made in this follow-up.

## Cross-backend qualification targets (NOT_EXECUTED)

For LLVM, Forge, Cranelift, Rust, Wasm, Java and .NET, independently verify: suspended roots remain live; failed marking preserves live state and quota; logical retirement alone never refunds charged physical storage; admission rejects atomically at quota; released slots cannot revive stale references. For managed hosts distinguish host allocations/GC from guest payload. JS, embedded and HDL require separately negotiated applicable profiles or explicit unsupported status. Do not enable tracing or change existing zero-GC admission on any target.

Next experiment: compare segregated fixed-size pools with compiler-inferred scratch regions and existing RC/bitmap baselines, using preregistered workload and acceptance criteria. No strategy wins by assumption.
