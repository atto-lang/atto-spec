# Collection storage, capacity and allocation contracts v1

**OWNER-DIRECTED DESIGN TARGET; detailed APIs candidate; guest execution NOT_EXECUTED.** This extends the existing collection contracts without changing existing source type identities or unconstrained literal inference.

## 1. Independent axes

Separate logical kind, size/capacity, ownership, mutability, storage placement, layout and allocation effect. Inline means storage within the enclosing value or its explicitly supplied destination; it does not mean physical machine stack. An inline array in an actor continuation, heap object, arena or static object remains inline. No implicit boxing, separate backing buffer, or host GC allocation is permitted by the strict inline profile. Unsupported layouts/element shapes must reject rather than quietly box. Element operations, surrounding object allocation and destructors have separately checked effects.

| Kind | Capacity | Storage target | Mutation |
|---|---|---|---|
| Tuple<T...> | fixed arity | inline fields | existing qualifier/ownership rules |
| Array<T,N> | fixed compile-time N | inline slots | exclusive element write, never resize |
| Array<T> | fixed per value | existing dynamic extent/layout contract | existing checked writes |
| FixedVector<T,N> | 0..N live elements | inline slots and live length | bounded owned growth |
| GrowableVector<T> | runtime | allocator-backed contiguous buffer | exclusive owned growth |
| SmallVector<T,N> | runtime | N inline slots, explicit allocator-backed spill | exclusive owned growth |
| Vector<T> | runtime logical length | persistent storage; static constexpr allowed | existing nonmutating updates |
| List<T> | existing profile | no new representation promise | existing profile |
| Slice<T> / StridedSlice<T> | runtime extent | borrowed view, no separate payload allocation | existing borrow rules |

GrowableVector is a candidate name, not an alias of Vector or List. Preserve Vector's persistent immutable v1 contract, including const Vector and appended/updated/removed_at, rather than granting an in-place writer merely through mut. Existing List contracts disagree on persistent versus growable behavior; reconcile before changing List. Existing Array<T> is not retroactively made statically sized. Array<T,N> is a proposed const-generic specialization; check declared formals and distinguish it from named layout parameters. Existing AoS/SoA/AoSoA rules remain applicable to admitted shapes. Tuple syntax/Unit rules follow the latest unit-tuple-record-v3, not older empty-tuple examples.

## 2. Literal and type admission

Existing bracket literals retain their documented context and inference behavior; no default change from List to Array, no guessing an overload, no automatic array-to-vector conversion. With a definitive compatible expected type, candidate Array<T,N>, FixedVector<T,N>, GrowableVector<T> and SmallVector<T,N> accept brackets. N is a nonnegative compile-time integer within the target's representable layout budget. Array requires exactly N elements; FixedVector requires at most N. N=0 admits only empty inline payload. Empty literals still require sufficient type context. Evaluate each element once in source order; construction failure cleans up initialized owned elements exactly once. For non-Copy elements, require the existing legal move/copy/loan rules. A const binding requires existing constexpr and deep immutability proofs; no runtime fallback. No implicit heap promotion on append or overflow.

## 3. Storage and ownership obligations

For fixed inline collections, check layout size, stride, padding and alignment using checked arithmetic before materialization; include length/initialization metadata and target size limits. Zero-sized elements still require logical bounds and initialized-element lifetime accounting. Runtime lengths cannot exceed capacity. Slots [0,len) hold initialized elements; [len,capacity) are not readable or droppable. An operation that is denied for capacity, bounds, allocator failure, ownership or budget must preserve the source collection's live elements and logical length; release any temporary allocation exactly once. Candidate try_push returns a checked failure, preserving ownership of the rejected input; result/error shape follows existing error/ownership contracts before implementation. Pop/remove return owned values or a checked empty/bounds outcome, not a dangling loan.

Multiple read loans or one exclusive write loan follow the existing borrow contract. Structural modification (including reserve/relocation, spill, length change, and owner move/drop) is denied while any incompatible live loan exists; reject before mutation. No stale view after relocation, no implicit loan extension across suspension, no actor-boundary escape or borrowed alias laundering through Option/Result. No allocation or user callback is required for a primitive checked bound decision. A zero-capacity growable vector may use a non-dereferenceable sentinel, not a real allocation.

Allocator-backed types may use a heap, arena, pool, region or actor-owned allocator. A caller-supplied or static destination is possible subject to lifetime/authority. Allocator parameters are future declared generic formals, not arbitrary named metadata. Growth checked against capacity, representable byte extent and quota; allocate/copy-or-move/publish/reclaim in a failure-atomic protocol, with ownership-safe rollback or a proven infallible move phase. SmallVector never spills without admitted allocation authority. Inline layout alone is not a guarantee of no-allocation for the whole function. Strict no-allocation claims require transitive effect and backend evidence; allocator-backed does not mean GC-backed.

## 4. Compiler representation and portable acceptance

