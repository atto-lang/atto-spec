# Actor proofs

Machine-checked proofs about a small model of atto's actors: many actors, any
schedule, suspension, cancellation, failure, messages and memory. Lean 4, no
other libraries.

```sh
lake build      # checks every proof, and that none uses sorry or a new axiom
./controls.sh   # breaks 17 rules of the model one at a time; each must fail to prove
```

## What is proved

| File | Result |
|---|---|
| `Rules` | Two rules for showing an actor invariant holds in every schedule: one for ordinary actors, one for `serial`. Both need the invariant to hold at every `await` |
| `Suspension` | The number of live receives stays within its limit. A wake-up ticket works at most once. A failed turn leaves state and mail as they were at the last commit |
| `Independence` | A check on two steps. If it passes, they reach the same state in either order, and neither enables or blocks the other |
| `Delivery` | Mail from one sender to one mailbox arrives in the order the sender's turns commit, and within a turn in the order it was sent. The receiver starts mail in arrival order |
| `Heap` | One actor cannot change or observe another's memory, whatever addresses it uses, provided every access is checked. Freed memory is blank and a retired incarnation is refused |
| `Ownership` | An object moved through a message has one holder at all times, including when the sender fails |
| `Examples` | A producer, a till and a bank: safe versions proved for every schedule, broken versions shown by an exact schedule |
| `Supervision` | No window holds more restarts than the budget, for any history of failures. When a steady crash loop is stopped, with one supervisor or any number of nested ones |
| `Order` | An order cannot ship unpaid, over every message history |

Theorems named `control_…` show that removing a rule breaks the result. For
example, publishing a message before its turn commits lets a failed turn send it
twice, or leaves one object with two owners.

## What is not proved

- **That any compiler or runtime matches this model.** It was written by hand
  from [chapters 5, 18, 25 and 27](../../../../spec/) and from reading the runtimes. No
  proof here is evidence about compiled code.
- That every compiled load and store is checked. `Heap` assumes it.
- That a backend commits at every `await`. The model takes that rule from chapter
  18, where it is decided. Two backends skip it when the receive does not pause.
- Progress: that mail is eventually handled, or that actors do not deadlock.
- That supervisors stop, restart and escalate in the right order. `Supervision` is
  only about when a budget is used up. The
  [supervision explorer](https://github.com/atto-lang/atto-model-checker.rs) checks the
  order in small trees.
- Mailbox size, timers, child tasks, independent methods,
  borrows and frozen sharing.
- Parallel segments of one actor. The model runs one segment of an actor at a
  time. Chapter 25 allows several for an ordinary actor. A backend that does so
  must still publish turns in the order they commit, or `Delivery` does not
  apply to it.
- Partial-order reduction itself. `Independence` proves the fact it relies on.
