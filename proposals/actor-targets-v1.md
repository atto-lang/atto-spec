# Sending to many actors: ActorTargets, ActorGroup and PubSub

**Draft design, revised 2026-12-31.** No compiler implements this page yet.

There are three ways to reach many actors. They differ in who decides the recipients.

| Use | When | Who decides the recipients |
|---|---|---|
| `ActorTargets<T>` | The graph is known when the actor starts, such as a sensor and the alarms it drives | Whoever spawns the sender. The list never changes |
| `ActorGroup<T>` | Interchangeable or cooperating actors come and go, such as a worker pool | Whoever manages the group |
| `PubSub<K, T>` | The sender should not know who listens, such as events in a chat room | The subscribers |

All three deliver to the ordinary mailbox as `ActorMail<T>`, admit each recipient
separately without waiting, and return the same `DeliveryReport`.

Groups and pub/sub belong to [Atto Ensemble](../architecture/atto-theater-v1.md),
in `std.theatre.ensemble.groups` and `std.theatre.ensemble.pubsub`. `ActorTargets`
belongs to the runtime because it is only a list of references. It has no registry
and no membership, so it needs nothing from Ensemble.

## What exists and what is new

| Part | State |
|---|---|
| Names Atto Theater and Atto Ensemble, and the `std.theatre` modules | Accepted architecture, not implemented |
| `ActorGroup` membership, string-named `Topic<T>`, `Subscription<T>.next()` | Specified in [actor pub/sub v1](../language/actor-pubsub-v1.md), not verified in any backend |
| `ActorGroup.dispatch_one` | Specified in [actor job envelope v1](../language/actor-job-envelope-v1.md) |
| `ActorTargets.of` and `broadcast` | Proposed by the first version of this page |
| `builder`, `ActorSlot`, `init(...)`, `ActorGroup.broadcast`, `PubSub<K, T>`, one shared report | Proposed here |

## ActorTargets

```atto
define enum Zone {
  Hall,
  Garage
}

define enum AlarmMsg {
  Raise { zone: Zone, level: int },
  Clear { zone: Zone }
}

define actor Sensor receives int as
  state {
    val ActorTargets<AlarmMsg> targets;
    val Zone zone;
  }
  init(ActorTargets<AlarmMsg> alarms, Zone zone): void using state.write {
    handle_state(critical-write |s| -> { s.targets = alarms; s.zone = zone; });
  }
  receive(ActorMail<int> mail): void using state.read {
    val zone = handle_state(critical-read |s| -> s.zone);
    val report = self.targets.broadcast(AlarmMsg.Raise { zone: zone, level: mail.value });
    if (report.admitted_count < report.count) { panic! Error("an alarm refused a message"); }
  }
end
```

**Typing.** `T` is the message, not the actor class. A list may mix actor classes
as long as every one of them receives `T`.

**Building a list.** `ActorTargets<T>.of(a, b)` takes the targets directly.
`ActorTargets<T>.builder(limit)` with `add(ref)` and `build()` collects them in a loop.
Both `of` and `build` return a `Result`, keep insertion order, allow an empty list, and fail with
`DuplicateTarget`, `InvalidTarget` or `ResourceLimit`. A list holds at most 256 targets.

**State access.** Every actor, `serial` included, reads and writes its state fields only through
[`handle_state`](../decisions/2026-12-22-actor-hop-fences.md). A runtime may skip the lock or use another kind
for a `serial` actor. The source is the same.
The call needs no `self.`, because an unqualified call
[looks at the actor first](../language/implicit-receiver-qualified-calls-v1.md). `self.handle_state` means the same.

**Holding a list.** The field is private and fixed. `self.<field>.broadcast(x)` is
the only operation on it. It is not a read of the field: the list never reaches the actor's code. It stands outside
`handle_state` because a callback may not send. A `PubSub` field is used the same way, through `publish` and `subscribe`. The field name is free. Reading, returning or replacing the list
is a compile error, and so is a broadcast inside a critical callback. The payload is evaluated once,
before the first admission.

**Passing a list on.** A named list given to `spawn` or `slot.spawn` needs `copy!` or `take!`,
even when it is not used again:

