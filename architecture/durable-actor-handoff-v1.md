# Durable actor handoff and recovery v1

Proposed contract for a host using [Theatre outcomes](theatre-durable-outcome-v1.md),
[distributed delivery](std-distributed-v1.md) and [local WAL](std-wal-v1.md).
No syntax change or backend qualification is implied.

## What a reply establishes

Name the profile, stream and operation with each observation. The following
are separate facts. In a replicated implementation they need not occur on
one node or in the order shown.

| Observation | Required evidence | What the caller can infer |
|---|---|---|
| Accepted | Admission decision for this attempt | Capacity was granted. Volatile admission can disappear. |
| Appended | Complete local batch and position | Bytes reached the provider. They may be lost. |
| Locally durable | Successful data flush and any required watermark publication | The batch survives the stated local crash model. |
| Replicated | Named replicas and matching history | Those replicas received the record. A quorum has its own rules. |
| Committed | Successful local transaction or a consensus decision for the active membership | The selected authority made the decision. |
| Applied | State transition, operation receipt, consumed input and outbox intents published atomically | Recovery observes one consistent result. |
| Acknowledged | Caller received a typed reply naming the promised milestone | No stronger milestone is implied. The caller may still need to persist the reply. |

A durable mailbox acceptance requires its own committed admission record.
It does not acknowledge application. A final processed answer requires
commit and application. External delivery requires a separate downstream
confirmation. A timeout, cancellation or disconnect after dispatch leaves
the outcome unknown. Resolve with the same logical identity.

## Handoff

1. The authority commits a candidate directory epoch and incarnation for
   the tenant-qualified actor. Keep the new route unpublished. Check grant
   provenance and the exact target before attempting a claim.
2. In one serialized storage transition, require a strictly newer directory
   epoch and install its incarnation alongside a fresh journal fence. The
   counters have independent domains. The storage transition cuts off the
   old writer. A directory proposal, clock expiry or failed ping cannot do so.
   If the claim outcome is unknown, obtain a new grant before taking over.
3. Keep the new actor private. Recover a compatible checkpoint and contiguous
   committed suffix or replay from the beginning. Recover pending input,
   deduplication state and outstanding effects. Discard a partial restore.
4. Recheck the journal fence and applied head. Publish only with a directory
   compare-and-swap against the still-current grant. A concurrent takeover
   invalidates a late completion, even if the event head did not change.
5. Compare the target and grant at admission. Recheck the fence inside
   every storage mutation. A replacement can reuse an incarnation number.
   An in-memory retry needs the original epoch and incarnation. A journal
   retry requires recovered coverage of the operation identity.

Concurrent execution is allowed. Commit the actor transition against the
observed state version. Recompute after a conflict. During checkpoint or
migration, suspend new admission or durably queue it behind the boundary.
A fork uses an independent identity and must not dispatch the original
actor's pending effects.

## Optional bounded sender profile

This stricter profile reserves one lane per authenticated sender per stream.
Unlike a transport correlation number, the durable sequence is contiguous.
An operation is the tenant-qualified logical stream, sender, monotonic
session and positive sequence. Bind the canonical request including protocol
version to that key. Persist both at the source before sending.

- Start a session at sequence one. Do not advance past an unretired call.
  A new session cannot displace pending work. A gap or capacity refusal
  leaves the original lane unchanged. Completion can record an empty refusal.
- Deliver a pending item only to the current owner. Commit its consumption,
  events, receipt and outbox intents together. A lost reply retrieves the
  original receipt. A different body under the live key is a conflict.
- Deduplicate external effects by stream, operation and effect position.
  An effect may have run before the sender learned of its confirmation.
- Require durable caller acknowledgement and confirmation of all effects
  before retiring a receipt. Atomically reclaim the request, reply and
  confirmed intents and preserve the sender watermark. Earlier calls remain
  retired forever. Report an expired result as unknown and never reapply.
- Bound sender identities, outstanding slots, request and reply bytes,
  and effect batch sizes. At exhaustion reject new work without evicting
  a watermark. A checkpoint alone does not authorize history deletion.

## Required evidence

Include a crash before processing and one after commit before reply, two
concurrent claims for the same epoch, takeover during replay, stale writes
with an unchanged head, a failed outbox insert, a retried external effect,
and replay after retirement. Also record capacity refusals, a reused
incarnation and a snapshot rejected by schema. Report local storage,
consensus, compiled guests, fault simulation and physical hosts separately.
