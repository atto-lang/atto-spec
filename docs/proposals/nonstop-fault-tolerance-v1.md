# Fault-tolerant actor semantics

Status: proposed; not implemented or qualified.

## Scope

Define stable logical ActorRef independent of physical placement; durability profiles ephemeral, supervised, local persistent, journaled, replicated and geo-replicated (not a total ordering). Specify acknowledged commit, delivery and partition semantics. Two data replicas require an independent quorum authority or equivalent fencing; never promote on timeout alone. Proposed annotations are non-normative until grammar review.

## Acceptance criteria

Reject stale epochs, unsupported durability profiles and nonserializable durable state; test crash before/after acknowledgment.

## Integration

Coordinate with atto-spec, atto-common-source, atto-durable-objects.atto, atto-db, atto-deploy-stack.rs, atto-formal-verification and atto-compilers-parity-testing. Preserve bounded memory, cancellation cleanup and zero-GC-capable AOT where applicable. No production guarantee until implementation and exact-head qualification.
