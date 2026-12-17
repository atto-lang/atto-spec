# Lazy runtime error references and source provenance v1

**Status: PROPOSED / TARGET ONLY.** This document defines a cross-compiler target. It does not certify implementation or guest-runtime parity in any atto-source.* repository.

## 1. Purpose and scope

AttoLang runtime errors must be able to identify the original logical source file, source line/column, and resolved routine, including when the failing code has been AOT compiled, JIT compiled, optimized, inlined, deoptimized, or resumed on another scheduler carrier.

The runtime should expose a compact error-site reference instead of repeatedly serializing a full JSON object or formatting a long UUID. The reference must resolve to the exact source metadata for the artifact that produced it.

This contract applies to every compiler or source implementation in the atto-source.* family, present and future. Each backend owns its own frontend, IR, optimization and code-generation implementation. The contract does not require a shared parser, AST, MIR, optimizer, or runtime.

This document complements, and does not replace:

- [Chapter 07 — Errors and failure](../spec/07-errors-and-failure.md), which governs guest failure semantics.
- [Chapter 09 — Modules, packages, import resolution and AOT](../spec/09-modules-and-aot.md), which governs canonical source-unit identity and package paths.
- [Chapter 27 — Stable source identity, structured logs and AOT/JIT tracing](../spec/27-telemetry-source-identity-and-tracing.md), which governs stable routine/site IDs, trace context, descriptor tables, and JIT/AOT provenance.
- [Portable compiler diagnostics v1](compiler-diagnostics-v1.md), which governs source diagnostics emitted by the compiler rather than errors raised by executing guest code.

It does not change the semantics of throw, raise, panic, trap, Result, Option, cancellation, or supervisor escalation. Error metadata must never change the original error kind, nominal type, payload, propagation, or handling behavior.

## 2. Identity domains must remain separate

The following identifiers are not interchangeable:

| Identifier | Lifetime and scope | Meaning |
| --- | --- | --- |
| routine_id | Stable source identity | Logical callable, including its qualified package identity and overload signature |
| site_id | Stable source identity | Exact source site, maintained by the checked-in source identity registry described in chapter 27 |
| source_span_index | One immutable build/source-map bundle | Compact index into that build's source-span table; not an OpenTelemetry span ID |
| build_id | One exact compiled artifact/source mapping | Binds source metadata to the artifact and its source revision |
| code_generation_id | One runtime/JIT or hot-loaded code generation | Identifies generated code version; it is not a source identity |
| error_ref | One source site within one build | Compact lookup key lazily materialized when that site first produces a runtime error |
| error_event_id | One individual failure occurrence, if needed | Distinguishes repeated occurrences; it is not an error-site or source identity |
| trace_id / span_id | Runtime tracing context | Standard distributed trace and span identities; never substitute them for source IDs |

Chapter 27's stable routine_id and site_id remain source-time identities. They MUST NOT be generated randomly by JIT compilation or regenerated for each execution. This proposal adds error_ref as a separate, compact runtime-facing reference.

A line number is useful diagnostic metadata but is not a durable identity: inserting lines changes it. The stable site_id identifies the logical source site; the build-specific source map resolves that site to the exact file and line for a particular build.

## 3. Source provenance contract

### 3.1 Canonical source unit

Every source location MUST refer to the verified logical source-unit identity selected by the chapter 09 resolver. For ordinary package source this is a normalized, package-relative, slash-separated path.

Absolute workstation paths, symlink aliases, drive letters, host working directories, and unverified filesystem paths MUST NOT become portable source identities. Source-path privacy policy may omit or redact the path in a distributed artifact, provided an authorized sidecar retains the mapping.

### 3.2 Source spans

Each compiler MUST preserve source spans against the exact original UTF-8 source bytes. The canonical source range is a zero-based, half-open byte interval: start_byte inclusive and end_byte exclusive. This aligns with the portable compiler-diagnostics contract.

Line and column are one-based display coordinates derived from the exact source snapshot and its line-start table. They MUST NOT be reconstructed from generated native-code offsets, backend stack-trace text, or normalized text. CRLF bytes and Unicode boundaries must be handled consistently with the compiler-diagnostics contract.

A source-span record must identify at least:

- the canonical source unit;
- the original source byte range;
- the resolved logical routine identity;
- the stable site_id when the location is a registered source site;
- the macro/generated-source expansion ancestry when applicable.

