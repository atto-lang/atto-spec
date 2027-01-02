# NonStop actor protocol verification plan

Status: proposed; not implemented or qualified.

## Scope

Model durable epoch, votes, committed prefix, actor ownership, command IDs and sink fencing. Invariants: at most one authorized writer per epoch, monotonic commit, committed-prefix agreement, no duplicate logical effect under transactional dedup, no acknowledged loss within fault assumptions. Model partitions, crash/restart and reordered messages. Liveness conditional on eventual synchrony and quorum. Add defective models as negative controls.

## Acceptance criteria

Run TLC bounded exploration and SMT fencing checks; record bounds, solver versions, counterexamples and exact SHA. No proof claimed before execution.

## Integration

Coordinate with atto-spec, atto-common-source, atto-durable-objects.atto, atto-db, atto-deploy-stack.rs, atto-formal-verification and atto-compilers-parity-testing. Preserve bounded memory, cancellation cleanup and zero-GC-capable AOT where applicable. No production guarantee until implementation and exact-head qualification.
