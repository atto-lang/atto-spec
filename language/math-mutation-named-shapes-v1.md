# Mathematical mutation and named shape arguments v1

**Status: PROPOSAL / HOST MODEL ONLY / NOT GUEST EXECUTED.** This is a narrow companion to [numeric semantics](numeric-semantics-v1.md), [checked i64](checked-i64-arithmetic-v1.md), [const generics](opaque-newtypes-bounds-const-generics-v1.md), [bitwise/stream operators](bitwise-and-stream-operators-v1.md), and [named collection layout](../spec/27-collection-layout-named-generics.md). It does not supersede any ratified grammar. Reconcile existing implementations before expanding this proposal.

## Explicit mutation

Owner direction: preserve explicit `set x <- x+y` and investigate convenient compound assignments. Proposed arithmetic spelling (where a writable destination is legal): `set x += y`, `set x -= y`, `set x *= y`, `set x /= y`. Confirm current grammar and formatter compatibility; do not remove previously admitted bare forms or require a migration in this proposal. Do not introduce %=, ^=, <<= or >>= as new canonical operations: use named Integer.rem/Integer.mod and existing bitwise contract (&=, |=, ^^=, <<<=, >>>=, ashr=). Single ^ is a return shorthand; two-angle operators are directional I/O. No new user-defined operator overload policy.

A compound update resolves its typed place and bounds exactly once, reads the old value, evaluates RHS exactly once in lexical order, applies existing checked arithmetic and result type checking, and commits one write only on success. This sequence is a candidate refinement of the current effect rules, not an authorization to suspend with a live exclusive loan. Reject immutable destinations, conflicting loans, unsupported effectful place expressions and unproved suspension/reentry. On arithmetic failure the destination is unchanged; already-completed unrelated RHS effects are not rolled back. Ordinary typed throws remain catchable; no new panic semantics. No implicit atomicity or lost-update protection: shared state requires an appropriate existing guard/atomic operation. For bulk updates require preflight, logical index order, alias validation and failure-atomic publication per numeric v1; if no proof or implementation exists reject rather than partially write.

## Named compile-time shape binding

Use the existing illustrative declaration Matrix<T, const usize R, const usize C>. Therefore `Matrix<f64, R=3, C=4>` and `Matrix<C=4,T=f64,R=3>` are equivalent to `Matrix<f64,3,4>` after canonical binding; R and C are the declared formal names, not arbitrary metadata. Positional arguments precede named ones. Reject unknown/duplicate/missing names, wrong kinds, runtime dimensions, overflow and layout-budget violations. Ordinary runtime named calls use colon, e.g. `math.exp_decay(position, target, rate: 12.0, dt: elapsed)` (API name illustrative); generic actuals use equals. No general symbolic solver claim.

For first implementation prefer statically typed named math operations, e.g. matmul(a,b), rather than silently introducing general operator overloading. A (R,K) times B (K,C) produces (R,C) with checked dimensions; a compound write-back cannot alter the destination nominal shape. Multiplication uses existing logical row/column/inner order and checked intermediate results. A rejected shape must not allocate a guest output or execute a math kernel. Distinguish logical shape from layout and placement. Exact matrix operator syntax, API namespace and zero dimensions remain separate decisions.

## Conformance and proof obligations

1. Actual parser and formatter round-trip for set and named generics, no collisions with return, shifts, channel I/O or generic closers.
2. Dynamic checked arithmetic at each supported width: successful single-store, zero divisor, minimum divided by -1, intermediate overflow, failure with unchanged destination. Separate constant overflow from guest failure. Instrument observable place/index/RHS counters, bounds, borrow conflicts and suspension.
3. Canonical specialization identity for positional and named arguments, reject bad names/kinds and shape mismatch; prove checked layout products. Check mismatched matmul and wrong-shape write-back before codegen.
4. Real scalar and matrix guests; compare exact compiler and fixture heads across Java JVM/native, LLVM, Rust, Wasm, JS, .NET NativeAOT, Forge, Cranelift and HDL where advertised. Explicit UNSUPPORTED or NOT_EXECUTED for narrower profiles.
5. Formal methods: finite model below is only an abstract host reference. Next: independent bit-vector SMT proof for actual lowering at i64, typed place/effect trace equivalence, failure atomicity for bulk updates, and compiler-produced IR/guest evidence. Mutation-test the verification gate against duplicated place evaluation, dropped overflow checks and premature publication.

## Overlap audit and qualification