A compiler may use compact integer handles internally. It MUST retain enough immutable metadata to resolve those handles after optimization and code generation.

### 3.3 Routine identity

The routine name comes from semantic name resolution, not from the JIT's generated machine-code symbol, host-language method name, mangled linker symbol, or current stack frame.

The logical routine identity includes the qualified source/package name and the resolved overload signature. Generic specializations and JIT clones may have separate implementation/code-generation identities, but they retain the originating logical routine_id and site_id.

For a failure raised in a callee, the callee's failure origin remains primary. Caller frames are supplementary propagation/inlining information; they MUST NOT overwrite the original routine or source location.

### 3.4 Generated code, macros, and inlining

Generated and macro-expanded instructions MUST retain an origin chain sufficient to identify both the generated/definition location and the user invocation location. A backend MUST NOT collapse distinct macro invocations into one source site merely because they share a macro definition.

Inlining, specialization, tail-call transformation, code motion, deoptimization, and JIT recompilation MUST preserve the logical source origin of each error-capable operation. If the backend can report an inline stack, it SHOULD preserve the logical call-site chain as related frames.

If a location genuinely has no guest source origin (for example, an opaque foreign/native operation), the runtime reports an explicitly unknown/foreign origin plus the guest boundary callsite where available. It MUST NOT fabricate a guest line or routine name.

## 4. Compiler pipeline requirements

The source origin is captured before lowering and travels with the operation that can create or propagate a guest failure.

| Stage | Required information |
| --- | --- |
| Lexer/parser | Exact source-byte ranges and canonical source-unit identity |
| Name resolution/type checking | Logical routine identity, overload signature, macro/generated-source origin, stable routine_id/site_id association |
| HIR/MIR or backend-owned IR | A compact source-origin handle on explicit throw/raise/panic and every instruction that can create a checked/runtime guest error |
| Optimization | Preservation or deliberate composition of source origins through inlining, code motion, specialization, and control-flow rewriting |
| AOT emission | Immutable build_id-bound source file, routine, span, and source-site metadata |
| JIT compilation | Copy/retain the source-origin handle from the input Atto IR or bytecode; do not infer it from generated symbols or native PCs |
| Runtime/deoptimization | Map code-generation ranges to the original logical source origin and retain any required inline/deoptimization chain |

The source-origin handle is compiler metadata. User code does not need injected constants, annotations, or JSON objects at every error site.

The AOT/JIT boundary MUST carry the metadata needed by the JIT. A JIT compiler can know the file, routine and line because the frontend already recorded them and the JIT input IR preserves the source-origin handle. It does not need to reopen source files or reverse-engineer machine code.

Native debug information (for example, DWARF, LLVM debug metadata, IL sequence points, Wasm source maps, or engine source sections) may supplement the Atto source map. It MUST NOT be the sole source of portable Atto error identity, because debug information can be stripped, rewritten, or represented differently by each backend.

## 5. AOT artifact and source-map bundle

An AOT artifact MUST bind its source metadata to an immutable build_id and exact artifact/source revision. The metadata bundle contains logical file identities, routine identities, source spans, source-site registry references, and any backend code-range mappings needed for runtime/JIT diagnostics.

A simplified conceptual entry is:

    {
      "schema": "atto.runtime.source-map.v1",
      "build_id": "build-digest",
      "source_span_index": 42,
      "file": "src/foo/bar.atto",
      "start_byte": 818,
      "end_byte": 842,
      "routine_id": "rid_...",
      "site_id": "sid_...",
      "routine_name": "package.module.routine"
    }

This is a metadata model, not a mandated physical file layout. A backend may emit the table in the artifact, a custom section, a sidecar, or a combination. If source paths are stripped from a production binary, the sidecar must be immutable, independently addressable, and bound to the exact build/artifact digest. A stale or mismatched sidecar MUST be rejected rather than used to report a plausible but incorrect line.

The build/source-map bundle should include a line-start index or equivalent so line and column can be derived without embedding repeated path and line strings in every instruction record.

## 6. Lazy compact error references

### 6.1 Runtime behavior

The compiler preserves compact source-origin metadata, but it does not need to pre-generate a printable UUID or serialize JSON for every possible error site.

When an error is actually created, the runtime obtains the source-origin handle from the failing operation and resolves it against the current build's immutable source table. It then materializes a compact error_ref. Formatting and allocation occur only on the error path, never on ordinary successful execution.

