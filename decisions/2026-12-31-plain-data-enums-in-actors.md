# Decision 2026-12-31 — An actor may use a plain-data enum from its own file

**Status:** Normative from 2026-12-31. The language owner was asked S-73 and said to
go ahead with the recommendation. Resolves S-73.

**Amended 2027-01-01.** The owner said that the answer must not depend on the backend,
and that the ownership rules must be right in every compiler. The details below complete
that. The owner was asked about them on the same day and left the decision to the sessions
that worked on it, so this is not an explicit yes to each point, and the owner can change
them. New since 2026-12-31: `double` and the `ActorRef` of a declared actor are plain data,
the same rule covers mail and the arguments of `init`, `untrusted` actors are decided, and
the ownership rules are written down. The owner agreed to the `ActorRef` separately on
2027-01-01.

## Rule

An actor may use an enum declared in its own file when the enum is **plain data**: each
payload is `int`, `bool`, `String`, `double`, the `ActorRef` of a declared actor, another
plain-data enum, or a record of these. It may use the enum everywhere: as state, as mail,
as an argument of `init`, and in its code. This is the same on every backend.

```atto
define enum Level { Low, High { by: int, note: String } }

define actor Meter as
  let Level level = Level.Low;

  receive(ActorMail<Level> mail): void using state.read, state.write {
    val next = mail.value;
    self.handle_state(critical-write |s| -> { s.level = next; });
    val now = self.handle_state(critical-read |s| -> s.level);
    stdio.println(match now over on Level.Low -> "low", on Level.High { note } -> note end);
  }
end
```

## Ownership

A plain-data enum is a value, like an `int` or a `String`.

| Code | Meaning |
|---|---|
| `val b = a;` `m.send(a);` `spawn Meter(a)` | Copies the value. `a` can still be used. |
| `take! a` | Gives the value away. Using `a` after it is an error. |
| `\|s\| -> s.level` in a state guard | Gives a copy. A later write to the state does not change it. |
| `\|s\| -> borrow! s.level` in a state guard | An error, also in an arm of a conditional or a match. A guard never lends state. |
| `\|s\| -> take! s.level` in a state guard | An error. The state cannot be left without a value. |
| `value.by = 1` | An error. The payload of an enum does not change. |

Nothing in such a value can change, so a compiler may share it between actors instead
of copying it. Sharing must not be visible.

An `ActorRef` is a handle. Copying it does not copy the actor, and losing it does not end
the actor. So an enum with an `ActorRef` is copied like any other plain-data enum, and a
`match` copies the reference out of it. Everything that is refused for a plain `ActorRef`
is refused for an enum that can hold one, also through an alias or a nested enum: making
one from a value of a type parameter, moving it into a thread, and saving it with the
state of an actor that outlives its process.

If any payload of any case has an owner, for example an array, the enum is not plain
data. The whole enum has one owner then, and it moves.

## Why

A plain-data enum is only a type. It gives the actor no function and no state. An
`ActorRef` in it gives an actor nothing that a field of type `ActorRef` does not already
give it. Such an enum is also what an actor needs to
[convert an enum whose cases changed](../proposals/actor-upgrade-from-syntax-v1.md)
in a live upgrade.

## Details

- This is the capability decision that
  [implicit-receiver-qualified-calls-v1](../language/implicit-receiver-qualified-calls-v1.md)
  asks for, and only for these enums. A backend that isolates an actor from other
  declarations of its file still does so for modules, interfaces, aliases and every other
  enum. [Functions](2027-01-01-actors-call-functions-of-their-file.md) and
  [classes](2027-01-01-actors-use-classes-of-their-file.md) were decided later.
- Each check of an `ActorRef` at an actor boundary also applies to an `ActorRef` inside
  an enum.
- An `untrusted` actor may hold such an enum and use it in its code, if no payload has an
  `ActorRef`. Mail to an `untrusted` actor follows the rules of its boundary, which can
  refuse enums.
- [A generic copy](2027-01-01-generic-enum-variants.md) such as `Poll<int>` is plain data
  exactly when the same enum written with `int` is.
- A compiler must not expand an enum again for each use, because a small file can
  nest enums so that the expansion doubles at every level. The same holds at run time
  for a value whose layers share a part.

## Conformance obligations

- Accept an actor that holds a plain-data enum as state, matches on it, receives it as
  mail, takes it as an argument of `init`, and nests one plain-data enum in a record
  payload of another.
- Accept a `double` and an `ActorRef` as payload.
- Keep an `ActorRef` in an enum in state, send through it after a `match`, and keep it
  across a live upgrade, a migration block and the way back.
- Reject a value of a type parameter where an enum that can hold an `ActorRef` is
  expected, also inside `Option` and `List`.
- On a backend with same-file isolation, reject the same actor when a payload is a class
  or a `List`.
- Accept a use after `val b = a` and after `send(a)`, also with an `ActorRef` inside.
  Reject a use after `take! a`, and a second use of an enum with a `List` after it moved.
- Reject another enum in the same place, even one with the same cases and fields: an enum is
  known by its name. This and the use after a move are separate obligations.
- Reject a state guard that returns `borrow! s.level`, directly or in an arm.
- Convert one enum into another in an `upgrade from` block and back in `downgrade to`.

The programs of `tests/fixtures/enum-actors-v1` in atto-source.cranelift cover the points
about state, mail, `init` and ownership. `wrong_mail` and `other_enum` send or store another
enum, and `used_after_take` and `sent_after_take` use one that was given
away. Host-only models are not guest evidence.
