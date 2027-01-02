# Typed messages for actors in a TenantVM v1

**Status: PROPOSED, except for `ActorRef`.** The language owner decided on
2027-01-01 that [a message may hold an `ActorRef` of the same
TenantVM](../decisions/2027-01-01-actor-refs-in-tenant-messages.md). The rest is
not decided. It writes down what two compilers do today, so that others can do
the same or the owner can change it. It adds no syntax. It gives no permission
to run untrusted code: every backend still refuses that.

## Why

An actor in a [TenantVM](../spec/tenant-vm-terminology.md) has its own memory,
and a message crosses into it as bytes. The host can be written in Rust, C#,
Java or C. All of them have to agree on those bytes, and on how a person writes
a message by hand.

```atto
define class Sale as
  pub val String item;
  pub val int count;
end
```

An actor that receives `ActorMail<Sale>` gets
`{"item": "tea", "count": 2}` from any host, and the host sends the same bytes.

## Frames

A message and a reply are each one MessagePack array of four:

| Part | Value |
| --- | --- |
| Version | `2`, the existing actor wire version |
| Schema | The text `atto.type.v1.` and the SHA-256, in hex, of the type written out in full |
| Digest | 32 bytes, the SHA-256 of `oreslang.actor.shape.v2/` and the shape |
| Value | By its shape |

The type written out in full includes the names of its fields and cases, so two
classes that only look alike have different schemas. The shape says only how
the value is laid out:

| Shape | Value | MessagePack |
| --- | --- | --- |
| `I` | `int`, `ActorRef` | integer |
| `B` | `bool` | boolean |
| `S` | `String` | text |
| `T[a,b]` | the fields of an object, in order | array |
| `A[a]` | array | array |
| `O[a]` | `Option`, **new** | empty array, or an array of one |
| `R[a,b]` | `Result`, **new** | `[true, value]` or `[false, error]` |
| `N` | `void`, **new** | nil |

An enum without fields is `I`, the number of its case. An enum with fields is a
`T`: the number of the case, then the fields of all cases, and those of the
other cases are zero.

Every number and length has its shortest form, so a value has one encoding. A
receiver refuses every other form, a wrong version, schema or digest, text that
is not UTF-8, and bytes after the end. Such a message never reaches the actor.
The actor does not fail and does not restart.

## Starting

- If the actor has `init` parameters, their values are its first message, as
  one frame with the shape `T[...]`. Until then it answers nothing else.
- An actor without parameters starts with its first message, or with an empty
  start turn that only the runtime can send.
- `on_start` is a turn of its own. A first message that fails does not undo it.

A turn commits its state and its mail together, by the rule in
[chapter 18](../spec/18-runtime-guarantees.md#commit).

## Values as JSON

A host program, a command line or a log needs the value as text. The type is
always known, so JSON follows it:

| Type | JSON |
| --- | --- |
| `int` | a whole number. `1.0`, `1e3` and anything outside 64 bits are refused |
| `String`, `bool`, `void` | a string, `true` or `false`, `null` |
| array | an array |
| class | an object with exactly its fields |
| enum | `"Case"`, or `{"Case": {its fields}}` if the case has fields |
| `Result` | `{"Ok": value}` or `{"Err": value}` |
| `Option` | `"None"` or `{"Some": value}` |
| `init` parameters | an array |
| `ActorRef` | none. A value that holds one is refused |

Missing, unknown and repeated fields are refused. This follows
[typed serialization v1](../language/typed-serialization-wire-v1.md): `Option`
and `Result` have an explicit tag, and JSON cannot name an actor. Fields come
out in the order of their declaration, so this is not the sorted profile of
that page.

## Decided: an `ActorRef` inside a message

The [codec policy](../architecture/actor-data-codec-policy-v1.md) says not to
serialize an `ActorRef` in its first slice, and that resolving one needs a
separate decision. The language owner made it on 2027-01-01, with choice A below.
Actors in a TenantVM need it: an actor can only send
to another one if somebody gives it the reference.

What the two compilers do today: an `ActorRef` in a frame is a number, and the
runtime looks it up in the tables of the sender's own TenantVM. A number that
is made up reaches an actor of the same tenant or nothing. It can never reach
another tenant.

| Choice | Result |
| --- | --- |
| **A. Allow it between actors of one TenantVM** (decided) | Works as today. A tenant can make up a reference to its own actors, and the tenant is the security boundary |
| B. Allow it, and check that the sender was given that reference | Also holds between the actors of a tenant. The runtime keeps a set for each actor |
| C. Refuse it | Actors of a tenant can only know the ones they spawned |

In all three, a reference never leaves its TenantVM and JSON cannot hold one.

## Limits

A tenant decides the names, types and replies, so a host treats them as hostile
input. Types nest at most 64 deep, and a reply is at most 16 MiB as JSON.
Work is bounded by the length of the input and of the output.

## What exists

| Part | Where | Evidence |
| --- | --- | --- |
| Compiler | atto-source.rs `nominal/wasm --tenant-vm`, commit `ed4bef09` | 13 scenarios with a second MessagePack implementation |
| Runtime and JSON | atto-source.llvm, `TenantVmTypes.cpp` | 59 frames written by a third implementation, and random types and values |
| Hosts | Rust, .NET and Java bindings of that runtime | One shared table of cases, `typed-cases.tsv`, run by each host |

These are tests of the authors on Linux and macOS. There is no conformance
fixture yet, and nobody outside has reviewed the security.

Not covered: `double`, `byte`, sized integers, maps, tuples and streaming. A
compiler refuses an actor that needs them, by name.

## Test plan

1. The table of frames becomes a shared fixture. Every backend writes and reads
   each frame.
2. Every shortened frame, and every frame with one changed byte, is refused or
   is another whole value of the type.
3. An actor whose message is refused keeps its state and is not restarted.
4. A made-up `ActorRef` never reaches another tenant.