The first occurrence at a source site may populate a bounded in-process intern/cache entry. Later occurrences reuse the same error_ref. The reference identifies the source site, not an individual event. If per-occurrence identity is required, attach a separate error_event_id.

The error origin is the first guest operation that actually raises or creates the failure (explicit throw, checked arithmetic/bounds failure, runtime intrinsic, or equivalent). Propagation, catch, rethrow, actor supervision, and task boundaries may add related frames or escalation records but MUST preserve the primary origin.

### 6.2 Artifact-scoped Base62 reference

The default v1 reference is artifact-scoped: a compact unsigned descriptor/index from the build's source metadata is rendered in Base62 only when an error needs to be exposed. A recommended textual form is er_<base62-index>.

A 64-bit index needs at most 11 Base62 characters (plus any textual prefix). Smaller per-artifact indexes produce shorter references. Base62 is reversible integer encoding, not hashing or encryption. The token is a lookup key; it does not contain the JSON payload.

Resolution uses the pair (build_id, error_ref) to find the immutable source record and reconstruct fields such as file, line, column, routine name, routine_id and site_id. A build_id is required because the same stable site_id can resolve to different line numbers in different source revisions.

The runtime MUST NOT claim that an artifact-scoped token is globally unique when the build_id is omitted. If a transport needs a globally addressable token, it may add a registry-assigned global primary-key alias.

### 6.3 Optional database or Redis registry

A persistent registry may mirror artifact-scoped references into a database or Redis so that external services can resolve them without downloading the source-map sidecar. A relational implementation may use a 64-bit primary key rendered as Base62, with a unique constraint over the registry namespace, build_id and source_span_index (or its equivalent).

The persistent row maps the compact key to a versioned structured record, for example:

    {
      "schema": "atto.runtime.error-site.v1",
      "build_id": "build-digest",
      "error_ref": "er_1Z",
      "file": "foo/bar",
      "line": 55,
      "column": 3,
      "routine_name": "routine",
      "routine_id": "rid_...",
      "site_id": "sid_..."
    }

Concurrent first failures at the same site MUST converge on one mapping through an atomic get-or-create/unique-key operation. A truncated hash MUST NOT be treated as reversibly decodable; if hashes are used as secondary fingerprints, collision detection and exact-key verification are mandatory.

The guest error path MUST NOT perform unbounded network I/O, blocking database calls, disk writes, or remote Redis operations. The preferred design is to emit the artifact-scoped reference immediately and persist/replicate its mapping through a bounded asynchronous registry/export path. A hard-real-time or CONTROL path must use preallocated/bounded metadata and must not wait for registry availability.

The persistent registry is an index/cache over the authoritative build/source metadata, not permission to guess missing source locations. Registry outage MUST NOT change the guest failure's kind, payload, or propagation semantics. The artifact-scoped reference remains resolvable from the build-bound source map.

## 7. Coexisting tracked, compile-time and runtime instrumentation

AttoLang MUST support three complementary sources of logging/tracing/instrumentation metadata. They share one event model and source-provenance contract, but their identities have different lifetimes. One source must not overwrite, impersonate or silently replace another.

### 7.1 VCS-tracked source instrumentation

Developers may explicitly author logging, tracing and instrumentation calls or declarations in .atto source and commit their stable identities to version control. Examples include explicit log/trace calls, routine annotations, statement anchors, and source-controlled site registry entries.

- A tracked routine/site uses the stable routine_id / site_id contract from chapter 27.
- The ID is stable across builds and executions, subject to the governed source identity and explicit move/rename migration rules.
- Prefer the checked-in .atto.telemetry.ids.toml registry (or its future versioned equivalent); an explicit inline identifier/annotation may be used only where its grammar and profile are admitted.
- The author-controlled event name and semantic payload remain the developer's contract. Compiler-generated instrumentation MUST NOT duplicate a tracked event by silently emitting another event with the same semantic meaning.
- Tracked logging/tracing calls remain valid when automatic statement/call/block instrumentation is disabled. They are an independent, source-authored lane.

These records are the durable, reviewable audit trail. They are not generated anew by a JIT and are not per-invocation IDs.

### 7.2 Compile-time generated instrumentation

A compiler MAY synthesize instrumentation descriptors for source operations selected by a build or instrumentation profile, without requiring developers to add a logging call at every statement, call, or block.

Candidate instrumentable categories include:

