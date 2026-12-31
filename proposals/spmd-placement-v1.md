# SPMD types, device meshes and tensor placement

DESIGN TARGET / NOT_EXECUTED. Keyword spellings are provisional, not adopted grammar. Preserve full AOT, zero guest GC, actor isolation, ownership, stackless continuations and explicit effects.

Candidates: the contextual declaration word `mesh` and the intrinsic operators `shard!` and `replicate!`. Types encode global/local shape, mesh identity, axis mapping, replicated/sharded/partial state and reduction operator. Reject incomplete partial values, incompatible meshes, invalid shard sizes unless explicit uneven policy, and implicit communication. Resharding is an explicit effect; runtime membership and device availability checked dynamically.

## Spelling and ownership

```atto
define mesh training_mesh as
    rows = 8;
    cols = 8;
end

let weights = shard! tensor over training_mesh;
let bias = replicate! bias_tensor over training_mesh;
```

`as` and `over` are contextual clauses. The `!` marks an intrinsic operator and by itself implies neither mutation nor suspension.

**`shard!` consumes its operand** (owner decision, 2026-12-26). After `shard! x over mesh`, using `x` is a use-after-move error. Write `shard! copy!! x over mesh` to keep the original. Two points are still open: who owns `x` if sharding fails partway, and whether `replicate!` consumes its operand.

## Acceptance obligations
- use of `x` after `shard! x over mesh`: reject
- `shard! copy!! x over mesh` leaves `x` usable
- valid row sharding
- uneven shard without policy: reject
- partial tensor consumed as complete: reject
- mesh mismatch: reject
- explicit reshard with ownership transfer
- replica divergence: reject

Extend #1018/#1019; reconcile existing heterogeneous execution and reclamation work before readiness.
