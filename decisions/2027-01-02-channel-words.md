# Decision 2027-01-02: one meaning for each word before `readch` and `writech`

**Status:** Normative from 2027-01-02. The language owner decided what `do readch`,
`nb readch` and `try readch` do, and asked for the same answer for `writech`. The table,
the details and the two points under "What this settles" were written by Claude, and the
owner can change them.

## The question

A channel operation can have `do`, `nb` or `try` in front of it. Chapters and compilers
did not agree on all of them. What does each word do, and is it the same for reads and writes?

## Rule

The word says two things: whether the code waits, and what it gets.

| Form | Waits | Gives | If it cannot happen now |
| --- | --- | --- | --- |
| `readch ch` | Yes | `T` | Waits for a message |
| `writech ch, v` | Yes | `void` | Waits for room |
| `do readch ch;` | Yes | Nothing. The message is taken and dropped | Waits for a message |
| `do writech ch, v;` | Yes | Nothing | Waits for room |
| `nb readch ch` | No | `Future<T>` | The read stays registered |
| `nb writech ch, v` | No | `Future<void>` | The write stays registered |
| `try readch ch` | No | `Option<T>` | `None`, and nothing stays registered |
| `try writech ch, v` | No | `TryWriteResult<T>` | `Full(v)`, and nothing stays registered |

In short:

- **`do`** makes it a statement and drops the result. It changes nothing else.
- **`nb`** starts the operation now and gives a `Future` for its end.
- **`try`** makes one attempt now. It never happens later.

```atto
do readch ch;                          // wait, drop one message
val Future<int> next = nb readch ch;   // go on, and await it later
val Option<int> now = try readch ch;   // only if one is there
```

Details:

1. Only one of the words may stand before an operation. `do nb readch ch`, `do try readch ch`,
   `nb try readch ch` and `try nb readch ch` are refused, and the same for `writech`.
2. `nb` takes the message or hands over the value in the order in which the operations
   were started, also when nobody awaits the Future yet.
3. `v` is evaluated once, and before the attempt. A value that the channel does not copy is
   moved by every form. `try writech` gives it back in `Full(v)` or `Closed(v)`.
4. On a closed channel, `do`, plain and `nb` forms fail as [chapter 27](../spec/27-channel-immediate-probes.md#close)
   says. `do` does not hide the error: it is thrown where the statement stands.
5. `try` before `readch`, `writech` or `select` is always the attempt. To begin a
   [`try … end`](../language/try-value-form-v1.md#channel-words-after-try) with a channel
   operation, write `try do readch ch; …`.
6. The arrow forms follow the same table: `do ch << v;`, `nb (ch << v)`.

## What this settles

- **`do writech ch, v;` waits.** It is the same as `writech ch, v;`, as
  [chapter 06](../spec/06-async-and-scheduling.md) says.
  [Directional I/O](../language/io-direction-shorthand-v1.md) said that it starts a task in
  the background. That now holds only for the proposed form with a callback. Without this,
  `do readch` would wait and `do writech` would not.
- **`nb` and `nb!` are the same.** Chapter 06 called `nb!` the new spelling and `nb` the old
  one, while chapter 27 and the owner write `nb`. Every compiler accepts both, and neither
  is an error or a warning. `nb!` is one word, without a space.

## What backends must do

Accept the eight forms and `nb!`. Until a compiler can build one of them it refuses the
program with a message that names the form. It never falls back to another one, such as
waiting where `nb` was written.

State on 2027-01-02, from programs run on each compiler:

| | `do readch`, `do writech` | `nb` | `nb!` | `try` |
| --- | --- | --- | --- | --- |
| Java | Yes | Yes | Yes | Yes |
| Java on Graal | Yes | Yes | Yes | Yes |
| .NET | Yes | Yes | Yes | Yes |
| Cranelift | Yes | Yes | Yes | Yes |
| LLVM | Not checked | Not checked | Not checked | Not checked |

The LLVM runtime has the operations that `nb` needs (atto-source.llvm #3052). Its compiler takes
over the Cranelift parser and checker in a separate change.

Cranelift does not yet store the `Future` of an `nb` operation in an array or a field. It refuses
such a program. Java accepts it.

## Conformance

- `do readch ch;` takes exactly one message, and the next read gets the following one.
- `do writech ch, v;` on a full channel waits until a reader makes room.
- `nb readch ch` on an empty channel returns at once. A later write completes its Future.
- Two `nb readch ch` get two messages in the order in which they were started.
- `try readch ch` on an empty channel gives `None`, and a later write is still there for the next read.
- `try writech ch, v` on a full channel gives `Full(v)`, and the value never arrives later.
- `nb! readch ch` and `nb! writech ch, v` give the same results as with `nb`.
- Two words before one operation are refused.
