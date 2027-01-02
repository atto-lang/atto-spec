# Change a running actor

A short guide for people who write actors. You can give a live actor new code without
stopping the program. The actor keeps its address, its state and its queued messages.

This page explains, it does not define. The rules are in
[chapter 27, section 3](../spec/27-actor-heaps-stacks-and-hot-upgrade.md#3-hot-upgrade).

The examples change this actor:

```atto
define actor Cart as
  let int cents = 0;
  receive(ActorMail<int> mail): void using state.read, state.write {
    val total = self.handle_state(critical-write |s| -> { set s.cents <- s.cents + mail.value; return s.cents; });
    stdio.println("total " + to_string(total));
  }
end
```

## Which changes need extra code

| You change | You write |
|---|---|
| Only what the methods do | Nothing |
| The order of the state fields | Nothing |
| A new state field with a literal, such as `let int items = 0;` | Nothing. To be able to go back, a `downgrade to` block |
| A state field that is removed, renamed or gets another type | An `upgrade from` block |
| The type of the messages | Nothing in the actor, but mind the [order of the upgrades](#when-the-messages-change) |

A type also changes when a type inside it does. If `Money` gets a field, every state field
and every message that contains a `Money` has changed.

`init` and `on_start` do not run during an upgrade. A new field needs its value from a
literal or from a block.

## Write the blocks

The new version renames `cents` to `amount` and adds a currency:

```atto
define actor Cart as
  let int amount = 0;
  let String currency = "EUR";
  upgrade from (int cents) as |old, s| -> { s.amount = old.cents; }
  downgrade to (int cents) as |cur, s| -> { s.cents = cur.amount; drop! cur.currency; }
  receive(ActorMail<int> mail): void using state.read, state.write {
    val total = self.handle_state(critical-write |s| -> { set s.amount <- s.amount + mail.value; return s.amount; });
    stdio.println("total " + to_string(total));
  }
end
```

- The list in parentheses names **all** state fields of the other version.
- `upgrade from` builds the new state from the old one. `downgrade to` does the reverse.
- Fields with the same name and type are carried over without a line in the block.
- A value that you give up must be named: `drop! cur.currency;`. So nothing is lost by
  accident.
- A block only computes. It cannot print, wait, send or start anything.

Write the `downgrade to` block together with the `upgrade from` block. Without a way back, a
version that changes the state cannot be tried on a part of the actors first, and cannot be
rolled back.

If a block fails, for example because it divides by zero, the actor keeps its old code and
its old state.

## What the compiler tells you

| Message | What to do |
|---|---|
| `E_UPGRADE_MIGRATE_MISSING: … field 'cents' was removed or renamed, which needs an 'upgrade from' block` | Write the block |
| `E_UPGRADE_MIGRATE_MISSING: … no 'upgrade from' block names exactly the previous fields` | Correct the list in parentheses |
| `E_UPGRADE_FIELD_UNDISPOSED: … field 'currency' is neither read nor carried` | Use the field, or write `drop!` |
| `E_UPGRADE_MIGRATE_IMPURE: a migration block may only assign fields of 's' and drop! fields of 'old'` | Move the other work out of the block |

These texts are from the .NET compiler, which can compare two versions before you deploy:
`oresnet check-actor-upgrade OLD.atto NEW.atto`. Every running process makes the same check
before it takes a new version, and a refusal changes nothing.

## What happens to work in progress

- **A receive that has begun** finishes on the old code, also if it is waiting for
  something. Old and new code never run at the same time in one actor.
- **Queued messages** that the new code can read go to the new code. If one that it cannot
  read is in the queue, the old code handles the queue up to and including that message.
- **New messages** wait in the mailbox meanwhile.
- **Requests** get their answer from the code that takes them. If you change the answer type
  of a request, the old code still answers the ones in the queue. A caller that sends the
  old form later gets an error at once.

This waiting has a time limit. Your operator chooses what happens when it is over:

- **roll back:** the actor stays on the old code. Nothing is lost.
- **cancel:** the receives that are left are cancelled, with their cleanup, and old messages
  that are left are lost and counted.

An actor whose receive waits in an endless loop never finishes by itself. It can only be
upgraded with `cancel`. Prefer receives that end.

## When the messages change

While an actor waits for its switch, and after it, a sender may use the wrong version of a
message. `send` then returns an error:

- `FULL`: the actor will take this message after its switch. Try again.
- `CLOSED`: the actor no longer takes this form. Upgrade the sender.

So upgrade the **receiver first** when you add a message, and the **senders first** when you
remove one. To replace a message, add the new one, upgrade the senders, then remove the old one.

With an enum as message type, only the case that was sent counts. You can add, remove and
move cases, and messages of all other cases are not affected.

## Roll it out

`atto-deploy` changes the actors of one or several running processes:

```sh
atto-deploy inspect --service shop
atto-deploy canary --service shop --cohort Cart --source cart.atto --compiler atto-llvm \
  --steps 1,10,50,100 --samples 500 --step-timeout 120
```

This tries the new version on 1 percent of the carts, then on more. If one fails, all go
back to the old version by themselves. The
[command reference](https://github.com/atto-lang/atto-deploy.rs/blob/main/docs/CLI_REFERENCE.md)
lists what each compiler supports.

## Where it works

On 2027-01-01, for actors with `receive(ActorMail<T>)`:

| | LLVM and Cranelift | .NET | Java |
|---|---|---|---|
| New code, new fields with literals | Yes | Yes | Yes |
| Blocks for `int`, `bool`, `String` and enums | Yes | Yes | Yes, except in programs compiled ahead of time |
| `cancel` when the time is over | Yes | Yes | Yes, from a host program |

The Rust and WebAssembly compiler checks upgrades but cannot change a live actor.
