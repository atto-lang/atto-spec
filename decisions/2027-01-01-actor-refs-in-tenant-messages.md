# Decision 2027-01-01 — A message may hold an `ActorRef` of the same TenantVM

**Status:** Normative from 2027-01-01. The language owner was asked S-76, whether a
message may contain an `ActorRef`, and agreed. The details below were chosen to
complete the answer, and the owner can change them. Resolves S-76.

## Rule

A message, a reply and an `init` argument of an actor in a
[TenantVM](../spec/tenant-vm-terminology.md) may hold an `ActorRef` of an actor of
the **same TenantVM**. A reference never leaves its TenantVM.

```atto
define class Order as
  pub val int id;
  pub val ActorRef reply_to;
end
```

## Why

An actor can only send to another one if it has its reference. Without this rule it
knows just the actors that it spawned.

## Details

- In a frame, the reference is a number that means something only to the runtime of
  the sender's TenantVM. The runtime looks it up in that TenantVM's own tables.
- A tenant can make up a number. It then reaches an actor of the same tenant, or
  nothing. So a reference is no protection between the actors of one tenant. The
  security boundary is the tenant.
- A host can put a reference into its own message, and only one of that TenantVM.
- JSON has no form for an `ActorRef`. A value that holds one cannot be shown as JSON.
- This is the separate approval that the
  [actor data codec policy](../architecture/actor-data-codec-policy-v1.md) asks for,
  and only for messages inside one TenantVM. References between processes or machines
  stay refused there.
- The frames are described in
  [typed messages for actors in a TenantVM](../proposals/tenant-actor-messages-v1.md),
  which otherwise remains a proposal.

## Conformance obligations

- An actor that gets a reference in a message can send to that actor.
- A made-up reference never reaches an actor of another TenantVM.
- A value that holds a reference is refused as JSON.

Host-only models are not guest evidence. This decision does not allow any backend to
run untrusted code.
