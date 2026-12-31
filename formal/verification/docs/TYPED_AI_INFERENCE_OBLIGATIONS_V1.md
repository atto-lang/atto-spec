# Typed AI inference safety obligations — proposed

Canonical semantics remain in atto-spec. Model providers as adversarial nondeterministic input, not truthful oracles. No solver run or proof is claimed.

| ID | Safety property | Deliberately defective control |
|---|---|---|
| AI-F01 | Decoder returns only schema-admissible values | Bypass required-field check |
| AI-F02 | No assurance escalation without matching evidence | Reuse evidence for different value |
| AI-F03 | Partial stream never inhabits complete state | Premature completion |
| AI-F04 | Tool dispatch requires live scoped capability | Accept model-provided authority |
| AI-F05 | Resource counters stay within configured bounds | Integer wrap or unchecked allocation |
| AI-F06 | Cancelled request cannot commit late result | Remove terminal-state guard |
| AI-F07 | Owned resources released exactly once | Duplicate cleanup or missing cleanup |
| AI-F08 | Retries preserve deadline and budget | Reset budget on fallback |
| AI-F09 | Committed effect is not repeated by replay | Lose deduplication receipt |
| AI-F10 | Actor isolation preserved across suspension | Retain foreign mutable borrow |

Plan SMT checks for arithmetic and admission, state-machine exploration for cancellation/retry/streaming, and implementation refinement checks against portable decoder and runtime. For each property record explicit assumptions, bounds, solver version, exact model hash, reproducible command and counterexample controls. Liveness requires stated fairness/provider assumptions; external exactly-once effects require transactional or idempotent cooperation, otherwise report uncertain outcome. UNKNOWN or timeout is not proof. Statistical model accuracy and factual truth are outside these safety theorems.

Status: PLANNED; no UNSAT/SAT, machine-checked theorem or backend conformance evidence yet.

## V2 formal campaign

The companion SMT2 file checks 16 abstract admission/credit constraints and 16 deliberate guard-removal controls using Z3. The finite lifecycle model explores request terminal states, credits, fallback epochs and lease cleanup. Its deliberate late-commit mutation must fail. These models are executable specifications of local conditions only. They do not establish implementation refinement, distributed correctness, liveness, physical memory bounds, cryptographic trust or LLM truth. The host Python runners are verification tools only.

Additional obligations to refine beyond the initial ten:
| ID | Property | Counterexample control |
|---|---|---|
| AI-F11 | Evidence bound to immutable schema/value | swap value |
| AI-F12 | No duplicate field escapes strict decoder | accept repeated key |
| AI-F13 | Signed widths checked before publish | wrap i64 |
| AI-F14 | Repair preserves provenance | drop repair flag |
| AI-F15 | EOF required for final publication | early commit |
| AI-F16 | Epoch fences stale attempts | late old result |
| AI-F17 | Credit decremented before allocation | allocate first |
| AI-F18 | Parent budget conserved across children | duplicate grant |
| AI-F19 | Consumer credits bound outstanding snapshots | ignore backpressure |
| AI-F20 | Revoked grant cannot dispatch | stale cached permission |
| AI-F21 | Tool bound to exact schema | substitute schema |
| AI-F22 | Receipt key conflict cannot repeat effect | erase receipt |
| AI-F23 | Unknown effect outcome remains uncertain | assume aborted |
| AI-F24 | Retry does not reset deadline | fresh lease |
| AI-F25 | Cancellation settles continuation ownership | retain frame |
| AI-F26 | No retained locks at suspension | park with lock |
| AI-F27 | Actor heap isolation after transfer | foreign borrow |
| AI-F28 | Device allocation charged outside actor heap | unmetered KV |
| AI-F29 | Trace excludes protected data | raw secret trace |
| AI-F30 | Replay uses recorded schema/model version | swap model |
| AI-F31 | AOT descriptor finite and static | runtime generated code |
| AI-F32 | Single/multi-thread observable contract parity | reordered commit |
| AI-F33 | Checkpoint does not serialize unowned handle | restore old grant |
| AI-F34 | Migration fences old actor epoch | dual writers |
| AI-F35 | Provider feature negotiation fails closed | silently degrade |
| AI-F36 | Explicit fairness for termination claims | stalled provider |

Plan for refinement: connect guard variables to actual parser/dispatcher/ownership state, model interleavings and crash durable journal, then verify implementation with Kani/Loom, compiler guest fixtures and mutation/fuzz testing. Unknown or timeout is never a pass. No provider accuracy theorem claimed.


Local execution: 16 UNSAT / 16 SAT control queries via libz3 and 28 states / 28 edges with a rejected late-commit mutation. Reproduce with python models/typed-ai/check_ai_model.py and python models/typed-ai/ai_lifecycle.py. These are host model checks.

### Local exact-blob evidence

Read back from PR #132 and compared with local executed Git blob identities: model bd2252d100cf07fde17068d71f16e428c8e0baab, solver runner 7e8d83b17b65b67db9b2adb1b6672f4c11e041e8, lifecycle model 27aca7306891fef0340f576a812e67e9b2811862. No hosted PR workflow was observed for the initial head. The checks establish abstract finite behavior only. No proof of code refinement.
