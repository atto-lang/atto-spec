# Enforced no-allocation and no-copy callable guarantees v1

**Status: accepted annotation syntax; proposed normative proof contract, not backend certification (2026-11-26).**

These annotations are checked guarantees, not optimization hints. Default safe escape analysis, scalar replacement and copy elision apply independently of annotations. No JIT or runtime code generation may be required.

## Canonical syntax

The following are alternative declarations of the same callable, never five overloads:

~~~atto
@noalloc
@nocopy
define fnc Buffer • process(Buffer data) { return data; }
~~~

~~~atto
@noalloc
@nocopy
define fnc Buffer <- process(Buffer data) { return data; }
~~~

The same annotations compose with name-first `define fnc process(Buffer data) -> Buffer`, `: Buffer`, and `: Buffer ->` brace forms. Normalize annotations to independent typed obligations, irrespective of order. Reject duplicates, arguments on these markers, and unsupported placements. No backend may silently ignore a recognized guarantee.

### Abbreviated return-first declarations (confirmed 2026-11-26)

Both of the following are accepted callable spellings, including their annotations:

~~~atto
@nocopy
define int <- process(int data) {
    return data;
}
~~~

~~~atto
@nocopy
int <- process(int data) {
    return data;
}
~~~

The explicit return-first arrow is the declaration discriminator; `fnc` and `define` may be omitted in this form. The two spellings normalize to the same callable as `define fnc int <- process(int data)` and must not become distinct overloads. The same annotation obligations apply with either marker alone or both together, and ordinary unannotated forms are also valid. This does not imply that arbitrary name-first headers may omit keywords, nor introduce a value-level left-arrow operator. Types, ownership, visibility, duplicate declarations and body admission remain governed by existing rules. Scalar guest execution is required before declaring backend support; syntax alone does not establish Buffer proof.

## Proof scope

* noalloc: zero dynamic guest storage admissions, including guest-managed arenas, pools when a new logical allocation occurs, boxes, closure/continuation frames and hidden runtime helpers attributable to this invocation. Reusing already-owned storage and bounded stack/register storage is allowed. Host process allocation/GC is a separate metric; guest-induced host allocation must be accounted for, not hidden behind the host boundary.
* nocopy: zero physical duplication of guest aggregate payload bytes or logical mutable storage. Scalar register/ABI moves, handle transfers, immutable sharing and proven in-place operations are permitted. Copy-on-write detachment counts if actually performed. Serialization that materializes a payload copy counts. Never elide a logically required independent mutable value merely to satisfy this marker.
* Both guarantees include reachable normal, error, panic, cleanup, cancellation and suspension paths, with transitive calls, finite dynamic dispatch, instantiated generics and runtime/FFI helpers. Unknown effects fail closed. Recursive SCCs require a sound fixed point; an unresolved cycle is not proof.
* Proof is required after ownership/type/effect checking and verified lowering, before executable publication. No guarantee changes ownership, borrowing, actor isolation, allocation failure observability, drop behavior, quota or generation fencing.
* A returned Buffer is legal only if the existing ownership/lifetime contract proves the returned value is valid (e.g. owned transfer or a permitted lifetime-bound result). An unadorned borrowed formal must not become an escaping owned alias. The displayed syntax is accepted; actual acceptance of a body depends on this proof. This amendment does not settle borrow-default or copy!/copy!! semantics.

## Evidence and diagnostics

Proposed stable diagnostics E_NOALLOC / E_NOCOPY for proven violations or unproven obligations; ordinary syntax/type/ownership failures retain their own diagnostics. Annotated functions cannot silently fall back to unverified code. Unannotated functions may retain a safe baseline when optimization cannot be proven. Exact source tree, compiler artifact, emitted guest or rejection, and proof scope are required; counters corroborate but do not prove all paths. Runtime counters distinguish guest allocations/bytes and payload copies/bytes from host-only activity. No counter data means NOT_MEASURED, not zero. HDL requires separate synthesis-specific equivalence. All 11 backend profiles remain unverified for this amendment.


## Finite direct-call rank certificate (proposed refinement)

For a finite directed call graph G = (V,E), assume every edge is known and local eligibility is already soundly established for the checked IR. A root witness assigns a positive integer rank to each vertex reachable from the root. The checker requires local eligibility, valid vertex identities, ranks at most |V|, and r(v) = 1 + max{r(w) : (v,w) in E}, with max of the empty set equal to zero. Unreachable vertices need not be certified.

**Soundness:** Induction on the positive rank proves that every reachable vertex is locally eligible and that every path from v has at most r(v) vertices. Each edge strictly decreases rank, so no reachable cycle exists. The recurrence also gives a path of exactly r(v) vertices, by choosing a maximum-ranked successor whenever one exists. Thus the witness equals the maximum path length in vertices.

**Completeness for this restricted profile:** If the reachable graph is locally eligible and acyclic, assign each vertex its longest path length in vertices, computed in reverse topological order. The recurrence holds and the length is at most |V|. Conversely, a reachable cycle or ineligible vertex cannot have a valid witness. This equivalence holds for arbitrary finite graphs under the assumptions, not merely the enumerated graphs.

Rank counts call nesting, not stack bytes or termination of loops. A separate target-specific frame bound and accounting for runtime helpers are required for stack certification. This conservative certificate does not certify recursive SCCs, indirect or incomplete dispatch, or unverified local effects. Production IR correspondence and machine lowering remain independent obligations. The companion model checks a root-local witness against the three-node exhaustive census, rejects forged ranks, and exercises a 100,000-node chain without recursive verifier calls. The mathematical argument is not a mechanized proof.

## Weighted synchronous stack bound (proposed)

For the certified acyclic direct-call subset, assign each vertex a nonnegative conservative frame weight W(v) in bytes, including simultaneously live local storage and attributable synchronous call overhead. Assume sequential calls, no reentrant callbacks, no suspended frames retained by this accounting model, and all runtime helpers included or conservatively charged. Define B(v) = W(v) + max{B(w) : v calls w}, with empty maximum zero. By induction on the rank, the maximum weighted path from v is B(v); at any moment the synchronous call stack forms a path, so the sum of live frame weights cannot exceed B(v). This bounds the model, not emitted machine stack usage until target frame weights and lowering correspondence are verified. Sequential sibling calls use a maximum, not a sum; concurrently live frames require separate accounting. An implementation must reject unrepresentable sums before addition, and must not silently wrap or saturate an accepted bound. Recursion, suspension, native callbacks, interrupt stacks and runtime stack switching need distinct certification. The executable model compares this recurrence with a separate path oracle on every three-node graph, eligibility mask, binary frame-weight assignment and four budgets; it also tests zero and exact representable boundaries. No production certification is implied.
