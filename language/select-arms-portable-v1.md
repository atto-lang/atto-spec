# Portable select arms v1

**Status: experimental profile, implemented by eleven compilers.** A bounded
subset of [select arm policies v1](select-arm-policies-v1.md) that every scalar
backend can run without a channel runtime. Compilers admit it only behind
`--select-arms-v1`. It changes no default grammar and certifies no concurrent,
actor or scheduler behavior.

For an introduction with examples, see the [guide](https://github.com/atto-lang/atto-common-source/blob/main/shared/select_arms_v1/GUIDE.md).

## Programs

A program is one `pub susp fnc main(): int` whose statements run in order:

```atto
pub susp fnc main(): int {
  val Channel<int> orders = Channel.new<int>(4);
  val Channel<int> payments = Channel.new<int>(4);
  val Channel<bool> paid = Channel.new<bool>(1);
  const Future<int> next = select<int> {
    when<all>(orders >> val order, payments >> val payment) -> order + payment;
    upon paid >> val ok -> 0;
  };
  writech orders, 40;
  payments << 2;
  const int total = await next;
  return total;
}
```

- Channels are local and buffered, with a literal capacity, and carry `int` or `bool`.
- Writes are unconditional.
- `select` starts a wait and yields `Future<T>`. `await` settles it. Every Future is awaited once.
- An arm is `introducer receive -> body` or `introducer<all|any|quorum=N>(receive, receive, ...) -> body`.
- Arms end with `;` or `,`. The last one needs neither. `over ... end` replaces the braces.
- A body is an expression, or a block of `if ... fi` and `^ value;` or `return value;`.
- `default: -> value` wins when no arm is ready at the moment the select starts.

## Introducers

`case`, `when`, `upon` and `ready` mean the same thing here: the arm wins when its
receives are ready. `once` adds a limit of one commit, which a select outside a
loop cannot exceed. Loops are described below. All five are contextual and stay usable as names.

`upon` is plain readiness by owner decision (2026-12-31). It has no separate
event-trigger meaning.

## Policies

`limit`, `count`, `rl`, `per`, `burst` and `cooldown` are checked as the
[policy rules](select-arm-policies-v1.md) require. Outside a loop they never
change a result: the select commits once, and every limit allows one commit.
`guard` is refused.

## Which arm wins

1. A select that starts when arms are ready commits at once. The first ready arm in source order wins. In a loop, see [turns](#turns).
2. Otherwise it waits. It commits **at the write** that first makes an arm ready, before the next statement.
3. Several pending selects are offered each write in the order they started. The oldest that can commit does.
4. A combination takes all its values at one commit, or none. While it waits it holds nothing, so another select may take a value it could have used.
5. `any` takes one ready receive and `quorum=N` takes N, the first ones in source order.
6. Losing arms consume nothing.

The body runs at the `await`. Captured names keep the values they had at the select.

## Loops

```atto
pub susp fnc main(): int {
  val Channel<int> jobs = Channel.new<int>(4);
  val Channel<bool> stop = Channel.new<bool>(1);
  jobs << 20;
  jobs << 22;
  stop << true;
  let total = 0;
  loop {
    const int job = await select<int> first {
      case jobs >> val n -> n;
      upon stop >> _ -> -1;
    };
    if job == -1 then break; fi
    set total += job;
  }
  return total;
}
```

- `loop { }`, `while condition { }` and `for name in start..end { }`. `..` leaves out the end and `..=` includes it. `do ... end` and `do ... done` replace the braces.
- `break;` and `continue;` apply to the nearest loop, alone or as the only statement of an `if`.
- `set name <- value;` changes a `let`. So do `+=`, `-=`, `*=`, `++` and `--`. The new value may come from `await`.
- Names declared in a loop body belong to one pass. A channel declared there is new on every pass.
- A Future is awaited in the same pass that starts it. `break` and `continue` cannot leave one behind.
- The whole body is checked, including code that never runs.

### Limits

`once`, `once<count=N>` and `limit=N` count the commits of one arm during one run
of the nearest enclosing loop. Every pass shares the count. Entering the loop
again starts a new one, so in nested loops an inner `once` can win again on each
pass of the outer loop. A group counts as one commit. An arm at its limit is
skipped and takes nothing. An `await` is refused as `EXHAUSTED` when every arm
has reached its limit and there is no `default`.

`rl` and `cooldown` are refused in a loop: their result depends on real time.

### Turns

A plain select and `select fair` continue after the arm that won last, so a busy
arm cannot starve the others. `select first` always starts at the top. The turn
belongs to one select and one run of the nearest loop, like a limit. `default`
does not use a turn.

### What must be known

Winners stay known while compiling only if the path through the loop is known.
The pass therefore works out every loop condition and range from the program's
own values. One that overflows is refused. A loop runs at most 256 statements in
total, and each pass counts as one of them. An endless loop ends as
`NEVER_READY`, `EXHAUSTED`, `WOULD_BLOCK` or `LIMIT`, never as a hang.

## Presence

Under `any`, or a quorum smaller than the group, a binding may hold no value.
Reading one is an error until `selected(name)` proves it, through `if`, `&&`,
`||`, `!` and early returns. Under `all`, or a full quorum, every binding is present.

## Lowering

The winner of every select is known while compiling, because nothing outside
`main` can write. The pass emits scalar Atto: one helper per conditional value and
one constant per received value. Loops are written out pass by pass. The pass
evaluates arithmetic only to follow loops, and the emitted program still computes
every value, so overflow stays a runtime fault of the backend. No channel,
Future, wait or loop remains.

## Rejections

`E_SELECT_ARMS_<KIND>: message at line:column`, identical in every compiler, before any output.

| Kind | Meaning |
| --- | --- |
| `SYNTAX`, `TYPE`, `SCOPE` | Malformed, badly typed or unknown name |
| `GROUP` | Repeated channel, too few receives, or a quorum out of range |
| `POLICY` | Unknown, repeated or contradictory arm parameter |
| `UNPROVEN` | A value read without proof that it was selected |
| `UNUSED_FUTURE` | A Future that is never awaited |
| `WOULD_BLOCK` | A write to a full channel with nothing left to drain it |
| `NEVER_READY` | An await no write can satisfy |
| `EXHAUSTED` | An await whose arms have all reached their limit |
| `UNSUPPORTED` | Valid Atto outside this profile |
| `LIMIT` | A bound of the profile exceeded |

Outside the profile, and refused: `return` or conditional writes inside a loop,
three-part `for`, `loop { } while (...)`, actors, producers other than `main`,
write arms, `await` arms, guards, counted and dynamic selects,
`try`, `do` and void selects, and unbuffered channels.

## Evidence

The corpus and checks live in atto-common-source `shared/select_arms_v1`. It has
167 programs: 63 results, 6 overflow faults and 98 rejections. atto-source.js's
`--live-select-v1` runtime gives the same answers on random programs using real
waiting channels. That runtime is the only implementation here that can suspend. It has no loops.
Loops are compared with a separate simulator of channels, limits and turns.