- routine entry/exit;
- source statement execution;
- call-site entry/return;
- lexical or control-flow block entry/exit;
- explicit throw/raise/panic and checked/runtime failure sites;
- suspension/resumption, actor-turn and selected lifecycle boundaries.

The compiler assigns compact descriptor indexes while compiling the exact artifact. These indexes are build-scoped implementation details, not durable global source IDs. They are resolved through the immutable (build_id, source map) bundle. When an operation already has a tracked site_id, the descriptor MUST refer to that identity instead of minting a conflicting stable identity. Otherwise the generated descriptor references its source-span/routine origin and remains scoped to the build.

For reproducibility, descriptor ordering and metadata emission SHOULD be deterministic for a fixed source tree, compiler, target and instrumentation profile. Rebuilding under a different compiler/profile or after source edits may produce different descriptor indexes; consumers MUST use build_id rather than assuming descriptor-index stability.

Compile-time instrumentation can be emitted as static calls, guarded branches, patch points or backend-native probes. It does not require a JIT. An AOT build may include no probes, tracked-only probes, or a declared set of generated probes according to its explicit build profile.

### 7.3 Runtime/JIT-generated instrumentation

A runtime MAY add instrumentation dynamically for runtime-generated code or for probes enabled after program startup, where that execution profile supports it.

- A dynamic instrumentation point receives an identity scoped to (build_id, code_generation_id, dynamic_site_index) or an equivalent collision-safe generation-scoped key.
- The runtime allocates/materializes the identity once per dynamic site/code generation, not once per event occurrence.
- When the generated operation has a known Atto source origin, the dynamic descriptor MUST retain its original routine_id, site_id where present, and source_span_index. The dynamic ID identifies the generated probe/code version; it does not replace the original source identity.
- When code is genuinely runtime-created and has no checked source origin, the runtime may assign a generation-scoped dynamic source identity and a declared virtual source URI/name. It MUST NOT fabricate a repository file, line or routine.
- Retired code generations and their dynamic IDs MUST remain distinguishable from later generations. Reusing an integer index in a new generation is permitted only because the generation key changes.
- Dynamic enable/disable, code replacement, deoptimization and safe retirement must not change guest return values, error types, ownership, actor ordering or other language semantics.

A JIT is one possible producer of generation-scoped instrumentation descriptors; it is not the only way. A runtime can also instrument an interpreter dispatch loop, AST node, bytecode VM, or emitted host-language code. No backend is required to implement arbitrary dynamic instrumentation if its target profile does not provide it; it must report the unsupported boundary accurately.

### 7.4 Unified event envelope

Tracked calls, compile-time generated probes and runtime/JIT-generated probes SHOULD feed one bounded event envelope. A conceptual record is:

    {
      "schema": "atto.instrumentation-event.v1",
      "kind": "statement",
      "event_name": "statement.executed",
      "build_id": "build-digest",
      "code_generation_id": "generation-7",
      "routine_id": "rid_...",
      "site_id": null,
      "source_span_index": 42,
      "descriptor_index": 17,
      "dynamic_site_index": null,
      "error_ref": null,
      "trace_id": "…",
      "span_id": "…"
    }

Fields that do not apply are absent or null according to the versioned transport schema. The example is illustrative, not an already implemented wire format.

The identity fields serve different purposes:

| Origin | Identity carried |
| --- | --- |
| Explicit VCS-tracked log/trace/source site | Stable routine_id and/or site_id |
| Compile-time synthesized probe | build_id + descriptor_index + source origin |
| Runtime/JIT synthesized probe | build_id + code_generation_id + dynamic_site_index + source origin when known |
| Lazy error-site reference | Artifact-scoped error_ref + build_id |
| Individual occurrence, when needed | Separate error_event_id |
| Distributed trace context | W3C trace_id / span_id |

An implementation may expose compact Base62 renderings for descriptor/index references at an external boundary. Base62 is an encoding of an integer, not a hash, encryption, or replacement for the source-map lookup.

Instrumentation profiles SHOULD be able to select tracked-only, compile-time synthesized, and dynamic/JIT-enabled lanes independently. Their exact CLI/config syntax is backend/profile-specific until separately standardized. Disabling generated probes MUST NOT disable explicit source-authored logging/tracing calls unless the developer explicitly disables those calls through the ordinary logging API policy.

