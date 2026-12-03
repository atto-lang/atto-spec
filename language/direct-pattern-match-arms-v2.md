# Direct first-class Pattern match arms — candidate v2 (2026-12-03)

Follow-up to merged #349 (first-class Pattern values), #350 (compile-time membership), and #301 (guards and aliases). Source request: https://chatgpt.com/share/6b11c25b-9e7c-83ea-b157-2d88a689d75e . This amendment is a proposed semantic contract, not current compiler support.

## Requested surface

```atto
const Pattern[] patterns = [on "foo", is int, implements Foo];

match<int> x over
    on "hi" -> 0,
    patterns[0] -> 1,
    patterns[1] -> 2,
    patterns[2] -> 3,
    Some(v) -> 4,
    None -> 5,
    _ -> -1
end
```

The example assumes a subject domain admitting these patterns, a declared interface Foo, and compatible arm results. Its literal `Some(v) -> 4` deliberately does not use v. This amendment proposes ordered selection for this exact mixed-arm `over` form, which must be reconciled with #301 and #349's existing overlap checks before enabling it: the conservative initial implementation uses explicit `match first` for overlaps or opaque descriptors, while disjoint provable forms may use ordinary match. Do not silently weaken ordinary match disjointness, specialization, or legacy exclusive semantics. Preserve the exact requested form as a pending acceptance case rather than claim that the conservative initial implementation satisfies it.

## Contextual grammar and resolution

* `on expression` constructs a value-equality pattern. A bare literal/value expression is not an implicit equality pattern. Inline `is T`, `implements I`, constructor patterns, wildcard and existing structural pattern productions are distinct AST kinds.
* At top-level arm position a bare name, indexed access, or other admitted expression denotes a stored descriptor only if its static type resolves to the canonical Pattern abstraction. Do not reinterpret a bare unknown name as a catch-all binder, implicit value comparison or type test. Nested constructor binders remain lexical syntax; explicit subject alias productions are unchanged. Initially admit names and indexed access; calls/projections are later gated by ordinary effects, ownership and evaluation rules.
* Bare Some(v), None, Ok(v), Err(e) use resolved nominal constructor identity and arity in pattern context, not invocation or an Option/Result value. Preserve established constructor spellings and legacy prefixed forms during migration. A collision between a constructor and a descriptor name must be resolved by explicit qualification or diagnosed, not runtime guessing.
* In a contextual Pattern construction, Some(_), None and nested closed constructor patterns are candidates for genuine immutable descriptors; outside that context Some(42) and None remain ordinary Option values. Some(on 42) is an explicit literal subpattern. A stored descriptor cannot introduce lexical binders in a future arm; reject unbound captures in a descriptor or require a separate typed extraction API (not part of this slice). No implicit conversion Option/Result to Pattern.
* For the new surface, `on p` where p resolves to Pattern is redundant/invalid as descriptor application, with a positioned diagnostic recommending p alone. Preserve existing admitted legacy `on Some(...)`, `on None` and `on _` semantics; a compatibility warning and formatter migration are separate decisions, not blanket token removal. Explicit on ordinary value variables remains equality matching. Keep ordinary `in` semantics unchanged; no implicit pattern-list membership or general matches API is introduced.

## Typed lowering and dispatch

Lower to distinct inline pattern nodes, typed stored-descriptor applications, constructor patterns, and lexical binders. Evaluate subject once. In ordered match, reach arms in source order, evaluate each reached descriptor expression once (including checked array index once), evaluate its matcher once, evaluate a guard only on success and at most once, execute only selected arm; later arms remain unevaluated. Index/type/lifetime failures follow ordinary checked failure semantics, not mismatch. A dynamic descriptor has no implicit captures or arm body; an explicit alias may borrow the subject under #301. Failed guard or mismatch does not publish partial bindings or commit moves. Preserve cleanup, nonlocal exits, effect checks and suspension restrictions. Unknown descriptors/guards cannot establish coverage or disjointness; require fallback and existing ordered form where proof is unavailable. Never treat an empty array or descriptor as wildcard.

Use canonical type/interface/constructor identity, existing equality domains, and immutable descriptors; no reflection, runtime parsing, arbitrary user matcher execution or host eval. Closed compile-time descriptors lower to direct tests and may live in immutable static or inline storage. Dynamic arrays follow #349's allocator, checked bounds, ownership and lifetime obligations. No hidden tracing, mandatory JIT, implicit boxing or actor transfer. Allocation-free dispatch and strict AOT must be demonstrated on actual backends, not inferred from the host model.

## Independent guest acceptance matrix (all NOT_EXECUTED)

| Case | Requirement |
| --- | --- |
| stored-index | Exact mixed declaration; constant indexed arms distinguish "foo", other string, int and implementing nominal type |
| stored-name | Pattern parameter and local alias apply directly; bare scalar variable rejected |
| inline | on "hi", is int, implements Foo, wildcard retain distinct semantics |
| option | Some(v), None; returned v has payload type and scope only in matching arm |
| result | Ok(Some(v)), Ok(None), Err(e); nested nominal tags and exhaustiveness |
| contextual | Option construction distinct from closed Some(_)/None Pattern construction; reject stored Some(v) capture |
| overlap | exact requested over form pending reconciliation; explicit ordered first-match form must preserve priority; ordinary match must not silently accept ambiguous overlap |
| evaluation | subject once; reached index/descriptor once; unvisited descriptors/guards never execute; false guard falls through |
| failures | out-of-bounds index is checked failure, not wildcard or fallthrough; unknown interface/constructor/arity and Pattern domain mismatch rejected |
| compatibility | legacy on constructor and on _ round trip unchanged; redundant on stored descriptor diagnosed; on scalar variable remains equality |
| coverage | opaque descriptor-only match rejected; fallback accepted with ordered form; nested Option coverage and partial payload counterexample |
| ownership | mismatch/false guard cannot consume subject or leak binders/loans; reject stale loans and implicit actor transfer |
| formatter | preserve distinction among bare descriptor, constructor, literal on, legacy prefixes, guards, annotations, nested expressions and arm separators |
| parity | execute same fixtures in Java, Rust, LLVM, Forge, JS, Wasm, .NET, Cranelift; pin compiler/source/tree/toolchain, show actual guest output or positioned negative and no artifact; strict AOT and allocation measurements separately |

Host model tests cover only finite, already validated, scalar/tagged constructors and ordered selection; no parser, interface subtyping, actual numeric equality widening, compiler refinement, ownership, guest, or formal proof is implied. Integrate with conformance #750/#751 and compiler tracking issues rather than duplicate those workstreams.
