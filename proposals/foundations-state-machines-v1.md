# P0: First-class state machines and typestate

Status: DRAFT / NOT_EXECUTED. Illustrative syntax, not adopted grammar. Contextual keywords preferred; reconcile existing canonical grammar and legacy work before readiness.

```atto
define machine Connection as
    state Disconnected;
    state Connected;
    initial Disconnected;
    transition Disconnected -> Connected on connect;
end
```

## Semantic obligations

Typed state payloads, initial state, exhaustive event handling, guarded transitions, hierarchical and orthogonal states, atomic transition commit, invariant preservation, durable schema migration. Reject illegal transitions and stale state capabilities; define reentrancy and suspension boundaries. Reconcile #271, #909, #960.

## Implementation contract

Preserve full AOT, zero GC, actor isolation, stackless continuations, explicit effects, deterministic resource cleanup and single/multithread guest parity. Lower through typed HIR and verified ownership IR; unsupported profiles fail closed. Specify cancellation, errors, resource budgets and capability requirements. No interpreter or runtime code generation requirement.

## Qualification

Require positive and negative compiled guest fixtures, exact compiler and artifact identity, independent semantic oracle, failure injection where applicable, formal safety obligations and explicitly scoped liveness assumptions. Record each backend separately as NOT_EXECUTED until actual evidence exists. Reconcile overlapping proposals before merge. No implementation claimed.