```atto
val siren = spawn Siren(copy! panel_targets);   // panel_targets is still usable
val lamp = spawn Lamp(take! panel_targets);     // panel_targets is not usable after this
```

Without a marker, Atto [lends an argument for the length of the call](../language/implicit-argument-borrow-v1.md)
and never turns that into a copy or a move. The new actor keeps the list for longer than the call, so a loan is a
compile error. A last use is no exception, because adding a line below it would change what the call means.
A list made in the argument itself, such as `ActorTargets<T>.of(a)?`, has no other owner and needs no marker.
An ordinary function that only reads the list, or copies it, takes it without a marker.
A parameter of `init` always belongs to the new actor. A named `PubSub` follows the same rule.

**Effects.** `broadcast` reads the sealed list, so its callable declares `using state.read`,
like any [state access](../language/actor-attached-state-and-lifecycle-v1.md#effects-and-guarded-capabilities).
`publish` and `subscribe` on a `PubSub` field do too. Each also needs the same outbound effect and
authority as a direct send of `T`. `init` declares `using state.write` to store its arguments.

**Payload.** `T` must be a fixed-size value that can be copied: `int`, `bool`, or an
enum whose fields are. Owned values are rejected until sharing one payload among
recipients is specified.

## init(...)

`spawn Sensor(copy! alarms, Zone.Hall)` passes its arguments to `init`. It runs once per actor
instance, before `on_start` and before any mail. A `val` field without an initial
value must be assigned exactly once in `init`. `init` cannot suspend, send, or be called.

A restart does not run `init` again, because the actor restarts from stored state.
`on_start` still runs for each incarnation, on that state.

**Initial values and restarts.** A field gets its initial value once per instance: from its
declaration, from `init`, or, if neither sets it, from `on_start`. All writes below are made inside `handle_state(critical-write ...)`.

| Field that `on_start` writes | First start | After a restart |
|---|---|---|
| Has no value from its declaration or `init` | The write gives its initial value | The stored value stays and the write is skipped |
| Already has a value from its declaration or `init` | Ordinary write, kept | Ordinary write, kept |

```atto
state {
  let int count;
  let int starts = 0;
}
on_start(): void using state.write {
  handle_state(critical-write |s| -> {
    s.count = 0;               // first start only: a restart keeps the stored count
    s.starts = s.starts + 1;   // every start
  });
}
```

The compiler decides this for each field from the source. It does not matter whether the actor has an `init`,
so adding one cannot change what `on_start` does to other fields. `init` must set a field on every path or on none.
If the first start fails before `on_start` commits, nothing is stored and the next start counts as the first.
New code should give a field its value in the declaration or in `init`, and use `on_start` for work that
each start repeats, such as subscribing.

This replaces the header form
`define actor X(ActorTargets<int> downstream)` from the first version of this page.
[Grouped spawn options](../language/actor-spawn-options-v1.md) keep their `with { init { ... } }`
section for spawns that also set scheduling or resources. One spawn cannot use both.

## Cycles

An actor needs its targets when it starts, so a cycle needs one reference that
exists before its actor does.

```atto
val slot = ActorSlot<Panel>.reserve();
val panel = slot.actor_ref();
val alarm_targets = ActorTargets<PanelMsg>.of(panel)?;
val alarm = spawn Alarm(take! alarm_targets);
// The panel sends to the alarm, and the alarm reports back to the panel.
slot.spawn(ActorTargets<AlarmMsg>.of(alarm)?);
```

- `reserve` claims the identity, mailbox and quota under the same supervisor, and with the same
  failures, as `spawn`.
- Mail sent before `slot.spawn` waits in the bounded mailbox. No handler runs.
- `slot.spawn` takes the arguments of `init` and can be called once.
- Dropping an unused slot ends the instance. Sends to it then report `Terminated`.

No actor ever runs with missing targets, so handlers need no "not wired yet" case.

## DeliveryReport

`broadcast` and `publish` never wait, retry or run a receiver. They try every recipient
in order and return a report that must be used.

| Member | Meaning |
|---|---|
| `count` | Recipients attempted |
| `admitted_count` | Mailboxes that reserved room for the message |
| `status_at(index)` | `Admitted`, `Full`, `Closed`, `Terminated` or `Denied` |

`Full` is a mailbox at its limit. `Closed` is an actor that is stopping. `Terminated`
is one that has ended. `Denied` is missing authority, and is checked first so
that it does not reveal whether the actor is alive.

**`Admitted` means that room was reserved, not that the message will arrive.** A turn's
sends are published when the turn commits, as [chapter 18](../spec/18-runtime-guarantees.md#commit)
says. The message is lost if the turn fails, or if the recipient ends first.
A refusal by one recipient does not undo the others. The room counts against each
mailbox's limit until the turn ends.


The sender chooses the policy: ignore a loss, count it, or panic when a barrier downstream
would otherwise wait forever. A panic fails the turn, so nobody receives that turn's messages,
including the recipients that reported `Admitted`. Waiting for space is not offered because two
actors in a cycle could wait for each other.

## Turns and order

- **A failed turn sends nothing.** Every `send`, `broadcast` and `publish` of that turn is
  dropped and the reserved room is released.
- **Every `await` commits.** It ends one step of the receive and starts the next, and each step is one turn here.
  The state and the sends made before the `await` stay, even if a later step fails.
  [Chapter 18](../spec/18-runtime-guarantees.md#commit) has the rule (S-67, decided 2026-12-31).

**Order from one sender.** Mail from one sender to one mailbox arrives in the order the
sender's turns commit, and within a turn in the order it was sent. When one turn
starts after another has committed, its mail always arrives later.

| Two sends by one actor to one mailbox | Order |
|---|---|
| In the same turn | As sent |
| In one receive, before and after an `await` | As sent |
| In two receives of a `serial` actor | As the receives ran |
| In two turns that overlap, such as receives of an ordinary actor or a child task | Either. Do not rely on it |

There is no order between senders or across mailboxes. `mail.sequence` does not add one.
It identifies an accepted send and is never reused, but it may have gaps and may arrive out of number order.
A gap does not mean that mail was lost.

## Restarts

A target that restarts stays in the list and keeps its queued mail. This follows
[chapter 18](../spec/18-runtime-guarantees.md), where a reference addresses the
instance and a restart never strands its callers. The first version of this page
dropped a restarted target. A target that has ended stays in the list as `Terminated`. A later actor
in the same slot never receives its mail.

## ActorGroup

`ActorGroup<T>.broadcast(x)` sends to every member at the moment of the call and
returns a `DeliveryReport`. `dispatch_one` picks a single member. Joining a group
does not subscribe an actor to anything. A group is typed by message, like a target
list, so its members may be different actor classes.

## PubSub keyed by an enum

```atto
define enum ChatTopic {
  Lobby,
  Room { id: int }
}

define enum ChatEvent {
  Joined { user: int },
  Left { user: int }
}

define actor RoomView receives ChatEvent as
  state {
    val PubSub<ChatTopic, ChatEvent> chat;
    val int room;
  }
  init(PubSub<ChatTopic, ChatEvent> chat, int room): void using state.write {
    handle_state(critical-write |s| -> { s.chat = chat; s.room = room; });
  }
  on_start(): void using state.read {
    val room = handle_state(critical-read |s| -> s.room);
    do match self.chat.subscribe(ChatTopic.Room { id: room }) over
      on Ok(_) -> { }
      on Err(_) -> { panic! Error("could not subscribe"); }
    end
  }
  receive(ActorMail<ChatEvent> mail): void {
    do match mail.value over
      on Joined { user } -> { stdio.println(user); }
      on Left { user } -> { stdio.println(user); }
    end
  }
end

// In any actor that holds the same PubSub:
val report = self.chat.publish(ChatTopic.Room { id: 7 }, ChatEvent.Joined { user: 42 });
```

**Topics are enum values.** A misspelled topic is a compile error. Two keys name the
same topic when they are equal by `eq`, which compares the variant and its fields. Variants
may carry `int`, `bool` and plain enum fields for topics known only at run time.
Strings stay out of keys in this version. A topic needs no declaration. It exists while it has a
subscriber. `PubSub.new(max_topics: n)` bounds how many can.

**One message type per PubSub.** `subscribe` compiles only in an actor that receives `T`, so
every delivery is an ordinary `ActorMail<T>`. When topics carry different events, make `T`
an enum. When their subscribers are unrelated, use two `PubSub` objects. We considered a
message type per topic variant. An actor subscribed to two topics would then need a union mailbox, and
the compiler would have to derive the message type from the key's value. That is a lot of type system for
something a second `PubSub` already gives.

**Subscribing.** An actor subscribes and unsubscribes only itself. Subscribing twice to one topic is one
subscription. It survives a restart, like the reference, and ends with the instance.
`subscribe` can fail with `ResourceLimit` or `Denied`. A publisher that is also a subscriber receives its own message.

**Publishing.** Recipients are the subscribers at the moment of the call. No
subscribers is a normal result with `count` 0. Nothing is stored or replayed. `PubSub` is local to one runtime.

**Relation to pub/sub v1.** That page delivers into a separate queue read with
`subscription.next()`, and its `RELIABLE` policy admits all recipients or none. Both remain available through `Topic<T>`.
`PubSub.publish` corresponds to its optional `LOSSY` policy, with the losses reported to
the publisher. We made this the default because one slow subscriber should not stop
everyone else's delivery.

## What we borrowed

| Question | Prior art | Decision here |
|---|---|---|
| Giving an actor its references | [Pony](https://tutorial.ponylang.io/types/actors.html) constructors and [Akka](https://doc.akka.io/libraries/akka-core/current/typed/actor-lifecycle.html) behavior factories take them as arguments. [Gleam](https://hexdocs.pm/gleam_otp/gleam/otp/actor.html) and [Elixir](https://hexdocs.pm/elixir/GenServer.html) run an initializer before the first message | `init(...)` |
| Cycles | [Gleam](https://hexdocs.pm/gleam_erlang/gleam/erlang/process.html) creates a typed name before the process that will own it. Pony can pass `this` out of a constructor | A reserved slot. It is a real reference rather than a name, so nothing is looked up |
| Typed references | Gleam's `Subject(message)` and Akka's `ActorRef[T]` are typed by message | Lists, groups and pub/sub are typed by message |
| Restarts | In [Akka](https://doc.akka.io/libraries/akka-core/current/general/addressing.html) a restart is not visible through the `ActorRef`. A raw [Erlang](https://www.erlang.org/doc/system/ref_man_processes.html) pid belongs to one process, so code that must survive restarts uses a name | Akka's rule, which chapter 18 had already chosen |
| Full mailbox | [Akka](https://doc.akka.io/libraries/akka-core/current/typed/mailboxes.html) mailboxes are unbounded unless configured. [Pony](https://tutorial.ponylang.io/runtime-basics/backpressure.html) pauses senders to an overloaded actor | Always bounded, and the sender is told. Pausing hides the cause and is risky in a cycle |
| Stopped target | A message to a terminated Erlang process does not arrive, and the sender is not told | Reported as `Terminated` |
| Groups | [Erlang `pg`](https://www.erlang.org/doc/apps/kernel/pg.html) keeps membership and leaves sending to the caller. [Akka routers](https://doc.akka.io/libraries/akka-core/current/typed/routers.html) pick one or broadcast | Membership is separate from subscription, with `dispatch_one` and `broadcast` |
| Pub/sub | [Phoenix.PubSub](https://hexdocs.pm/phoenix_pubsub/Phoenix.PubSub.html) uses string topics such as `"users:123"` and delivers to the process mailbox. [Akka's `Topic[T]`](https://doc.akka.io/libraries/akka-core/current/typed/distributed-pub-sub.html) has one message type. [Elixir's `Registry`](https://hexdocs.pm/elixir/Registry.html) removes a crashed process's keys | Enum keys that can carry data, one message type, ordinary mailbox delivery. Phoenix delivers duplicate subscriptions twice, and we do not |

## Conformance work

The [candidate fixtures](https://github.com/atto-lang/atto-platform-conformance/tree/main/contracts/actor-targets-v1)
follow the first version of this page. They need the `init` form, `Terminated` in place
of `Stale`, and a restart case that still delivers. New cases are needed for mixed
actor classes, a cycle through a slot, an unused slot, a topic key with data, a
second subscribe, publishing with no subscribers, and one full subscriber among several.

A backend without this profile must reject it before producing an executable.
Carrying mail by printing does not satisfy this page.
