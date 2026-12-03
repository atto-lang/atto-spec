# Checked error regions and recovery obligations v1

**Status: proposed target, NOT_EXECUTED on compiler guests.** This extends [errors](../spec/07-errors-and-failure.md), [effects](../spec/23-effects-and-lifetimes.md), [trap](trap-result-v1.md), [bang spellings](exception-control-bang-spellings-v1.md) and [defer/recover](defer-recover-unwind-v1.md). Coordinate with gradual verification #424 and ready-await #431. No change to existing runtime routing or source spelling is implied; resolve conflicting historical unwrap clauses separately.

## Comparative design
| Language | Adopt / strengthen |
|---|---|
| Java (JLS 11.2) | checked declared escaping effects; include every modeled failure channel, not an unchecked loophole |
| Rust | Result, question-mark propagation, affine obligations; unused error is a hard strict-profile diagnostic |
| Zig | closed error sets, inference, error-only cleanup; track conditional registration and cleanup effects |
| Swift | typed throws and callback error genericity; separate effect channels |
| Koka | polymorphic effect rows, composition and handler subtraction |
| Erlang/OTP | supervisor trees, bounded restart intensity, escalation and incarnation fencing |
| Kotlin | structured async ownership and cancellation distinction |
| SPARK/Ada | exceptional postconditions, termination obligations, assumption tracking |
| Elm | errors as data and typed recovery pipelines |
| OCaml 5 | explicit continuation/handler boundaries; reject unhandled/unknown effects rather than relying on runtime unhandled-effect exceptions |

References: https://docs.oracle.com/javase/specs/jls/se25/html/jls-11.html ; https://doc.rust-lang.org/std/result/ ; https://ziglang.org/documentation/master/ ; https://forums.swift.org/t/se-0413-typed-throws/68507 ; https://koka-lang.github.io/koka/doc/manual.html ; https://www.erlang.org/doc/system/sup_princ.html ; https://kotlinlang.org/docs/exception-handling.html ; https://docs.adacore.com/live/wave/spark2014/html/spark2014_ug/en/source/how_to_write_subprogram_contracts.html ; https://guide.elm-lang.org/error_handling/result ; https://ocaml.org/manual/5.4/effects.html .

## Typed effects and contracts
Use the existing declaration effects throws, raises, panics (grammar reconciliation required; do not invent a second syntax). For strict public boundaries, require a checked explicit upper bound or an explicitly published inferred interface. Empty is not unknown. Infer mutually recursive callable summaries by monotone fixed point over typed CFG and resolved calls, including compiler-inserted checks, argument/default evaluation, constructors, destruction, handlers, finally, task start/join, closures, virtual dispatch and FFI. Subtype matching and override substitutability must preserve error identity and not widen promised bounds. Effect variables preserve higher-order and latent task effects. Record typed Err and None obligations separately from exceptional control, cancellation and host fatal. Unknown imported/opaque code yields an explicit gap, not an empty row.

Check a distinct affine *error disposition* obligation, not a second owner of the error object: match and discharge explicitly, propagate through a compatible return/?, transfer to a proven consumer, or acknowledge an intentionally discarded outcome with explicit policy and audit reason. Assignment, underscore, logging, conversion to bool, storage, aliases and closure captures alone are not discharge. Match handling must cover variants and failure of recovery itself. Legacy checked behavior stays intact; a strict region may forbid acknowledged discard and declared escape, while audit mode reports gaps. Any new syntax or flags require grammar review.

## Region proof
A region is a typed CFG subgraph identified by compiler site keys, entry/exit edges, exact build and configuration, and assumptions. Regions may span multiple lexical scopes. For each reachable origin and typed failure, require a complete conservative route through cleanup and eligible dynamic handlers to an explicitly permitted terminal disposition. Distinguish: locally handled, propagated, converted to Result (not discharged), delegated, supervised containment, terminal root failure, forbidden, unknown. A supervisor restart is containment until its success/state restoration is proved. A complete graph with no modeled origins may certify an empty set only with independently validated producer completeness. Structural paths are not feasibility proof; exclude a path only via checked certificate; unknown dispatch/guard/rejection/truncation blocks strict proof.

Prove separately:
* EFFECT_SOUND: actual modeled escapes subset of declared effects; fixed-point summaries include handler/cleanup effects.
* ROUTE_TOTAL: every modeled failure has an admitted destination on every feasible path; exact matching handler order for each dynamic context.
* LOCAL_HANDLED: no error escapes the region on any feasible path, including failure in handlers; Result obligation discharged, not just wrapped.
* CLEANUP_SAFE: supported unwinds release owned resources once, retire loans and registered handlers; unregistered cleanup never runs.
* RECOVERY_SAFE: exceptional postconditions and state invariant restored, ownership and capabilities valid; explicit return/fallback or terminal delegation, no resumption at failed statement.
* FAILURE_ATOMIC: old protected state restored or transaction committed, with explicit external-side-effect boundary.
* RETRY_SAFE: rollback/idempotency and ambiguity after external commit addressed; retry budget and escalation policy.
* RECOVERY_LIVE: termination/progress conditional on explicit environment, scheduler fairness and fault assumptions. Safety alone does not imply eventual success.
* LOWERING_EQUIVALENT: optimized and unoptimized execution preserve modeled route, cleanup, identities, state and failure outcome.

