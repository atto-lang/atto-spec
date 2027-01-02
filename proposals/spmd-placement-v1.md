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

**`shard!` and `replicate!` consume their operand** (owner decisions, 2026-12-26 and 2026-12-31). After `shard! x over mesh` or `replicate! x over mesh`, using `x` is a use-after-move error. Add `copy!!` to keep the original, as in `replicate! copy!! x over mesh`.

**Failure gives the operand back** (owner decision, 2026-12-31). Each operation either completes on every device or returns `x` to the caller unchanged and releases every partial copy. The original must therefore stay allocated until all devices confirm, so budgets must count both during the operation. Partial results are never visible. Cancellation follows the same rule: device buffers are released only after outstanding transfers finish.

## Acceptance obligations
- a device fails partway through `shard!` or `replicate!`: the caller has `x` unchanged and no partial copy remains
- use of `x` after `shard! x over mesh` succeeds: reject
- use of `x` after `replicate! x over mesh`: reject
- `shard! copy!! x over mesh` and `replicate! copy!! x over mesh` leave `x` usable
- valid row sharding
- uneven shard without policy: reject
- partial tensor consumed as complete: reject
- mesh mismatch: reject
- explicit reshard with ownership transfer
- replica divergence: reject

Extend #1018/#1019; reconcile existing heterogeneous execution and reclamation work before readiness.
