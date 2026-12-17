# OCaml-inspired semantic contracts and evidence gates

Non-normative companion to #903 and #904. No grammar changes. All requirements below are candidate acceptance criteria, not claims of adopted syntax or implementation.

## Types and matching

Constructor equations refine types only in the matching branch. Existential witnesses cannot escape their scope except through an explicitly specified abstraction. Exhaustiveness must account for impossible constructor combinations; guards do not establish coverage unless proven total. Pattern consumption must agree at control-flow joins; reject use after move and inconsistent linear obligations. Local inference must not silently change public signatures.

## Ownership and locality

Track escape, aliasing, consumption, mutability, actor confinement and pinning independently. OxCaml's mode system is inspiration, not imported syntax: https://oxcaml.org/documentation/modes/intro/ . In particular, its once-use closure mode is not identical to Atto's proposed exactly-once resource obligation. A local reference must not survive its region, including through closures, messages, suspension or FFI. Uniqueness permits reuse only when aliases, outstanding loans and observable identity cannot invalidate the transformation. Linear resources require exactly one discharge on every applicable exit; affine resources allow at most one consumption, with cleanup defined by their contract. Stack allocation is an optimization, not a consequence guaranteed by locality alone.

## Representation and optimization

Record size, alignment, field offsets, tags, ABI, pointer provenance and drop behavior for each target. Compare optimized and unoptimized execution. Tail-call guarantees require bounded stack and preservation of cleanup; tail-modulo-constructor additionally requires correct partial initialization and failure cleanup. No hidden allocation or tracing collection in the zero-GC profile. Do not infer that a managed backend satisfies this profile merely because source code is allocation-free.

## Modules and effects

Abstract representation cannot leak through generic specialization or ABI metadata. Module composition must be statically resolvable for AOT; distinguish module functors from data functors. One-shot continuations require a unique resume-or-retire transition, cancellation cleanup and explicit suspension contracts. No implicit currying, effect masking or continuation cloning.

## Evidence matrix

For each capability and each backend record: adopted spec revision, compiler SHA, profile, architecture, fixture, expected diagnostic or output, actual result, command, CI run and proof scope. VERIFIED requires actual execution against the canonical contract; PARTIAL, FAILED, NOT_EXECUTED, UNSUPPORTED and NOT_IMPLEMENTED are distinct. Negative controls include escaping references, double consumption, invalid constructor equations, missing match arms, stale continuation resume, alias-observable reuse and unbounded recursion. Model proofs do not substitute for guest execution. Test both threading modes for runtime contracts.

## Review gate

Audit existing implementations and legacy PRs; use existing syntax only. Missing grammar or normative semantics require separate owner-reviewed proposals. No new keywords are proposed here. No tests have been executed for this document.
