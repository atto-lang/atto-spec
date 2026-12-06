# Candidate post-quantum security profile and provider contract, v1

Status: proposal. Does not assert existing support, introduce a new handshake, or approve deployment.

## Policy and trusted boundary

Remote application actor ingress follows the receive-only contract proposed in #546. A locally selected effective policy must be recognized and supported; negotiation must not weaken it. A strict hybrid profile requires both classical and post-quantum key establishment and authentication. A post_quantum profile requires post-quantum key establishment and authentication. Exact standardized protocol suites, peer identity provisioning and provider versions require separate qualification; these profile names do not define a wire protocol. Early data is disabled for actor admission. Unknown or unavailable profiles reject; no implicit legacy fallback.

Use established cryptographic implementations, not language-specific primitives. A provider capability declaration is descriptive, not proof of qualification. The trusted runtime verifies peer identity and transcript binding and obtains opaque session evidence tied to the local policy, provider, peer and connection. Application code and remote inputs cannot construct this evidence. No unauthenticated peer flags can satisfy policy.

## Admission and lifecycle

Authorization is scoped to the authenticated peer, actor target, generation, receive contract and policy epoch. Check capability validity, request freshness and current context at one atomic admission boundary; reject before mailbox admission or user code. A policy change, revocation or generation advance invalidates stale authorization evidence. A successful admission consumes the corresponding replay identity before releasing the boundary. Replay history must not be evicted while its identity could still be admitted; bounded resources fail closed. No delivery or exactly-once effect guarantee follows.

Generation and policy epoch counters are unsigned 64-bit and never wrap. Successful advancement strictly increases the counter. Exhaustion returns an explicit terminal advancement error, never reuses the old value as a new identity. Restart and recovery require separately qualified durable uniqueness; otherwise remote admission is disabled. Revocation is permanent for a capability identity; regrant requires a distinct identity and separately specified lifecycle.

## Secret ownership and provider interface

Candidate semantic operations (names illustrative): query provider capability; establish authenticated session under an effective policy; verify peer and transcript; close session; rotate credentials. Return typed failures for unsupported suite, failed authentication, denied authority, stale context, exhaustion and provider failure. No raw secret extraction is required by the ordinary actor API.

Private keys and session keys use opaque non-copyable handles. Explicitly qualified provider-internal operations may access key material; default debug, serialization, crash reports and actor transfer must not reveal it. Ownership, destruction, FFI and target-specific zeroization guarantees need separate compiler/runtime qualification. Never claim physical erasure on targets that cannot enforce it.

## Qualification and backend parity

Every backend reports unsupported or unqualified until evidence exists for the exact target, compiler/runtime commit, provider version and build configuration. Shared policy reference replay is host-only, not compiler qualification. Each qualified backend must execute real positive admission and negative cases for missing/invalid evidence, downgrade, revocation, replay, stale generation/epoch, exhaustion, malformed input and resource limits. Validate actual cryptographic providers with standardized known-answer and interoperability tests and target-specific key lifetime, entropy, side-channel and failure tests. Require concurrency refinement against the atomic boundary and crash/restart qualification before claiming those properties. Do not weaken policy on browser or embedded targets.

Initial target matrix: Java JVM and Native Image, LLVM, Forge, .NET Native AOT, Rust, JavaScript, WASM, Cranelift, Wasmtime, HDL and embedded. All unqualified by this proposal. The shared abstract predicate, bounded lifecycle and machine-width SMT obligations live in atto-platform-conformance#1461. No cryptographic protocol theorem or production implementation follows from their success.
