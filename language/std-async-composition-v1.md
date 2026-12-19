# std.async Future composition v1

**Status: normative TARGET.** One backend executes it: Java reference,
[atto-source.java#3912](https://github.com/atto-lang/atto-source.java/pull/3912),
local guest evidence only. Every other backend is NOT_EXECUTED. A backend that
cannot lower an operation MUST reject it before emitting an artifact. It MUST
NOT emulate the operation with blocking, unbounded buffering or host threads.

This contract makes the executable subset of
[std-async-composability-v1](../proposals/std-async-composability-v1.md)
normative. It refines [chapter 06](../spec/06-async-and-scheduling.md) and
leaves the [TaskFuture](task-future-control-v1.md),
[suspension effect](susp-effect-shorthand-v1.md) and
[chapter 07](../spec/07-errors-and-failure.md) failure rules in force.
Tracking: [#905](https://github.com/atto-lang/atto-spec/issues/905).

## Names

All operations are `pub` members of the `Future` namespace. Callable names
are snake_case. There are no camelCase aliases and no `_async` variants.

| Operation | Kind | Inputs |
| --- | --- | --- |
| `all(fs)` | observe | started Futures |
| `race(fs)` | observe | started Futures |
| `all_settled(fs)` | observe | started Futures |
| `any(fs)` | observe | started Futures |
| `first(fs)` | observe, cancels owned losers | started Futures |
| `map_limit(items, limit, worker)` | own | values and a callable |
| `parallel_limit(steps, limit)` | own | zero-argument callables |

## Observe versus own

An **observing** operation MUST NOT cancel, restart or take ownership of an
input. Cancelling its result only detaches its waiters. `first` is the one
exception: it cancels losing inputs that are `task { }` handles owned by the
caller, as before.

An **owning** operation starts each item as a child task that it owns. It
MUST reject a started Future where lazy work is required. An eager value is
not a plan.

## all_settled

`Future.all_settled(fs): Future<List<Result<T, Error>>>`

- Each input becomes the `Result` that `trap await f` would produce. Results
  are in input order, whatever the completion order.
- An input reports `Err(#cancelled)` only if the runtime authenticated its
  cancellation. A thrown error that looks like cancellation stays an ordinary
  `Err`.
- A failure that `trap` would not convert (panic, authority denial, timeout,
  host fault) MUST NOT become a value. It fails the aggregate as soon as it is
  observed. The operation does not wait for the remaining inputs.
- Empty input completes with `[]`.

## any

`Future.any(fs): Future<T>`

- The first observed success wins.
- Ordinary failures and authenticated cancellations are skipped.
- A panic or other unconvertible failure fails the aggregate when it is
  observed, unless a success was observed first.
- If every input is cancelled, the aggregate is cancelled. Otherwise, if every
  input has failed or been cancelled, the aggregate fails with an ordinary
  error that `all_settled` can settle. That error reports how many inputs
  failed and how many were cancelled. It MUST NOT carry cause chains that
  would make it unsettleable.
- Empty input is rejected.

## map_limit and parallel_limit

```atto
val pages = await Future.map_limit(urls, 4, fetch);
val ready = await Future.parallel_limit([load_a, load_b], 2);
```

`parallel_limit(steps, limit)` is `map_limit(steps, limit, step -> step())`.

**Admission.**

- `limit` MUST be an `int` of at least 1. Any other value is rejected before
  any item starts.
- A limit larger than the number of items is allowed.
- At no time may more than `limit` children be active. A child is active from
  admission until it physically retires.

**Execution.**

- The worker is invoked on its own child's scheduler turn. It MUST NOT run on
  the coordinator, on a completion callback or on a producer thread.
- If the worker returns a Future, the child awaits it.
- If that Future is a `task { }` handle, the child owns it and cancels it when
  the child is cancelled.

**Ordering.** The result list is in input order. A `void` result occupies a
`null` slot.

**Failure.**

- The first failure observed stops admission.
- Every admitted, unfinished sibling is requested to cancel.
- The aggregate fails with that first observed failure. Failures observed in
  the same scheduling turn are tie-broken by lowest input index.
- A sibling that fails anyway after the request does not replace the primary
  failure.

**Retirement.** The aggregate MUST NOT settle until every admitted child has
physically retired: defers run, guards and leases released. This holds for
success, failure and cancellation. A cleanup failure MUST NOT be reported as
success.

**Cancellation.** Cancelling the tracked task that started the operation, or
cancelling the aggregate itself, cancels the whole operation under the same
retirement rule.

**Actors.** An actor turn needs actor-scheduler admission and quotas for these
operations. Until a backend proves that admission, it MUST reject them inside
actor turns.

**Known gap.** An `async fnc` worker's callee is an untracked task. Cancelling
the child stops awaiting it, but does not stop it. The same is true of
`await f()` in a cancelled task today; see
[#935](https://github.com/atto-lang/atto-spec/issues/935). Bounds still hold,
because nothing is admitted after a failure. Workers that must be cancellable
SHOULD return `task { }` handles.

## Effects

Worker slots in `map_limit` and `parallel_limit` accept suspending and
non-suspending callables. The ordinary-callable rules of the
[std.async proposal](../proposals/std-async-composability-v1.md) (EFFECT-001..012)
apply unchanged to every other slot. Static checking of the worker's effect is
outside this version. A backend MUST NOT rely on runtime inspection to grant
an effect that its checker would deny.

## Reference model

`formal/check-std-async-composition-v1.mjs` exhaustively explores:

- `map_limit` over every ok/fail outcome vector of up to 4 items, with limits
  1–3 and every completion order. This includes cancelled siblings that fail
  anyway.
- `all_settled` and `any` over every ok/fail/cancel/panic vector of up to 3
  inputs, in every arrival order.

Eleven mutants, each breaking one MUST above, must be caught. Run it with
`node --test tests/std-async-composition-reference.test.mjs`. It is a
source-free model, not compiled AttoLang conformance.

## Conformance

The executable fixtures are in
[atto-platform-conformance](https://github.com/atto-lang/atto-platform-conformance)
`fixtures/std-async-composition-v1/`, covering plan IDs A02–A05, A08, A18 and
the `any`/`parallel_limit` cases. A backend claim requires the following,
recorded for the exact compiler head:

- Each positive fixture produces its expected stdout.
- Each negative fixture is rejected with the stated diagnostic.

Zero-step or host-only runs are not evidence.
