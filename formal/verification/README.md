# AttoLang Formal verification

Own independent verification-condition models, proof artifacts, solver adapters and certificate-checking interfaces. Canonical language semantics remain in [atto-spec](https://github.com/atto-lang/atto-spec); compiler lowering remains in each backend. Coordinate with [gradual verification #424](https://github.com/atto-lang/atto-spec/pull/424) and [trace semantics #523](https://github.com/atto-lang/atto-spec/pull/523).

## Governance and evidence

Follow [organization AGENTS.md](https://github.com/atto-lang/.github/blob/main/AGENTS.md), including exact-head tests, review lifecycle and private-source export restrictions. Experimental models are not normative specifications, machine-checked theorems, compiler support or guest execution receipts. Distinguish finite model checks, solver proof results, source checking and guest conformance; reject incomplete or unknown evidence rather than declaring a pass.

New development belongs on reviewed branches. No production feature is certified by this initial README.

## AI implementation handoff (proposed rollout)

This roadmap is a target, not evidence of implemented features. Before coding, read organization and repository AGENTS.md, inspect the current main tree, open PRs and issues, and reconcile this plan with current normative specifications. Reuse existing implementations rather than duplicating them. Mark each milestone PLANNED, PARTIAL, IMPLEMENTED or VERIFIED with links and exact evidence; initial status is unassessed unless stated above.

### Phase 1

- [ ] Inventory normative semantics and existing proof artifacts; assign stable obligation IDs and explicit assumptions.
- [ ] Add positive, negative and regression fixtures; record reproducible commands and exact-head results before advancing.

### Phase 2

- [ ] Define typed verification-condition IR, canonical serialization and independent checker interfaces.
- [ ] Add positive, negative and regression fixtures; record reproducible commands and exact-head results before advancing.

### Phase 3

- [ ] Implement solver adapters with pinned versions, timeouts, SAT witnesses, UNSAT certificates where supported and UNKNOWN fail-closed.
- [ ] Add positive, negative and regression fixtures; record reproducible commands and exact-head results before advancing.

### Phase 4

- [ ] Model arithmetic, ownership/borrowing, escape, flattened layout, effects and lowering refinement; add deliberately defective controls.
- [ ] Add positive, negative and regression fixtures; record reproducible commands and exact-head results before advancing.

### Phase 5

- [ ] Extend to actor isolation, cancellation, scheduler and protocol composition using explicit fairness and bounds; coordinate memory/protocol repositories.
- [ ] Add positive, negative and regression fixtures; record reproducible commands and exact-head results before advancing.

### Phase 6

- [ ] Integrate proof receipts with compiler parity and CI; independently check certificates and publish scope, assumptions and counterexamples.
- [ ] Add positive, negative and regression fixtures; record reproducible commands and exact-head results before advancing.

## Delivery and acceptance gates

- Create a scoped draft PR for each work package with dependencies, changes, tests, evidence and blockers. Resolve conflicts semantically; stack dependent changes in order and requalify changed trees.
- Keep canonical semantics in [atto-spec](https://github.com/atto-lang/atto-spec); coordinate [compiler parity](https://github.com/atto-lang/atto-compilers-parity-testing) and [platform conformance](https://github.com/atto-lang/atto-platform-conformance). Track unsupported features explicitly across Java, Rust, LLVM, Forge, .NET, Cranelift, Wasm, JS and Wasmtime where applicable.
- Record exact source/head/tree SHA, toolchain, commands, executed steps, fixture counts, negative controls, artifact digests and receipt URLs. Zero-step/no-runner CI is NOT_EXECUTED. Never infer success from a green empty job. Use an authorized mirror only under source-export policy, without secrets or cross-org checkout.
- Separate unit tests, guest execution, bounded model checking, solver results and machine-checked proofs. Document assumptions and bounds; UNKNOWN is not PASS.
- Preserve actor isolation, cancellation cleanup, deterministic ownership and strict AOT/zero-GC targets where applicable. Reject unsupported paths rather than silently falling back.
- At handoff, update this roadmap with completed phase, remaining tasks, exact PRs/SHAs, reproducible evidence and the next smallest independently testable task. Do not mark a feature complete merely because a PR exists.
