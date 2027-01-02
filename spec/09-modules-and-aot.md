# 09 — Modules, Packages, Import Resolution and AOT

**Status: DRAFT.** Source/manifest discovery is a security-sensitive compiler operation.

## Modules and visibility

A source file can contain namespaces, imports, functions, classes, actors and module declarations. A module is a named namespace. Imports identify what is selected (`class`, `actor`, `fnc`, `module`, `type` and other admitted types), not arbitrary permission to execute host code. Module exports use `pub`; source APIs are private by default.

```atto
define pub module math as
  pub fnc add(int a, int b) -> int ::
    return a + b
  end
end

import namespace math from "+lib/math";
```

The namespace-first spelling follows the latest static-imports v2 target (#227). Under that target `namespace` is the default import kind and `ns` is its exact synonym: `import namespace math from "+lib/math";`, `import math from "+lib/math";`, and `import ns math from "+lib/math";` are equivalent namespace forms. `import module math` is distinct and selects an actual public module declaration, never a synthesized namespace view. `import * as math from "+lib/math";` remains migration-only compatibility; no source resolver or linker support is implied. Preserve explicit typed module selection where admitted. Quoted absolute HTTPS URL sources (for example `import namespace demo from "https://github.com/demo/demo";`) are URL dependency syntax under static imports v2 §4 and require explicit authenticated acquisition; no fetching or network capability is implied.

## Compiler-owned libraries

`core`, `alloc` and `std` are reserved library roots with Rust-like layering
(freestanding core, allocator-backed alloc, hosted std). Selectors, import
forms, platform variants and the v1 unit catalog are normative in
[language/core-alloc-std-libraries-v1.md](../language/core-alloc-std-libraries-v1.md).

## Project root and resolver safety

[Import path resolution v1](../language/import-path-resolution-v1.md) gives the exact path rules: letter case, `..`, symlinks, nested packages and the canonical `"+src/x.atto"` spelling.

The `+` import prefix refers to the governed package root. Canonical AttoLang packages use the nearest applicable `.atto.pkg.toml`; `.ores.pkg.toml` is a migration-only fallback where permitted. An invalid canonical manifest MUST fail closed even if a legacy sibling exists. [`ATTO_PATH`](../language/atto-path-v1.md) is the environment setting for extra package folders; older names such as `ATTOLANG_PATH`, `ATTO_PATHS`, `ORESLANG_PATH`, `ORES_PATHS`, and `.oreslangc.cfg.toml` must be admitted only through separately documented compatibility modes. An explicitly present but empty canonical setting must not silently enable legacy roots. No environmental path list may grant capabilities to the guest.

- `./` and `../` are relative to the importing file and cannot escape their governed physical package.
- Unqualified names search declared project/source roots first, then admitted environmental paths; compiler and runtime must resolve the **same identity**. Same-tier collisions are diagnosed (below). Across tiers, a name that resolves in a project root **and** in an environmental root (an older path variable; `ATTO_PATH` holds packages, not source roots) MUST be reported as ambiguous unless the package manifest pins it to one root. Tier order alone MUST NOT silently pick the winner, or adding a file or path entry could replace a dependency without any diagnostic (S-53).
- An explicit `foo.atto` resolves only that file; explicit `foo.ores` resolves the legacy file when permitted.
- For a canonical `.atto` importer, extensionless `foo` resolves `foo.atto` **only** within the selected search root. The presence of `foo.ores` or `foo.java` beside `foo.atto` cannot change the result; if `foo.atto` does not exist, fail closed instead of falling through to legacy siblings. Explicit `foo.ores` remains a migration-only spelling when permitted.
- A legacy `.ores` importer may use an explicitly versioned legacy resolver policy, but it must not silently change canonical `.atto` import behavior. Within a resolution tier, multiple distinct canonical candidates with equal priority must be diagnosed deterministically, not chosen by directory enumeration or filesystem race.
- Symlinks, hardlinks, nested packages, case/extension aliases and package-boundary traversals must be checked before foreign source is read or compiler IR is produced. The linker, macro expander, formatter and incremental cache MUST consume the same canonical logical source-unit identity, with root/package authority attached. Host absolute paths (including drive letters, network shares and symlink aliases) may only be translated through a verified selected package root; they are not valid public import or macro source-unit IDs. An import cannot gain a new identity or a different permission set by spelling an alternate host path.
- Import graphs can contain cycles when the language’s staged linking/initialization contract permits them; every peer in an SCC must be linked before its file initialization is run. Within an SCC, file initializers run in a deterministic order recorded in the build output. Reading a peer's module-level binding before that peer's initializer has completed is a defined initialization error (a compile-time error where provable, otherwise a deterministic runtime failure). It MUST NOT observe a zero, null or default value.

No source path grants additional filesystem, FFI or network authority to runtime guest code.

### Canonical import conformance examples

| Importer | Import | Files present in the selected root | Required result |
| --- | --- | --- | --- |
| `main.atto` | `import ... from "./value"` | `value.atto`, `value.ores` | Resolve `value.atto` |
| `main.atto` | `import ... from "./value"` | `value.ores` only | Reject (no implicit legacy fallback) |
| `main.atto` | `import ... from "./value.ores"` | `value.ores` | Admit only in explicit legacy compatibility mode |
| `main.atto` | `import ... from "+value"` | Governed project root has `value.atto` | Resolve using the validated nearest canonical package root |

Resolution, parsing, macro expansion and linked guest execution must each consume the **same selected file identity**. Tests must include symlink escape, malformed canonical/valid legacy manifest collision, case-fold collisions, root-import traversal and chained imported macros. A parser-only success is not a linked-execution receipt.

## Compilation modes

Every Atto deployment requires **full guest AOT**, including development, tests and debugging, except on `atto-source.graal` and the .NET backend, whose modes the [2026-12-31 decision](../decisions/2026-12-31-backend-execution-modes.md) sets. The rest of this rule does not apply to those two. Their results are never reported as full guest AOT unless they meet it, and sealed builds still forbid interpreters and JIT everywhere. OresVM hosts compiled code and owns scheduling, isolation and lifecycle. It must never interpret Atto source, AST, IR or bytecode. Every reachable path must work with JIT disabled. Reject unsupported programs before executable output.

Only optional optimization of existing AOT code and authorized instrumentation of side effects (such as logging and tracing) may use JIT. Never use it for initial compilation, missing targets or recovery. Sealed builds disable JIT entirely. Preserve application effects and cleanup when probes are disabled, refused or removed. Qualify zero guest tracing GC and process zero GC independently.

| Deployment | Admission rule |
| --- | --- |
| Sealed | Link every reachable path ahead of time. Use only precompiled probes. |
| Governed module loading | Admit already compiled images under the ABI, generation and capability rules below. |
| Optional optimization or instrumentation | An independent option on non-sealed targets. Every image must first satisfy the same JIT-off baseline. |
| Embedded | Compile the entire admitted subset before deployment. Reject unsupported services. |

### Execution invariants

1. Build a finite closure over entry points, actor handlers, callbacks, virtual calls, generic instances, stackless resume entries, cancellation, exception and drop paths. A cold branch or first message cannot trigger compilation. Missing closure is a build error. Reject incomplete or incompatible images before activation.
2. The root OresVM owns scheduler and runtime services. Its root guest context and the application's supervisor are distinct from the host. A scheduler dispatches compiled entries. It cannot evaluate instructions from a guest program representation. A compiler's static evaluation and independent test oracles cannot serve as guest execution.
3. An optional tier may optimize a known entry or instrument an authorized effect site. A guard miss, cache eviction, failed allocation or probe removal returns to a valid compiled continuation at a safe point. Never restart an effectful turn, duplicate a send or fall back to a bytecode engine. Pin the code generation until suspended frames retire.
4. Preserve results, errors, required application logs, message order where specified, cancellation, ownership, capabilities, tenant boundaries and exactly-once cleanup. Only explicitly authorized diagnostic events may differ. Instrumentation must obey quotas, redaction and backpressure. Required audit events must survive JIT removal.
5. Test a cold launch with compiler services unavailable and JIT disabled. Bind source, toolchain, target, artifact, workload, inputs and scheduler mode. For each optional tier repeat on the same image, exercise invalidation and compare application effects separately from telemetry. Run applicable single- and multithreaded cases. A host that cannot demonstrate the baseline remains unqualified.

References to interpreter, JIT-only or hybrid execution in older proposals and receipts describe historical implementations or experiments. They confer no deployment permission beyond the [per-backend decision](../decisions/2026-12-31-backend-execution-modes.md). This rule also covers browser, managed and Wasm hosts. Transpilation or module emission alone cannot prove the final execution engine meets it.

`atto-source.graal` and the .NET backend may use the first two modes. Every other backend requires full AOT. See the [2026-12-31 execution-mode decision](../decisions/2026-12-31-backend-execution-modes.md).

A **GraalVM Native Image of a guest-language interpreter is not itself full guest AOT**, although `atto-source.graal` supports it as a way to run Atto. LLVM may compile an admitted subset to native code while still lacking general-language AOT coverage. .NET Native AOT, Wasm and Forge require their own proof of static code, linker reachability and supported dynamic features. Unimplemented full-AOT features must fail at build time rather than silently invoke a source evaluator at runtime.

Tree shaking preserves reachable code, types, effect metadata, static reflection registries, actor messages and dynamic dispatch edges. An AOT build must not discard functionality merely because it is reached via a compiler-known registration rather than a literal call.

**Dependency linkage and call dispatch are independent.** Static linkage includes a dependency in the image. Dynamic linkage binds an authenticated, ABI-compatible precompiled module before its initializers run. Either can use a fixed call target or select among admitted compiled targets at runtime. For example, a shared library can export one fixed function, and a static executable can use a vtable. Mixed linkage chooses per dependency. Sealed builds require static guest linkage but still permit closed dynamic dispatch. Neither choice authorizes runtime compilation or live rebinding. Only actors may upgrade under the separate generation protocol. See [package linkage](../language/package-linkage-profiles-v1.md).

## Introspection and hot loading

Runtime reflection is not a mandatory prerequisite for language features. Reflection/introspection APIs must remain full-AOT-compatible through compiler-generated static metadata and explicit capability-gated registries. Closed-world full-AOT artifacts must not silently use runtime host reflection or emit arbitrary executable code.

Only actor implementations qualify for live replacement. Compile replacements outside the running guest. Authenticate the precompiled image, verify its ABI, capabilities and generation, quiesce affected entries and fence stale handles. Keep the old compiled generation available for rollback. Sealed deployments may select only prelinked versions.

## Version stability

Do not change historical `oreslang` CLI, binary/wire protocol, package coordinates, ABI, code-unit identities, manifest formats, or persistent keys merely for the AttoLang brand. Version the migration and test old/new filenames against each selected backend.

## Live runtime instrumentation: JIT versus full AOT (v1 target)

Instrumentation is native **compiler/runtime functionality** with a
host-authorized, budgeted control plane; neither application monkey-patching,
Java agents, runtime reflection hooks nor arbitrary source-code rewriting is
required.

- **Already compiled probes:** a trace-capable build may retain dormant,
  statically typed boundary/function probe sites while tracing is off.
  Enabling recording at runtime does not require restart, new executable
  code, or weakening the program's security profile. `--instrument=none`
  emits no **static** optional probe sites and cannot enable those precompiled
  sites through a flag. This does **not** preclude a separately admitted JIT
  dynamic-attach feature if the runtime retained tagged AST/bytecode metadata;
  strict stripped builds with no such metadata cannot add probes.
- **Managed instrumentation:** attach probes only to precompiled guest
  entries with stable source descriptors and approved effect metadata.
  Retained tags are data. Executing an AST or bytecode loop is forbidden.
- **Graal instrumentation:** on `atto-source.graal`, a registered trusted
  Truffle instrument may attach listeners to tagged Atto functions while
  execution continues. Future function entries become observable at safe
  points. This needs real instrumentable nodes, not only GraalVM.
- **Independent Forge/other JITs:** optional, conditioned on evidence of
  retained IR/tags, safe deoptimization, backend-verified lifecycle and
  authorized instrumentation control. Do not assume Java's implementation
  transfers to Forge, LLVM, Wasm or Native AOT.
- **Sealed guest full AOT:** no JIT or runtime generation of new
  guest code. Only previously compiled probes can be activated in place.
  Sealed builds may switch only among prelinked versions. Separately
  governed non-sealed profiles may stage a validated AOT actor image.
  Old call frames remain generation-fenced.
- **Wasm and .NET Native AOT:** statically admitted probes and, where
  explicitly supported, separately validated new module instances; no
  browser JS monkey patching, unrestricted managed JIT or imported
  reflection-codegen fallback.

Live activation controls MUST be authenticated/authorized, audited,
rate-limited and budgeted by class of probe. A target must report its
actual coverage: precompiled probes enabled, JIT probes attached, new
module generation deployed, or instrumentation unavailable. It may not
promise retroactive spans for already-entered frames or infer lost
timestamps. Deopt, recompilation, exporter backlog and dynamic filters
are bounded; actor supervisor CONTROL, borrowing and data-plane
nonblocking invariants remain unchanged.

An explicitly requested [`using` span](03-functions-and-effects.md#existing-using-keyword-deterministic-scoped-resources-v1-target)
can be created in any profile that admits `ores.std.telemetry`. Its source
spelling and cleanup rules are the same across execution profiles.

| Deployment | Scoped span behavior |
| --- | --- |
| Full AOT | Lower explicit and macro-generated `using` scopes before linking. The sealed artifact can record at the sites it includes when the host enables them. |
| JIT instrumentation | A supported host can add automatic call probes to checked code with retained instrumentation metadata. Explicit `using` still has its ordinary lexical meaning. |
| AOT with optional probes | Keep an independently executable AOT baseline and permit governed JIT call probes. Both paths use the same logical trace context and the same identity for each lexical site. |

When a backend admits statement macros, a macro may emit a `using` span
scope and its binding. Expression macros may supply operands accepted by
the backend's span scope, such as a compile-time name. Recheck expanded
code for the same resource provenance, effects, ownership, and cleanup as
handwritten code. Preserve expansion provenance when assigning lexical
site identities. The macro expansion is complete before guest execution
in every deployment.

With both probe sources active, one entry into a lexical `using` site produces at
most one recorded span for that site. An automatic call probe may create a
distinct parent or child span with its own site identity. A scope admitted
for recording keeps its cleanup obligation through policy changes,
detachment, and code-generation changes. New recording policy applies to
subsequent admissions.

Verify AOT and live JIT independently for `atto-source.java`,
`atto-source.llvm`, `atto-source.net`, `atto-source.rs`,
`atto-source.cranelift`, and `atto-source.forge`. Each backend needs a real
guest built and run with its runtime compiler disabled or absent for AOT
credit. JIT credit requires execution of newly instrumented code, and
combined probe credit requires both paths in the same workload with parentage and
exactly-once cleanup verified.

Release evidence requires real exact-head .atto compiler and guest tests, separate
`none/off/on` measurements, actor cancellation/hot-reload traces and
independent per-backend evidence.