Instrumentation must preserve normal expression evaluation. Turning off a recorder must not silently skip side effects in ordinary call arguments. Any lazy field capture or conditional evaluation needs an explicit language/API contract. Event queues, field sizes, sampling, formatting and export remain bounded; exporters must never execute on critical guest or supervisor CONTROL paths.

## 8. Backend-specific mechanisms and honest capability boundaries

The portable requirement is the event/identity contract above, not dependence on a particular host JIT. A backend may implement probes in its own Atto IR, AST, bytecode, emitted CIL/JS/Wasm/native code, or runtime dispatch loop. It MUST NOT claim guest-level instrumentation merely because the host runtime can profile its own methods.

### 8.1 Java / GraalVM

For an Atto implementation built on Truffle, the preferred integration is Atto-owned instrumentable nodes with source sections and semantic tags. Truffle instruments can select source sections/tags and dynamically enable supported instrumentations; Truffle bytecode instrumentation also provides an explicit mechanism for runtime-enabled instrumentation operations. The Atto frontend must still attach the correct Atto source origin and stable Atto IDs.

For a non-Truffle JVM execution path, Atto may emit probes into its own generated bytecode or use an optional Java agent/JVMTI class-file transformation/retransformation mechanism where the JVM and deployment policy permit it. That is host-bytecode instrumentation and must be distinguished from an Atto-language guarantee. JVM JIT compilation does not automatically invent Atto source identities or infer the correct guest statement/call/block semantics.

For GraalVM Native Image or another sealed AOT profile, do not assume a running JVM JIT, JVMTI retransformation, or runtime code generation is available. Use tracked calls and statically emitted/guarded probes or explicitly precompiled instrumented variants. Dynamic instrumentation is an optional profile capability, not a universal Java-backend requirement.

### 8.2 .NET / CLR

The Atto .NET compiler/runtime may insert probes into its own emitted CIL and map them back to Atto source spans. This is the portable baseline for CIL execution and does not require the CLR to invent Atto instrumentation.

For an ordinary JIT-enabled CLR deployment, an optional unmanaged CLR profiler can instrument method IL before JIT compilation and, where supported, request ReJIT of already loaded methods. Such a profiler can be used as a dynamic mechanism, but it is an opt-in host integration with runtime/version/platform constraints. It is not automatic behavior of the CLR JIT, and the profiler must preserve the Atto build/source-map and code-generation metadata itself.

For .NET Native AOT, the runtime has no JIT and does not support runtime code generation such as System.Reflection.Emit. Native AOT therefore requires statically emitted probes, tracked calls, or separately precompiled instrumented variants; it MUST NOT depend on CLR ReJIT or dynamic IL generation. Dynamic instrumentation support must be reported as unsupported in that profile unless another independently verified mechanism exists.

### 8.3 JavaScript

The JavaScript backend does not need to depend on the JavaScript engine's JIT. If Atto executes through an AST/interpreter/dispatch loop, it can emit events at Atto-owned node or dispatch boundaries. If Atto transpiles to JavaScript, its own code generator can insert guarded calls and emit a canonical Atto source-map/descriptor bundle.

The JavaScript engine's stack traces and optimization/JIT behavior are host details; they are not a substitute for Atto source provenance. Runtime-created JS or Atto code may use generation-scoped IDs only where its source origin and lifecycle can be tracked.

A restricted transpiler/interpreter subset may not expose all statement, call, block, async or error hooks. The backend MUST mark unsupported categories as UNSUPPORTED/NOT_APPLICABLE for that exact mode rather than guessing from JS line numbers or claiming full instrumentation from emitted source maps alone. Explicit VCS-tracked Atto log/trace calls can still be supported independently of automatic probes.

### 8.4 Other backends

