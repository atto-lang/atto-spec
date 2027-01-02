# Package linkage profiles v1 (proposed)
 
Linkage is a build property, not a source-language effect. Development/release optimization, static/dynamic/hybrid package linkage, static or dynamic call dispatch over full guest AOT and runtime/FFI linkage are independent dimensions. Ordinary development defaults to dynamic only on a target with a verified dynamic package implementation; release defaults to static. Sealed AOT, HDL and hard-real-time profiles default to static. Explicit unsupported requests fail with a diagnostic before publishing any new artifact; never silently switch linkage or execution profile. AOT dynamic loading means verified precompiled modules, not source compilation, runtime reflection or a JIT fallback. The sealed closed-world profile remains static; a separately governed precompiled-module AOT profile may admit dynamic modules.

## Dependency linkage and call dispatch

Full AOT determines **when code is compiled**. Linkage determines **how a dependency is bound**. Dispatch determines **how a call selects its implementation**. All four combinations are valid language targets when the deployment profile supports them.

| Guest package linkage | Static dispatch | Dynamic dispatch |
| --- | --- | --- |
| Static | One known function in a linked archive | A runtime receiver selects a prelinked interface implementation |
| Dynamic | A fixed imported function from a validated shared library | A receiver selects a method from a validated module's typed table |

Static dispatch fixes a logical target even if the loader relocates an address or uses an indirect import stub. Dynamic dispatch uses a runtime value such as a receiver, tag or typed function handle. A vtable lookup does not load a library. Inlining and devirtualization may change the machine instructions while preserving the source semantics. Hybrid linkage selects static or dynamic per dependency edge. It never denotes a hybrid execution engine.

### Admission and lifetime

- Dev and release may use either or mixed linkage on qualified targets. Prefer dynamic for faster incremental development where verified and static for release. Reject an unsupported explicit request without silently changing it. Sealed and hard real-time guest packages are static. Closed dynamic dispatch remains valid if the target can prove its bounds, including timing where required. HDL requires static elaboration.
- Compile every reachable implementation, thunk, generic instance, resume and destructor before use. Retain all possible dispatch targets through tree shaking. Sealed tables close at link time. Governed tables close for each admitted generation before execution. Reject missing, duplicate, incompatible or unauthorized entries. No arbitrary symbol lookup, runtime code synthesis or interpreter fallback.
- Verify the transitive dependency closure, ABI, ownership, effects, capabilities and memory profile before any initializer. A zero-GC claim covers the applicable dependency allocations and cleanup. An import must not introduce a hidden collector or compilation dependency.
- Pin ordinary dynamic bindings for their lifetime. A new process can pick a compatible replacement. Only actor implementations may be upgraded live under the separate generation protocol. Pin old code through suspended calls and cleanup. Reject stale callbacks. Dispatch is never permission to replace a dependency.
- Record requested and observed package linkage separately from host runtime linkage. Test a fixed target and two distinct runtime receivers against both packaging forms with JIT off. Compare application results, effects, cancellation and cleanup. Inspect module identities and retained targets, accounting for devirtualization. A passing model supplies no guest execution evidence.

## Package artifact and identity
- Resolve every import from a pinned package instance and effective namespace or isolated file ID. Distinct versions/instances with the same name must not collide; the resolver owns this identity.
- Record canonical target, compiler, runtime ABI, semantic profile, public/namespace ABI, ownership/lifetime/effect/refinement contracts, generics/embedded body digests, actor protocol/state layout and capability requirements. Include exact artifact digest and transitive lock resolution. Canonical serialization must be unambiguous and versioned.
- Validate authenticated expected metadata and exact immutable bytes BEFORE executing loader constructors or init hooks. Never trust self-asserted manifests, ambient search paths, mutable symlinks or path re-open after verification. Retain verified handles, verify dependency closure and deny unapproved host symbols/capabilities. Signatures/trust roots are deployment policy, not a hash alone.
- Package-static means guest package objects/archives linked into the consumer; system libc and host runtime linkage are separate declared facts. Package-dynamic means separately produced precompiled modules resolved at load time. Hybrid selects explicit package strategies. Shared objects on disk alone do not prove safe Atto dynamic loading.

## Incremental semantics
Cache parse by file, semantic admission by namespace/declaration, target codegen by exact target/profile/semantic dependencies, link by ordered object and dependency artifact identities. Body-only changes with stable ABI recompile only affected units and consumers embedding code. Static consumers relink using cached objects; dynamic consumers need not relink if their verified import ABI and pinned deployment manifest are updated compatibly. Changed ABI/ownership/suspension/actor protocol/negative lookup invalidates affected semantic dependents. Missing dependencies, corruption, failed compile/link or cancellation never publish a partial successful build; retain last successful artifact. Use atomic publication and clean-vs-warm differential tests. Static/dynamic/optimization modes may reuse verified frontend entries but cannot share incompatible codegen or link artifacts.

## Actor-only hot loading and generation replacement

[Chapter 27, section 3.0](../spec/27-actor-heaps-stacks-and-hot-upgrade.md#30-scope-and-linkage-independence-owner-decision-2026-12-13) is authoritative: dynamic linking and live hot upgrading are independent features. Static, dynamic and hybrid package profiles do not grant hot-replacement authority. Ordinary non-actor dependencies may be bound at qualified load points but live rebinding, replacement and unloading of their active implementation are outside the current contract. Select ordinary dependency updates on a subsequent process execution.

Only actor implementations can be staged and hot-upgraded while the runtime remains running (including a supervisor only if it is an actor). Actor-private helpers can be bundled and versioned with the actor image; they are not standalone upgrade targets. Shared live bindings remain pinned. A target-qualified AOT actor loader or explicitly supported prelinked actor version activation need not use a JIT; sealed/static-only profiles may refuse live loading. Do not silently switch profile or equate a restart with an upgrade.

For an actor, stage and validate the entire generation closure before publication. Retain old code until all executing and suspended frames, tasks, actor/mailbox references, callbacks, closures, FFI handles and deferred cleanup using it have quiesced. Fence late work by generation. Incompatible ownership, effect, capability, ABI or state changes reject before publication unless explicitly permitted by the verified actor migration protocol. Prepublication abort preserves the old generation; after publication, downgrade is a fresh upgrade with compatible current state, not an unconditional rollback. No unloading on cancellation alone.

## Required parity gate
For each supported target execute identical .atto sources under dev/release × static/dynamic/hybrid. Verify artifacts actually use requested linkage; compile/run clean, no-op warm, compatible body edit, public ABI change, deletion, alias/lock rebind, corrupt artifact, missing dependency, unsupported mode, generation pinning and failed publication. Check exact compiler commit/tree, fixture blobs, toolchain/target, actual commands and runner steps, output and diagnostics, object reuse, artifact digests and linkage inspection. Host-only canaries and zero-step jobs are never guest proof. Unsupported profiles are explicit and not counted as parity. Native Image host AOT, .NET host AOT, JS module bundling, Wasm module instantiation and HDL elaboration are distinct mechanisms, not interchangeable claims.

Proposed CLI: atto build --dev|--release --link=static|dynamic|hybrid; names remain proposed until integrated with the existing CLI contract. No new guest syntax.
