# Austral, Koka, Pony and D qualification

Status: proposed / NOT_EXECUTED. Tracks #116.

Canonical proposals: https://github.com/atto-lang/atto-spec/pull/866, https://github.com/atto-lang/atto-spec/pull/867, https://github.com/atto-lang/atto-spec/pull/868, https://github.com/atto-lang/atto-spec/pull/869.

## Required case matrix

| Case | Positive | Negative |
|---|---|---|
| Linear resource | Both branches resolve | One branch leaks; double consume |
| Capability | Narrow delegated authority | Escalation or unauthorized I/O |
| Arithmetic | Explicit checked/wrapping/saturating | Silent overflow in checked mode |
| Effects | Callback row substitution | Undeclared transitive effect |
| Handler | One-shot deterministic resume | Duplicate linear continuation |
| Reuse | Unique allocation, no live loan | Alias or pending device access |
| Actor transfer | Successful move; failed send returns ownership | Sender use after move |
| Immutable sharing | Deep immutable graph | Mutable reachable alias |
| Closure | Safe capture | Escape of actor-local borrow |
| CTFE | Deterministic bounded computation | Forbidden I/O or budget exhaustion |
| Introspection | Canonical layout and serializer | Incompatible schema/layout |
| Allocation | Explicit noalloc path | Hidden allocation in callee |
| Cleanup | Exactly once on success/failure/cancel | Double resolution or early reclaim |
| Trusted boundary | Audited contract | Unsafe escape into restricted actor |
| Fusion | Preserve order and early termination | Reordered observable effects |
| ABI/specialization | Equivalent specialized result | Layout or calling convention mismatch |

## Repository deliverables

Model transitions and prove conservation of linear obligations, exclusive ownership, effect containment and physical-completion fencing. Include weakened-rule SAT controls; report bounded versus unbounded proof scope.

Report VERIFIED/PARTIAL/FAILED/NOT_EXECUTED/UNSUPPORTED/NOT_IMPLEMENTED per case and target. Do not claim implementation from this document. Preserve full AOT, explicit effects, zero-GC-capable profiles and single/multithread parity.

## Affine versus linear — bounded model extension

The independent executable JS oracle at `models/affine-linear-discipline-v1.mjs` complements the existing Rust reference (which remains intact and unexecuted locally). It distinguishes permitted affine disposal from mandatory linear settlement, adds two actual owners, validates transfer conservation and authority, and explicitly checks cancellation request versus physical I/O completion. Reconcile both models with the normative proposal after review, rather than treating either as a compiler checker.

Run `node models/affine-linear-discipline-v1.mjs`. The authored exact model bytes (SHA-256 5bd04e510277c3c33f35392439b3511180e1b9e445eb21b04961ec2a1c4c5646) were executed locally on 2026-12-16: 11 affine states / 198 state-action checks, 10 linear states / 180 checks; 38 admitted and 340 rejected transitions in total. Seven of seven single-guard mutants yielded reachable counterexamples (duplicate move, lost send, illegal linear drop, double settlement, foreign settlement, early retirement, lost cancellation). Positive witnesses exercised explicit settlement, move, failed send, loans and cancellation completion; only affine admits ordinary drop. These are MODEL_ONLY observations, not exact-PR-head CI or SMT proof.

Scope: one identity per exploration, two actor IDs, abstract atomic transitions, a single outstanding loan or I/O, a trusted successful cancellation resolver, no reused generation, no process failure, no partial aggregates, no concrete CFG/refinement or scheduler. The model checks reachable safety, not eventual resolution: a linear value can remain live indefinitely. Follow #121 / #124 for symbolic join/backedge obligations, generation/ticket identity and solver counterexamples; use spec #866 / conformance #2314 for portable semantic targets. Existing #9, #10 and #21 address separate authority, cancellation and budget predicates; do not replace those stronger models.

All compiler guest targets remain NOT_EXECUTED. No local Rust toolchain or Z3 CLI was present; separately discovered libz3 was used for the symbolic checks in #124. The existing Rust reference, new CI and compiler guests still require real execution receipts.
