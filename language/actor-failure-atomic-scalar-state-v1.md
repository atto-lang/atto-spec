# Failure-atomic scalar actor state updates — candidate contract v1

Status: proposal, not ratified syntax, implementation, or backend certification.

## Scope

Existing lexical critical-write scopes establish state authority and exclude interleaving under the actor-turn contract. They do not by themselves promise transaction rollback. Preserve existing sequential semantics; do not silently change critical-write into a transaction. A distinct opt-in failure-atomic operation is proposed; surface spelling remains undecided.

Initial profile: a statically bounded list of assignments to fixed-size int/bool actor-local scalar fields, one authenticated actor generation and exclusive authority, no suspension, external effects, allocation, escaping references, arbitrary calls, or nested loans. Unknown effects or destinations fail closed. No durability, cross-actor transaction, recovery after process crash, or externally observable I/O atomicity is promised.

## Evaluation and commit

1. Verify actor identity, generation, field layout, mutability, loan ownership, and statically bounded scratch space.
2. Evaluate assignments in source order into nonescaping staged temporaries. Later reads of an assigned field observe the latest staged value; untouched reads use the original state. Repeated assignments replace the staged value. Use checked arithmetic, preserve source evaluation order and failure classification.
3. On any precommit rejection, overflow, cancellation or lost authority, discard scratch values; no actor field is changed. Fatal panic is not converted to a recoverable error. Verify lease cleanup separately.
4. At a non-suspending commit boundary, revalidate authority as required by the runtime profile. Publish only after every potentially failing calculation and validation succeeds. Prove publication cannot fail halfway and cannot be observed partially. If a backend cannot establish this, reject the profile. Cancellation racing commit needs a defined linearization point; after commit it must not claim rollback.
5. Bound scratch space by distinct touched fields and temporary evaluation depth. Stack allocation is an optimization subject to proof, not an unconditional promise of zero allocation across all targets.

## Conformance requirements

| ID | Case | Required outcome |
| --- | --- | --- |
| FA01 | Two valid checked assignments | Both committed |
| FA02 | First calculation overflows | Original state unchanged |
| FA03 | Second calculation overflows | Original state unchanged, unlike sequential prefix commit |
| FA04 | Second expression reads first staged field | Read-your-writes |
| FA05 | Repeated assignment | Last staged value, ordered evaluation |
| FA06 | Unauthorized actor, stale generation, read lease | Reject before mutation |
| FA07 | Cancellation before commit | No mutation; release applicable lease |
| FA08 | Cancellation after commit | Committed outcome, not fictitious rollback |
| FA09 | Effectful/suspending/escaping callback | Reject before artifact publication |
| FA10 | Two actor instances | Other actor untouched |
| FA11 | Unproven scratch or commit bound | Reject strict profile |
| FA12 | Commit interrupted by process crash | Outside this volatile profile; no durability claim |

Actual compilation and execution of shared source fixtures, negative controls, ABI/cleanup checks, and exact-head receipts required independently for Java, Rust, LLVM, .NET, Cranelift, Wasm, JS, Forge and Wasmtime. AttoIndex should distinguish stage, abort, commit and postcommit edges; attach failure class, cleanup obligations, touched fields, source/IR identity and proof provenance. Unknown is not verified.

## Evidence and overlap

Locally executed the exact SMT-LIB file verification/actor-staged-update-v1.smt2 (Git blob be03777fff356bb8450da1c69b12e90f37391e5b) via libz3.so.4. Four UNSAT queries establish model rejection atomicity, authorization, ordered dependent addition and other-slot isolation. Four SAT queries show premature-commit, stale-read and wrong-slot negative controls plus a nontrivial valid update. The model is two checked i64 additions with a dependency, not proof of compiler refinement, commit implementation, cancellation or multi-field generality. Three prior Rust models independently rerun (29 expected solver outcomes). No compiler-produced guest executed this pass.

Complementary existing work: Rust #1619 lexical sealed-state admission, #47 historical port, #167 single-field preview overflow rollback; Java #1676 lexical alias and checked loans; LLVM #763 native Counter; platform conformance #512 canonical lexical state cases (legacy #709); spec #578 durable event sourcing (separate storage transaction). This proposal adds no competing compiler implementation and does not replace those contracts. Existing ready PRs and pending CI heads remain unchanged. Syntax, shared fixture encoding, cancellation and commit refinement require review before implementation. 

## Executable reference increment

Executed the bounded lifecycle model in the JavaScript tool runtime: 14 reachable states, 98 transitions, zero invariant violations. Explicit defective transitions detected: premature publication (2), stale generation commit (1), rollback after committed outcome (2). One atomic abstract commit event is assumed; no synchronization or actual cancellation implementation is proved.

Executed reduced-width differential model in the same runtime: all 589,824 combinations of signed 4-bit initial A/B/delta, two ordered assignments from six operation shapes, and four cancellation positions (including no cancellation). 66,368 commits, 211,328 overflows, 312,128 cancellations; zero mismatches against a separate immutable-history BigInt oracle. Prefix-publish mutant diverged in 211,232 cases; stale-read mutant in 32,032. This covers repeated writes and staged cross-field dependencies but not general MIR or 64-bit compiled behavior.

The four existing SMT files were separately rerun locally with libz3.so.4 after verifying each exact Git blob. All 37 expected outcomes reproduced (22 UNSAT and 15 SAT). The new workflow executes both new JS models and the spec's staged-update SMT on its exact candidate head. CI execution is pending. No new actual guest parity or production implementation is claimed.