## Routing constraints
Preserve existing dynamic ordinary throw catch/trap precedence across caller frames before recovery callbacks; do not convert throw to raise merely at a call edge. Raise bypasses ordinary catch/trap. Panic bypasses actor-local recovery; authenticated immediate supervisor receives generation-fenced CONTROL, not DATA; nonactor root has explicit non-success terminal. Recover callbacks return or delegate via one-shot cursor; failure in a handler cannot be caught by the same retired handler. Use existing cleanup precedence, including suppression of secondary faults; ? uses return cleanup, never catch/recover. Async children use actual task completion/join boundary, not lexical parent's catch before join. Model cancellation separately, including races and outstanding reply dispositions. Host process death, corruption, forced kill and exhausted physical resources are outside ordinary cleanup/recovery promises; specify bounded containment where possible.

## Invocation-sensitive reference pilot

A finite abstract call context is not an authenticated dynamic invocation. A static route proof must cover every feasible dynamic context represented by its abstraction, including recursive re-entry with different callback bindings; a context budget or missing caller is UNKNOWN. Within one task/actor domain, order active ordinary catch/trap candidates before any recover candidate for throw. Unknown registration/match that could change the winning destination prevents exact selection. A known-ineligible handler is skipped. Independently scheduled children terminate at their own boundary; only the actual join/await supplies a new receiving-context origin. Selection of a catch or recover is not a proof of handler completion or recovery postconditions; trap creates a pending Err obligation.

[Java pilot #2494](https://github.com/atto-lang/atto-source.java/pull/2494) locally checked 141,750 bounded next-destination configurations plus five controls against an independent rank oracle, with five deliberately defective variants rejected. This reference assumes the ordered snapshot and matching relation; it is not a compiler-produced certificate or runtime proof. All E01–E30 guest and proof obligations retain their existing status until independently checked evidence exists.

## Compiler/index integration
Emit typed exceptional edges, origin/error IDs, handler eligibility, call context, scope/registration state, cleanup edges, terminal outcomes, proof obligations and assumptions. A versioned AttoIndex protocol must not silently add record kinds to closed facts-v1. Bind proof receipt to actual source bytes, dependency graph, exact compiler/tree, target/profile, region CFG digest, analysis version and independent proof checker; stale/missing/unknown fail closed. Index supports forward destinations, reverse handler sources, escape summaries, coverage and proof witness queries, with CLI/MCP and PR impact. Never equate a handler's presence or runtime hit with proof. No runtime linkage or guest GC dependency.

## Required negative and positive acceptance cases
E01 undeclared transitive throw; E02 disallowed raise in throws-only signature; E03 panic bypass trap/catch/recover; E04 caller trap outranks callee recover; E05 handler throws to outer handler; E06 inactive conditional registration; E07 LIFO cleanup with primary error retained; E08 returned Err distinct from throw; E09 ignored/aliased Result; E10 explicit compatible ? propagation; E11 recursive effect fixed point; E12 effect-polymorphic callback; E13 unsafe override widening; E14 unknown FFI/dispatch fails strict; E15 latent task join; E16 cancellation race; E17 actor generation and full DATA mailbox; E18 recovery cursor double-use; E19 use-after-move on error path; E20 failed recovery postcondition; E21 safe fallback postcondition; E22 ambiguous external commit retry; E23 bounded retry exhaustion; E24 root failure; E25 checked arithmetic and unwrap per selected version; E26 stale proof receipt; E27 missing origin inventory; E28 infeasibility certificate vs structural path; E29 same-type distinct origins; E30 index-on/off and optimizer equivalence.

All cases TARGET/NOT_EXECUTED. Add same-byte .atto positive/negative and trace fixtures to atto-platform-conformance; precise semantic diagnostics/no artifact for negatives. Test Java JVM/AOT, Rust, LLVM, .NET native AOT, Wasm, Forge, JS, Cranelift, self-hosted, HDL, real-time according to declared subsets. Exact source/tree/target/toolchain/run/steps/output, explicit UNSUPPORTED vs NOT_EXECUTED. Prove reference semantics (Lean/Rocq or equivalent), verify exceptional postconditions via SMT, check supervisor/cancellation finite models, use fault injection and differential guest runs. Bounded models and host unit tests are evidence only within scope, not mathematical proof of compiler/runtime parity.
