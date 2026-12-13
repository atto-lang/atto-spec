# Native Atto module interfaces and separate compilation v1

**PROPOSED / NOT_EXECUTED.** Companion to [header/shared linkage #717](https://github.com/atto-lang/atto-spec/pull/717) and [incremental compilation](incremental-compilation-unit-boundaries-v1.md). This is a candidate for Atto-to-Atto linking, not a replacement for C FFI, static imports, namespace rules, or actor hot-upgrade contracts.

## Independent identities

A module exposes (1) canonical logical package/module identity, (2) semantic interface fingerprint for source admission, (3) target ABI fingerprint for native binary compatibility, (4) implementation/artifact digest for provenance, and (5) dependency closure digest for deployment. Never equate equal API text, equal symbol names, or equal ABI with authorization to reuse an artifact. A tentative .attoi interface is a compiler-emitted, versioned, bounded typed descriptor; text/binary encoding and suffix remain review decisions. It contains no runtime handles, executable scripts or private actor state.

Semantic fingerprints include public nominal IDs, callable signatures and generic constraints, visibility, ownership/borrow and lifetime contracts, error obligations, explicit suspension and other effects, capability ceilings, compile-time constants, protocol IDs and relevant layout promises. ABI fingerprints also include target triple, data model, endianness, calling convention, symbol version/identity, representation, alignment, parameter/result classification, allocator/free ownership, runtime and exception/unwind conventions. Stable canonical serialization, version and cross-compiler vectors are required before enabling reuse; hashes are not a proof of compatibility.

## Initial scope

M1 uses independent AOT compilation of a module exporting ordinary fixed-width scalar functions with an explicit ABI version and trusted import interface. Native target uses an admitted shared library or static archive. Static and shared modes must preserve observable semantics. No implicit import of actor internals, generic implementation bodies, callbacks, arbitrary object layout, cross-module unwinding, or foreign pointers. No arbitrary runtime source compilation or hidden suspension. Expand to opaque typed handles, versioned C-compatible records, protocol adapters, and compiler-known generic specializations only after separately qualified contracts.

Generic bodies, inline bodies, constants, macros and closed-world devirtualization assumptions can affect downstream machine code even when signatures are unchanged. Each consumer must record the actual dependency witnesses it embeds. In the first conservative profile, any unclassified dependency change invalidates the consumer. Preserve nominal identity across package instances; same-name types are not automatically equivalent. Cross-backend native binary interoperability is not implied by language parity.

## Invalidation contract

- Implementation-only edit, stable interface and ABI, no embedded witnesses: rebuild provider. Static consumers relink; dynamic consumers may retain executable bytes, but must re-admit the new immutable deployment closure.
- Semantic interface/effect/ownership change: retype affected importers and recompile where needed; no old type-check receipt may be used.
- ABI change: rebuild affected consumers or reject if incompatible; never execute a mismatched ABI.
- Embedded body/specialization/constant change: invalidate consumers that embedded it, then propagate to their affected dependents.
- Private body changes do not invalidate independent source units absent a dependency; source membership, negative lookups and package rebinding still follow the existing incremental contract.
- Cycles require a reviewed SCC strategy or conservative whole-SCC invalidation; do not pretend a cyclic graph is a DAG.
- Build and deployment closure validation remains mandatory on all reuse paths. A stable ABI does not guarantee identical behavior or authorize replacement.

## Runtime and hot upgrade

Startup shared-linking and live actor replacement are distinct. For initial native AOT, predeclared dependencies are admitted before guest execution and remain loaded for process lifetime. Strict untrusted tenants use the existing broker or unsupported diagnostics. Never infer safe isolation from separate shared objects.

Live replacement is a future, separately governed actor deployment operation: versioned protocol and state migration, transactional admission, no new calls on retired generations, drain/lease quiescence before reclamation and explicit rollback. Existing invocations retain their code generation; no arbitrary patching, automatic unload, JIT, or implicit GC claim. Refer to [actor deployment API](../architecture/actor-deployment-api-v1.md).

## Qualification

Compare clean static, clean shared, and incremental build from the same authenticated snapshot. Execute normal Atto guests with identical expected results and negative compiler diagnostics. Verify actual emitted import/export metadata and independent artifacts; distinguish interface stability from artifact identity. Demonstrate unchanged consumer executable after a compatible provider implementation edit and renewed deployment authorization. Test semantic, ABI and embedded-body invalidation, unsupported profiles, missing dependency and wrong target, and reject mismatch without executing it. Record exact compiler/head/tree, target, toolchain, profile, dependency witnesses, generated artifacts and actual executed steps. No performance or parity claim until measured. Existing cache and security controls stay in force.

## Narrow scalar ABI byte-encoding experiment (HOST_ONLY)

This optional candidate encodes only an independently verified C scalar signature, not a complete Atto semantic interface or final .attoi format. It does not define a new import syntax or grant artifact authority. Reuse requires the full independently authenticated semantic, ABI, embedding, artifact and closure witnesses described above. Only the x86_64-linux-gnu default C ABI profile is represented; other targets reject rather than sharing the tag.

Canonical bytes: eight ASCII bytes ATTOABI1 (version is part of the magic), one target byte 01, one calling-convention byte 01, one symbol-length byte (1–64), that many ASCII bytes matching [A-Za-z_][A-Za-z0-9_]{0,63}, one parameter-count byte (0–2), ordered parameter type bytes, and one result type byte. Type tags: 00 void (result only), 01 signed i64, 02 bool, 03 binary64. No unknown fields, versions, tags, padding, trailing bytes or truncation. Total length is 14–79 bytes. The encoder and decoder must round-trip canonical bytes exactly. This encodes type identity, not native bool representation or f64 interchange bytes.

Fingerprint: SHA-256 of ASCII atto.scalar-interface.host.v1 followed by one zero byte and the canonical bytes. Golden vector symbol f, parameters i64/bool, result f64: bytes 4154544f414249310101016602010203; fingerprint 577a7c9f5756166a5093d149875506485450d80e14fa539e8d386fd370343cb5. Equal identity is not evidence of actual library compatibility, authenticity or permission. A future full format must independently encode nominal/package identities, ownership, effects, lifetimes, target data layout, runtime contracts and all other required witnesses, and must not reuse this domain as the complete ABI key.

Reference: tests/scalar-interface-codec-v1.test.mjs (node --test tests/scalar-interface-codec-v1.test.mjs). Local Node 22.16.0 execution: 4/4 test groups passed; 52 signatures round-trip, 2,704 ordered pairs distinguish identical versus changed signatures in both encoding and digest, all proper prefixes and all 256 possible single-byte suffixes reject for each signature, fixed byte/digest vector and invalid metadata controls pass. Exact tested Git blob dd99edd26cf0961061c86763dff34940775aed6b; SHA-256 44ddd82144324b0c5ad49d781f46ed391b3dc7788adc291d8f5b0de37091d3fe. No collision-resistance proof, arbitrary graph or cross-backend implementation, source importer integration, actual guest execution or Zed cache activation. Independent compiler implementation and differential vectors remain necessary.
