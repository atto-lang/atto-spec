# Atto Theater: independent releases and distributed topology v1

Status: PROPOSED; no implementation or production guarantee. Extends [Theater v1](atto-theater-v1.md) and [virtual actor identity and directory](../spec/20-virtual-actors-directory-inspection.md). Companion to proposed workspace/deployment units.

## Stable contracts
Actor identity is independent of node, binary version and deployment unit. Ordinary ActorRef, VirtualActorRef and ActivationRef retain chapter 20 distinctions. ActorGroup membership is not a subscription or deployment membership. Use Director for lifecycle and Ensemble for discovery; no duplicate scheduler or directory. Local invocation may transfer owned Sendable values; cross-process/node invocations require admitted Serializable schemas, bounded messages, explicit timeouts and failure outcomes. A timeout can mean unknown commit outcome. No implicit exactly-once or distributed ACID promise.

## Release record
A release identifies unit, source tree, exact resolved dependencies, compiler/runtime/ABI profile, target, artifact digest, supported protocol/schema versions, migration prerequisites and resource/permission ceiling. Distinguish desired, running and healthy generations. Promotion must check compatibility for all affected live consumers and providers, including old/new overlap. Artifact build does not authorize promotion. Provider-neutral desired state belongs to open language/platform tooling; commercial credentials, tenant control planes and billing remain separate.

## Rollout
1. Build immutable per-unit artifact; check compatibility with current topology.
2. Start candidate without admitting traffic until dependencies, recovery and health checks complete.
3. Drain or fence old authority; publish only after chapter 20 activation requirements hold.
4. Route compatible requests to admitted versions. Preserve durable committed state and actor logical identity. Fenced stale generation cannot publish commits.
5. Roll back binaries only if current state/wire schema is compatible. Irreversible migrations require an explicit forward-recovery plan; no silent state reinterpretation.
6. During lost directory authority prefer consistency for single-authority actors; classify availability loss explicitly.

## Evidence
Required traces: unchanged unit continues serving during independent rollout; incompatible messages refused before mutation; mixed-version compatible communication; crash during restore; stale writer rejected; ambiguous reply treated as unknown; rollback blocked when schema incompatible; bounded queues/backpressure; local/remote domain result equivalence under success. Model single-authority activation and rollout state machine with bounded model checking, then separately test actual multi-process and two-node guest programs. Model results are not guest execution proof.

Overlap: reuse Java remote reference PR #2138 and existing virtual actor binding/generation/typed invocation work (#1504, #1483, #1567); inspect their current diffs and integrate complementary tests before implementation. Reuse existing persistence and hot-loading contracts, no competing wire/directory implementation.
