# Decision 2027-01-01: an actor may use a class of its own file

**Status:** Normative from 2027-01-01. Decided by the language owner. The details below
were written by Claude, and the owner can change them.

## The question

May an actor use a class that is declared in its own file? Compilers disagreed. Two
refused it, and the class had to be moved to another file and imported. The others
compiled it.

```atto
define class Parcel as
  pub let int weight;
  pub constructor(int weight) { self.weight = weight; }
end

define actor Scale as
  receive(ActorMail<Parcel> mail): void {
    val Parcel p = take! mail.value;
    stdio.println(to_string(p.weight));
  }
end
```

## Rule

**Yes, on every backend and for every kind of actor.** The class needs no import and no
special mark. In the actor it behaves exactly like an imported class.

This goes with the decision that
[an actor may call the functions of its own file](2027-01-01-actors-call-functions-of-their-file.md).

## Why

A class is a type and code. It holds no value that two actors could share, so using one
gives an actor nothing of another actor. Each object still has one owner, and an object
that is sent moves to the receiver.

## Details

- The actor may use the class as a local value, in its state, as a message, as an argument
  of `init`, with `new`, and for its static functions, under the same rules as for an
  imported class. What is refused for an imported class stays refused. For example, a
  backend may refuse an object as a message to an `untrusted` actor.
- What the class does counts as an effect of the actor. This includes its constructor, the
  start values of its fields, and its methods. So an actor cannot use a class to do what it
  may not do itself.
- The decision is about classes. It does not change what an
  [enum in an actor](2026-12-31-plain-data-enums-in-actors.md) may hold, and it does not
  decide about interfaces, type aliases and modules of the same file.

## Conformance

- The example compiles and runs on every backend that lets an object be a message.
- A general, a serial and an `untrusted` actor each make an object of a class of their file and
  call a method of it.
- The class may stand below the actor in the file.
- An object of such a class that was sent, or taken twice, is refused like one of an imported class.
- A class with an effect that the actor may not have is refused. The effect is tested in the
  constructor, in the start value of a field, in a method and in a static function.