Known candidates: [Rust named scalar generics #604](https://github.com/atto-lang/atto-source.rs/pull/604), [Rust named integer arithmetic #2017](https://github.com/atto-lang/atto-source.rs/pull/2017), [LLVM checked arithmetic #2123](https://github.com/atto-lang/atto-source.llvm/pull/2123), [JS differential corpus #958](https://github.com/atto-lang/atto-source.js/pull/958), [.NET math #1024](https://github.com/atto-lang/atto-source.net/pull/1024), [.NET dimensions #397](https://github.com/atto-lang/atto-source.net/pull/397), [Java guest #3457](https://github.com/atto-lang/atto-source.java/pull/3457). Existing numeric v1 also identifies Java #1329/#748/#742; retain unique behavior and resolve decimal-policy conflicts before adoption.

Host-only model: `node tests/math-mutation-named-shapes-reference.mjs`. It enumerates all pairs of signed 8-bit inputs for four operations, positive dimensions 1–8, and a bounded named binding subset. The test is not a compiler, general theorem, floating-point proof, or evidence of actual guest execution. Model uses i8 and positive dimensions for finite exploration; these do not change the existing width or zero-dimension contracts.

No private source transfer is needed for this reference model. Do not interpret successful host tests as backend parity or authorize a cross-org source mirror without independent exact-source and destination policy evidence.

## Symbolic reference qualification (2026-12-13)

Run `z3 formal/math-mutation-i64-reference.smt2` from repository root. Expected ordered output: five unsat, then five sat (all ten queries must complete; unknown/error is not a pass). Z3 4.13.3.0 locally returned exactly that sequence through its SMT-LIB C interface. Proofs cover all 64-bit operand bit patterns for signed addition/subtraction guard equivalence to exact 65-bit arithmetic, and all 128-bit intermediates for the range/sign-extension equivalence (usable after exact wide multiplication). Two abstract publication queries check success and failure transitions. Five satisfiable controls exhibit guard/truncation/publication defects. These are not proofs of division lowering, multiplication implementation, alias safety, actual emitted IR, or any backend's compiler; the abstract publication invariant follows from the modeled transition, not an implementation trace. No solver is required in the compiler runtime.

Exact prior head CI: [spec lint run](https://github.com/atto-lang/atto-spec/actions/runs/49181831107) passed 36 linter tests and 13 mutation tests, then reported 43 existing-path chapter/example findings and skipped reference execution. Do not suppress these gates. [JS integration run](https://github.com/atto-lang/atto-source.js/actions/runs/48397101002) actually executed and failed the Rust-only tooling check (85 Python policy findings); not a zero-step runner outage. These require semantic repair, not carrier bypass.

## Bounded sequential trace refinement

The [trace model](../formal/math-mutation-trace.smt2) independently derives stage counters and first-execution positions from a six-transition abstract state machine, then checks them against a separate source-order contract. The reference terminates in success or failure; a failed destination check prevents RHS evaluation, a failed RHS prevents computation, arithmetic failure prevents publication, and success writes exactly once. Five altered transition/counting rules must each violate the contract. Run `z3 -smt2 formal/math-mutation-trace.smt2` and compare complete output with `formal/math-mutation-trace.expected.txt`. Z3 4.13.3.0 replayed all five UNSAT and five SAT results locally, model blob 3d2d6d0863949ee29454d1ab578e66b0f9c94473. This bounded sequential model abstracts validation and arithmetic as booleans; it does not prove compiler implementation, concurrency, rollback of RHS side effects, or borrow validity across suspension.

## Owner-approved value-producing explicit set (2026-12-13)

The owner has now approved `let mut x = 0; set x++; set x += 1; set x <- x+1;` and value-producing `let y = set x++;`, including prefix/postfix increment/decrement, compound results and arrow assignment results where ownership permits. This supersedes the **provisional statement-only** restriction for plain `set` in the November 27 binding profile (not a claim of implementation). Existing `set!` and legacy `set x = e` spellings require coordinated compatibility tests; do not remove them by implication. The new strict counter/update profile rejects bare `x++` and `x += 1`. Ordinary binding `=` stays; `<<` remains directional I/O, never a new binding delimiter. The existing `let` rebinding and `mut` referent-access axes remain distinct.

| Source (independent initial x=10) | Produced value | Final x |
| --- | ---: | ---: |
| `let y = set x++;` | 10 | 11 |
| `let y = set ++x;` | 11 | 11 |
| `let y = set x--;` | 10 | 9 |
| `let y = set --x;` | 9 | 9 |
| `let y = set x += 5;` | 15 | 15 |
| `let y = set x -= 5;` | 5 | 5 |
| `let y = set x <- 20;` | 20 | 20 |

Standalone forms discard the result, not any error obligation. Prefix/postfix increment/decrement use the target's checked arithmetic policy. Compound and arrow assignment produce the committed value; postfix produces the captured old value, never a second load. Parentheses in `(set x++) * 2` explicitly delimit the mutation. Proposed parser restriction pending full grammar reconciliation: use parentheses for mutation nested in larger expressions; reject ambiguous chains instead of inferring order. Existing modulo/remainder and bitwise operator contracts are not silently changed by this amendment.

Initial lowering candidate: resolve writable place once (including receiver/index/bounds); reserve exclusive authority; read old value once for read-modify-write only; evaluate RHS once (no RHS for ++/--); perform checked arithmetic/type conversion; commit exactly once on success; expose old/new result only after successful commit. Arrow replacement does not semantically read the old value to compute the new value, but still performs existing owned-value destruction. Reject moved/fixed/read-only targets, overlapping loans, unproved reentry/suspension, or non-Copy consumed values until a separately verified ownership result policy exists. Failure does not publish a destination write; unrelated completed RHS effects are not rolled back. No implicit atomics, suspension, cloning, actor-state authority or heap allocation guarantee. Guarded actor state and shared mutation continue to require their existing contracts.

Proposed qualification: parser/formatter round-trip, prefix/postfix results, discarded result, arithmetic failure, RHS failure, exactly-once index/receiver/RHS, read vs write capability, alias and lifetime negatives, no illegal output, and checked AOT guest execution across Rust, Java, LLVM, .NET, Forge, independent Wasm, JS, Cranelift and other supported profiles. A narrow scalar backend may reject unsupported target shapes before codegen rather than falsely claim parity.

Executable bounded reference: `node tests/set-expression-reference.mjs`. Independently compares Number-based staged semantics with a BigInt oracle for all signed i8 operands, valid/invalid place, RHS success/failure, consumed/discarded result. Expected 2629632 comparisons (468464 successful, 2161168 failure transitions) and all 9 semantic mutants detected. This is abstract finite host-model evidence only; no actual guest, parser, optimizer, borrow checker, concurrent execution or compiler refinement proof. Exact-head material CI and independent verification remain required.
