# Proposal 2027-01-02: calls and `new` inside `handle_state`

**Status:** Proposed. Written by Claude; the language owner has not decided it yet.

## The question

May the block of `handle_state` call an ordinary function, or create an object?
Compilers disagree today.

```atto
define class Row
  let String title;
  let int amount;
  constructor(String title, int amount) { self.title = take! title; self.amount = amount; }
end

fnc doubled(int n): int { return n * 2; }

define actor Shelf as
  state { let Array<Row> rows = []; }
  receive(ActorMail<int> mail): void using state.read, state.write {
    val int n = mail.value;
    self.handle_state(critical-write |s| -> { s.rows.push(new Row("milk", doubled(n))); });
  }
end
```

| Compiler | A call or `new` inside the block |
| --- | --- |
| Cranelift, LLVM, .NET | accepted |
| Java | refused |
| Graal | not checked |

Chapter 05 refuses it, in a detail that is marked as proposed. Shared conformance programs use it.

## Proposed rule

The block may call functions and methods, and may create objects, when everything it calls
finishes at once and cannot reach the actor.

Still refused inside the block, also when it happens in a function that the block calls:

- anything that may wait: `await`, `select`, a `susp` function;
- `send`, `spawn`, and taking mail;
- another `handle_state`, and a call of the actor's own methods, because they could open one;
- `stop!`.

A call whose effects the compiler does not know is refused.

## Why

- The functions of the file cannot reach `self` or the state, unless the block passes them a
  value. So they cannot start a second access to the same state.
- Without the rule, each object must be built before the block. That is not possible when it
  depends on a value in the state, and it makes ordinary object-oriented code harder to write.
- The lock is held for a longer time if the function is slow. A loop in the block can already do
  that, and the limits of the turn count the work of the function too.

## Details

- A value of the state may be lent to the called function under the usual rules. It cannot be
  kept after the call.
- If the function panics or throws, the block ends as if the error happened in the block itself.

## Conformance

- The example works on every backend, for general and serial actors.
- A method of an object in the state may be called, and may change it under `critical-write`.
- Each refused case above has a program that must not compile, directly and two calls deep.