Retain distinct nominal collection kinds, const extent and layout through AST/HIR/MIR/type identity, overload resolution, ABI lowering and emitted code. Do not erase Array/List/Vector/Slice to ListType or collapse FixedArray to Tuple. First implement scalar Array<T,N> and FixedVector<T,N> with explicit capacity and no allocation; then non-Copy ownership, borrowed slices, actor/suspension cases, allocator-backed growth and hybrid spill. All seven native/managed/browser lanes (Java, Rust, LLVM, Forge, .NET, Cranelift, JS), standalone Wasm and specialized backends must record their real profile separately. Unsupported valid forms fail closed without executable output. JVM/JS objects are not evidence of inline allocation-free guest behavior; require actual backend-specific representation and allocation evidence.

Conformance target cases: zero capacity; exact fixed length vs mismatch; bounded fill and overflow; pop empty; no read outside live prefix; checked layout overflow; loan blocks structural change; non-Copy move and failed push ownership; allocator failure rollback; spill boundary N/N+1; frozen Vector source unchanged; distinct type identity and unchanged legacy inference; actor/continuation lifetime and zero-GC/no-allocation checks. Negative cases must fail for intended reason. See accompanying host-only model, not a compiler or formal implementation proof. Guest evidence must bind compiler head/tree, exact fixture, target/toolchain, executed positive/negative tests, allocation instrumentation and run receipt. Zero-step CI is NOT_EXECUTED.

## 5. Integration dispositions (initial triage; not a merge audit)

- [Persistent Vector contract](persistent-immutable-collections-v1.md), [literal contract](inline-collection-literals-v1.md), [slice contract](collection-slice-spread-v1.md), [named layouts](../spec/27-collection-layout-named-generics.md): preserve their existing scope; clarify rather than override.
- [Rust #491](https://github.com/atto-lang/atto-source.rs/pull/491): retain bounded immutable Vector implementation; no writer graft.
- [Java #532](https://github.com/atto-lang/atto-source.java/pull/532): complementary type identity and tuple metadata; resolve kind erasure in that implementation lane. [Java #522](https://github.com/atto-lang/atto-source.java/pull/522): reconcile library APIs before modifying Vector/List.
- [Spec #323](https://github.com/atto-lang/atto-spec/pull/323) and [#324](https://github.com/atto-lang/atto-spec/pull/324): no new product or Record delimiter semantics.
- [Conformance #860](https://github.com/atto-lang/atto-platform-conformance/pull/860): complementary ADT/type identity/ring reference tests; do not duplicate or promote its guest receipts.
- Legacy layout [#77](https://github.com/ores-truffle-oreslang/attolang-language-spec.md/pull/77) and collection loans [#21](https://github.com/ores-truffle-oreslang/attolang-language-spec.md/pull/21): retain checked layout and borrow provenance; do not introduce competing semantics.

Open decisions: canonical mutable-vector name, exact checked API result types, List mutation profile, static/region allocator spellings, target-specific size budgets. No backend support or independent approval claimed.

## 6. Failure-atomic relocation and Ref32 ABI reconciliation

Follow [control/actor unmanaged memory](control-and-actor-unmanaged-memory-v1.md): a Ref32 is an encoding-scoped logical locator, not necessarily a raw byte offset. For offset8_plus_one, zero is null and aligned byte offset o encodes as o/8+1; the largest encodable start is 34,359,738,352 bytes, not 4 GiB. Check object extent against actual heap capacity, quota and type independently. The current control_generation12_slot20_v1 encoding is a slot+1/generation pair, not a scaled offset; require matching ABI ID, domain, issuer/epoch, liveness and generation. Never promise larger heaps merely because an encoding can represent a start. Native stack and continuation references have their own lifetime rules.

Before relocation, validate incompatible loans, layout and quota, generation exhaustion, ownership and destination identity. Budget the peak live allocation (old + replacement + other live charge), including scratch/metadata when applicable, rather than the eventual net charge. Reserve and prepare while the old object remains authoritative. On precommit failure or cancellation release the reservation exactly once and keep the descriptor, logical element order, generation and live ledger unchanged. For non-Copy values require either a proven reversible transfer or an infallible exclusive commit; no user callbacks, cancellation, fallible bookkeeping or suspension between first irreversible move and publication. Publish the new descriptor once, then retire the old allocation once. A postcommit cancellation request is not a rollback result. Generation exhaustion fails or retires, never wraps into a live identity. Actual synchronization, drop behavior, allocator fragmentation, stale aliases and unwinding need implementation-level proofs.

Reference evidence: tests/collection-relocation-reference-v1.mjs exercises bounded abstract scalar/unique-ID states and simulated fault points, not actual memory relocation. tests/collection-relocation-v1.smt2 checks integer arithmetic and assumed atomic transition equations (12 UNSAT proof obligations and 3 SAT controls with Z3 4.13.3). The equal-word control illustrates a necessary domain-witness check, not a proof of domain enforcement. The model deliberately assumes atomic commit and does not certify concurrent cancellation, non-Copy destructor behavior, or backend code. For real parity require independently compiled guest and allocation receipts across all applicable backends; inline arrays must not silently spill to heap.
