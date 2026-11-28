# Scalar switch colon dispatch — proposed extension (2026-11-28)

Owner direction: switch should support concise grouped case labels and predicate cases and be easier to parse/optimize than general match. This is a proposed additive fast profile, not removal of the existing typed pattern-switch syntax in typed-match-switch-arms-v1.md or pipeline-control-subject-patterns-v1.md.

## Statement syntax (candidate)
```atto
fnc classify(int v): bool {
    switch v over
        case 7, 8:
            return true;
        case v < 5:
            return false;
        default:
            return true;
    end;
}
```
The grouped labels are equality alternatives, not a tuple or a sequence. A standalone relational case is a checked bool predicate over in-scope variables. In the initial scalar profile admit only statically typed, side-effect-free integer comparisons against the bound subject; reject ambiguous boolean value-label versus predicate use until a general grammar is settled. Preserve existing bool-subject literal matching, existing case Pattern -> arm, optional type annotation : T ->, legacy forms and switch default aliases. A colon followed by a statement suite is not an arm-result annotation. Parse alternatives using expression grammar and top-level delimiters, never a textual scan for comma/colon. Nested calls, tuples, literals, ternaries, comments, and nested switches must not terminate the outer case. Reject malformed or mixed separators and ambiguous productions with positioned diagnostics, not guessed rewrites.

Every case has its own lexical block. No implicit C-style fallthrough; reaching the end of a statement case exits switch, and return exits the nearest lexical callable. Default is at most one and last in this new profile. Require exhaustive or definite-return coverage when used in a value/return context. Reject statically duplicate unconditional labels and unreachable arms under existing rules; model below also checks ordered dispatch over overlapping plans, which is not a claim that every modeled plan is source-legal.

## Pipe and callable boundary
Owner's exact example:
```atto
const (fnc(int) => bool) f = 5 |> |int v| -> switch over
    case 7, 8:
        return true;
    case v < 5:
        return false;
    default:
        return true;
end;
const result: bool = f();
```
Retain as a target pending owner decision on deferred/partial application. Existing eager value pipe invokes the unary lambda once with 5 and produces bool, not a callable; unary f cannot be called with zero args. The nested switch is not the immediate pipeline stage and cannot acquire an implicit subject from a distant pipe. Do not silently bind a missing subject or change callable arity or type. Canonical current semantic alternatives: use `switch v over` inside the lambda with a statement body, bind a unary callable and call `f(5)`, or use the immediate stage `5 |> switch |int v| over case 7 -> true, case 8 -> true, default -> v >= 5 end` (value arms). In the latter form a block return exits the enclosing callable; it is NOT a local value yield. A deferred zero-argument closure, if approved, must capture the input according to the ordinary ownership/effect rules and have zero-argument type; construction versus invocation effects must be explicit. Do not silently relax the accepted function-type signature delimiters.

## Typed dispatch and optimization
Use a restricted scalar switch AST and checked dispatch plan; do not implement by string rewrites or runtime eval. Evaluate the subject once, even on default-only dispatch. A contiguous block of fixed, side-effect-free, same-domain scalar labels can be lowered to a comparison chain, balanced search, jump table, Wasm br_table or JS switch as appropriate, but never move tests across a predicate/guard/effect barrier. A table must check signed bounds and use checked index arithmetic before indexing; a sparse range must not allocate a dense table. Duplicate/overlap and nominal equality checks precede optimization. No table for unproved equality, unknown dynamic values, or effectful comparisons. Preserve selected arm identity, not just the final scalar (the example has multiple true cases), ordered predicate trace, default, scope and cleanup. Rich structural/ADT/destructuring and reusable Pattern descriptors remain match capabilities; existing typed switch compatibility is not removed. A simpler grammar and potentially faster scalar dispatch do not imply measured parsing or runtime speedup. Benchmark parser and guest separately with dense/sparse labels, negative and extreme values, cold/warm execution, and report code size.

## Verification gates
Independent positive compiled guest cases: 7 and 8 share arm, 4 false, 5 true default, signed minimum/maximum, default-only once, distinct branch IDs, predicate before/after fixed group, nested switch and statement suite completion without fallthrough, callable return boundary, eager pipeline scalar result, explicit bound unary f(5). Negative: original inconsistent unary f(), missing standalone subject, duplicate group label, duplicate default, invalid type, malformed colon and missing suite, wrong annotation type, ambiguous bool case, nonexhaustive value switch, wrong return destination. Preserve existing arrow/annotation regressions and formatter round-trip. Deferred source remains proposed, not a positive certification. Every backend receipt must name exact source/head/tree, toolchain, output, trace or diagnostic/no artifact. No backend execution claimed by this specification.

The companion finite model compares a sequential dispatch oracle and contiguous literal-table lowering on ten signed scalar subjects, lists of length 0..4 over six kinds, and four fault controls. It is restricted host evidence, not a proof of parser behavior, compiler refinement, ownership, actual jump-table code generation or performance.