| Backend | Suitable implementation path | Dynamic instrumentation boundary |
| --- | --- | --- |
| LLVM native | Attach Atto origins to frontend/IR operations; synthesize guarded probes and descriptor tables during IR lowering; use debug metadata only as supplementary host data | Optional LLVM ORC/JIT or supported patch-point profile; sealed AOT remains statically instrumented |
| Cranelift | Carry Atto SourceLoc plus canonical Atto source-origin handles through its own IR and code emission | Optional Cranelift JIT generation-scoped probes; a SourceLoc alone is not the full portable source map |
| Forge | Attach origins to Forge IR and emitted code; synthesize probes at its own statements/calls/blocks | Only where Forge's own JIT/dispatch mechanism and retirement model are implemented and verified |
| Wasm | Emit source maps/custom sections and explicit host-call or in-module guarded probes | Browser/Node engine JIT is not controllable Atto JIT; dynamic hooks require an explicit Atto/Wasm runtime ABI |
| Rust source compiler | Preserve Atto spans through its independent frontend/IR and emitted descriptors | Optional separately implemented JIT or runtime hooks; Rust host debug locations are not guest identity |
| HDL | Use elaboration/source-location metadata for supported simulation/diagnostic events | Runtime tracing depends on simulator/target capabilities; do not imply native software JIT support |
| Realtime profile | Preallocate bounded descriptor/event storage and use statically admitted probes | Dynamic instrumentation is prohibited unless separately proven bounded, allocation-free, nonblocking and within latency budgets |
| Self-hosted Atto | Preserve the same source-origin and identity model through Atto-owned frontend/runtime metadata | Must declare which interpreter/compiler tiers can dynamically instrument themselves |

These are implementation options, not declarations of present support. Each backend must test its actual mode, including AOT/JIT/NativeAOT/interpreter distinctions, and publish capabilities separately.

### 8.5 Authoritative platform references

The mechanisms above are grounded in these platform contracts; they do not transfer platform capabilities to Atto automatically:

- [GraalVM Truffle instrumentation](https://www.graalvm.org/latest/graalvm-as-a-platform/implement-instrument/) documents source-section filters and tags; [Truffle Instrumentation API](https://www.graalvm.org/truffle/javadoc/com/oracle/truffle/api/bytecode/Instrumentation.html) documents runtime-enabled instrumentation operations.
- [JVM Tool Interface — bytecode instrumentation](https://docs.oracle.com/en/java/javase/21/docs/specs/jvmti.html) documents class-load and optional retransformation hooks for already loaded JVM classes.
- [CLR profiling overview](https://learn.microsoft.com/en-us/dotnet/framework/unmanaged-api/profiling/profiling-overview) documents modifying managed IL before JIT and using JIT recompilation methods.
- [.NET Native AOT limitations](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/) document that Native AOT does not use a runtime JIT and does not support runtime code generation such as System.Reflection.Emit.

## 9. Error payload and presentation

A runtime error may carry the compact error_ref plus the original error type/code and payload. It SHOULD avoid allocating a full JSON document or formatting the routine name and path until a consumer requests a human-readable diagnostic or an exporter needs structured fields.

A decoded diagnostic may expose:

- file: canonical source-unit path, subject to path privacy;
- line and column: one-based source display coordinates;
- routine_name: resolved qualified Atto routine name;
- routine_id and site_id: stable source identities;
- source byte range: exact original-source offsets;
- build_id: source-map/artifact version;
- code_generation_id and inline frames: supplementary generated-code provenance when relevant.

The error_ref MUST NOT replace the original Error object's nominal identity, cause, payload, or failure channel. A failure raised in a helper retains the helper as its primary origin; the caller stack is additional context. A rethrow preserves the original origin and may add a rethrow frame.

Do not confuse error_ref with trace_id, OpenTelemetry span_id, a compiler diagnostic code, an actor generation, or a unique error_event_id. Do not use source IDs as high-cardinality metric labels.

## 10. Backend independence and repository coverage

Every repository whose name matches atto-source.* must either implement this contract for the source/runtime modes it supports or publish an explicit NOT_APPLICABLE/UNSUPPORTED status with a reason and the exact scope excluded. Presence of a repository, a source map, a host stack trace, or an unexecuted CI job is not evidence of conformance.

The current atto-source.* repository family includes:

| Repository | Backend/source implementation | Required adaptation target |
| --- | --- | --- |
| atto-source.java | Java / GraalVM / Truffle | Preserve Atto source sections and logical origin through AST execution, Truffle compilation, deoptimization and any admitted JIT tier |
| atto-source.llvm | LLVM native | Carry explicit Atto origin metadata through LLVM IR and native code ranges; LLVM debug metadata is supplementary |
| atto-source.wasm | Wasm | Preserve source origins in module/custom-section or sidecar mappings; engine JIT behavior is not automatically Atto JIT behavior |
| atto-source.forge | Forge | Carry source origins through Forge IR, optimization and native assembly/code-generation maps |
| atto-source.net | .NET | Preserve Atto origin in compiler IR, emitted IL/NativeAOT metadata and sequence-point/source-map tables; do not assume dynamic CIL generation |
| atto-source.cranelift | Cranelift | Preserve Atto origin through Cranelift IR and emitted code maps; SourceLoc alone is not a substitute for the canonical Atto table |
| atto-source.rs | Rust source compiler | Preserve origins through its independent frontend/IR and object/JIT emission; do not confuse Rust host-source locations with Atto guest locations |
| atto-source.js | JavaScript | Emit source maps plus canonical Atto origin metadata; host JavaScript stack traces are supplementary |
| atto-source.hdl | HDL-oriented source implementation | Preserve the Atto source and elaboration origin wherever executable/generated HDL diagnostics are supported |
| atto-source.realtime | Real-time source/runtime profile | Preserve the same origin contract using bounded/preallocated metadata; no blocking registry access or unbounded allocation on real-time paths |
| atto-source.atto | Self-hosted Atto implementation | Implement the same source-origin and error-reference contract without assuming another backend's internal representation |

This table is a repository coverage inventory, not a claim that every listed repository currently implements a general-purpose compiler, JIT, or guest runtime. Applicability must be declared honestly. New atto-source.* repositories inherit the contract.

No backend is required to use the same internal IR or debug format. Each backend independently implements an adapter from its own source/IR representation to the same external source-origin and error-reference behavior.

## 11. Cross-backend conformance requirements

The feature remains NOT VERIFIED until each applicable backend has independently executed positive and negative guest tests against the same source fixtures and semantic expectations.

| Case | Required observation |
| --- | --- |
| Basic source location | An error in a named routine resolves to the exact package-relative file, line, column and qualified routine name |
| Distinct sites | Two failing expressions in one routine resolve to distinct source sites and references |
| Repeated occurrence | Repeated failures at one site reuse the same error_ref within the same build |
| Callee origin | A failure raised by a helper retains the helper's origin; caller frames remain supplementary |
| Line movement | Editing lines changes build-specific line resolution without corrupting stable routine_id/site_id |
| Different builds | A reference from build A cannot accidentally resolve through build B's source map |
| Optimization/inlining | Optimized and unoptimized execution resolve to the same logical source origin; inline ancestry is preserved when available |
| JIT/deoptimization | JIT compilation, deoptimization and recompilation retain the original Atto file/routine/span; generated native symbols never become the logical routine name |
| Async/actors | Scheduler migration, concurrent actor turns and resumed continuations preserve origin independent of OS thread/carrier |
| Macros/generated code | Definition and invocation origins remain distinguishable; ambiguous or stale mappings fail closed |
| Unicode/line endings | UTF-8 byte ranges, Unicode columns and CRLF source bytes resolve consistently |
| Stripped artifacts | A matching source-map sidecar resolves a stripped artifact; wrong digest or stale mapping is rejected |
| Registry concurrency | Concurrent first failures at one site converge on one mapping and do not create duplicates |
| Registry outage | The guest error still propagates unchanged and retains an artifact-scoped reference |
| Realtime/CONTROL | Error reporting does not perform blocking I/O, unbounded allocation, or delay a critical CONTROL path |

Every evidence record must bind the exact compiler repository and commit, source fixture bytes, build/source-map digest, target artifact digest, backend/target, runtime version, and executed test steps. Statuses must distinguish PASSED, FAILED, UNSUPPORTED, NOT_APPLICABLE and NOT_EXECUTED. A failed/cancelled Actions job with zero executed steps is NOT_EXECUTED, not a compiler failure or a pass.

## 12. Implementation sequence

1. **Frontend provenance:** verify exact source spans, canonical source-unit IDs, logical routine identity and macro/expansion ancestry in each compiler's own frontend.
2. **IR preservation:** attach compact source-origin handles to error-capable operations and preserve them through all transforms, including inlining and JIT specialization.
3. **AOT source map:** emit build-bound file/routine/span metadata and an immutable sidecar or artifact section; validate digest matching and path privacy.
4. **Runtime error reference:** materialize Base62 error_ref only on the error path, reuse/cache it for repeated occurrences, and preserve primary error origin through propagation.
5. **Optional persistent registry:** mirror mappings to the selected DB/Redis registry with atomic deduplication and asynchronous/bounded persistence.
6. **Cross-backend evidence:** run the same fixture corpus independently in every applicable atto-source.* implementation; publish per-backend results and exact commit/artifact receipts.

The first milestone is accurate source attribution and artifact-scoped references in one backend. It does not establish universal parity. Each additional backend must independently implement and verify the same contract before being reported as supported.
