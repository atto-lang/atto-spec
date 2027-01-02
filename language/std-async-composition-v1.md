# std.async Future composition v1

**Status: normative TARGET**, except the last section, which is a proposal.
Java and Graal execute it. The evidence is local and focused Linux guest runs.
`all_settled`, `any`, `map_limit` and `parallel_limit` are written in Atto, once for
every backend, in the `std.future` module of
[atto-common-source](https://github.com/atto-lang/atto-common-source). The rs, llvm, cranelift and .NET backends fail
closed: they reject every fixture with no artifact. A backend that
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

Four operations are primitives. They are `pub` members of the `Future` namespace,
and every backend supplies them. The others are library functions of the module
`std.future`
([decision](../decisions/2027-01-01-std-async-is-shared-library-code.md)):

```atto
import module future from std.future;
```

Callable names are snake_case. There are no camelCase aliases and no `_async`
variants. A backend MUST reject `Future.all_settled`, `Future.any`, `Future.map_limit`
and `Future.parallel_limit` before it emits an artifact.

| Operation | From | Kind | Inputs |
| --- | --- | --- | --- |
| `Future.all(fs)` | primitive | observe | started Futures |
| `Future.race(fs)` | primitive | observe | started Futures |
| `Future.settle(f)` | primitive | observe | one started Future |
| `Future.first(fs)` | primitive | observe, cancels owned losers | started Futures |
| `future.all_settled(fs)` | library | observe | started Futures |
| `future.any(fs)` | library | observe | started Futures |
| `future.map_limit(items, limit, worker)` | library | own | values and a callable |
| `future.map_limit(input, limit, worker, output)` | library | own | two channels and a callable |
| `future.parallel_limit(steps, limit)` | library | own | zero-argument callables |
| `timer.within(limit, step)` | library | own | one zero-argument callable |
| `timer.retry(attempts, first_wait, longest_wait, step)` | library | own | one zero-argument callable |
| `timer.retry(attempts, first_wait, longest_wait, again, step)` | library | own | the same, and a test for failures |

An empty list literal has no element type, so name it: `future.all_settled<int>([])`.

## Observe versus own

An **observing** operation MUST NOT cancel, restart or take ownership of an
input. Cancelling its result only detaches its waiters. `first` is the one
exception: it cancels losing inputs that are `task { }` handles owned by the
caller, as before.

An **owning** operation starts each item as a child task that it owns. It
MUST reject a started Future where lazy work is required. An eager value is
not a plan.

## settle

`Future.settle(f): Future<Result<T, Error>>` (owner decision 2026-12-31)

Reports how one Future ended, as a value:

| `f` ended by | Result |
| --- | --- |
| returning `v` | `Ok(v)` |
| a failure that `trap` converts | `Err(error)` |
| cancellation that the runtime authenticated | `Err(#cancelled)` |
| a panic or any other failure that `trap` does not convert | none: the result fails with it |

- `trap await f` cannot do this, because cancellation bypasses `trap`. `settle`
  reports only the cancellation of `f`. Cancelling the task that waits for the
  result still cancels that task.
- A program tests for cancellation with `outcome == Err(#cancelled)`.
- An argument that is not a `Future<T>` is rejected before any guest code runs.

`settle` is the primitive. `all_settled` and `any` are ordinary library code built
on it, under the rules below.

## Chained Futures

`f.map(g)` and `f.flat_map(g)` produce a new Future. If the runtime
authenticated the cancellation of `f`, or of the Future that a `flat_map` callback
returned, the new Future MUST end cancelled too, as `race` already does. It
MUST NOT end as an ordinary failure or as a fault. A cancellation-like error
that was merely thrown stays a failure.

## all_settled

`future.all_settled(fs): Future<List<Result<T, Error>>>`

- Each input becomes the `Result` that `settle(f)` produces. Results are in
  input order, whatever the completion order.
- An input reports `Err(#cancelled)` only if the runtime authenticated its
  cancellation. A thrown error that looks like cancellation stays an ordinary
  `Err`.
- A failure that `trap` would not convert (panic, authority denial, timeout,
  host fault) MUST NOT become a value. It fails the aggregate as soon as it is
  observed. The operation does not wait for the remaining inputs.
- Empty input completes with `[]`.

## any

`future.any(fs): Future<T>`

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
import module future from std.future;

susp fnc fetch(string url): int { ... }   // direct-style: a call yields int

pub susp fnc main(): void {
  let Future<int> a = task { return fetch("a"); };   // Futures come from task { }
  let Future<int> b = task { return fetch("b"); };
  val outcomes = await future.all_settled([a, b]);
  val pages = await future.map_limit(urls, 4, fetch);
  val ready = await future.parallel_limit([load_a, load_b], 2);
}
```

A `susp fnc` call is direct-style: it evaluates to the declared result, not to
a Future. Only `task { }` produces a Future to pass to an observing operation.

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

**Ordering.** The result list is in input order. A worker MUST return a value. A
`void` worker is rejected before any guest code runs.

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

**Owned callees.**

- When a worker is invoked, any source callee task that the invocation starts
  is owned by the child. Cancelling the child cancels that callee, and the
  child finishes only after the callee has physically retired.
- The same rule covers `await f(args)` in any task when the arguments are
  ready. The callee that this call starts is owned by the awaiting task: it is
  cancelled with that task and must retire before the `await` completes or the
  task finishes unwinding ([#935](https://github.com/atto-lang/atto-spec/issues/935)).
  If `f` starts a `task { }` and returns it, that task is owned too. A Future
  that `f` only passes on was not started by the call, so it is observed.
  Neither depends on how `f` gets there: loops, waits and further calls
  before the `return` change nothing.
- A task that is cancelled while one of its `task scope` blocks is open cancels
  the children of that scope, and retires only after they have.
- A child that fails stops the other children of its `task scope` and the
  scope's own body ([decision](../decisions/2027-01-01-scope-failure-stops-the-body.md)).
- A Future reached any other way is observed, never cancelled.
- Open question: whether a Future that a task created and then stored before
  awaiting is also owned. Futures are affine, so its holder is unique. Until
  this is decided, such a Future is observed only.

## Channel stage

`future.map_limit(input: Channel<T>, limit, worker, output: Channel<U>): Future<int>`

The four-argument form is a streaming pipeline stage. It follows every
`map_limit` rule above for limits, execution, owned callees and actors, except
where this section says otherwise.

```atto
val first = future.map_limit(raw, 4, parse, parsed);
val second = future.map_limit(parsed, 2, store, stored);   // closing parsed ends this
```

**Channels.** `input` and `output` MUST be distinct channels. Other values are
rejected statically where the types are known. Passing one channel as both fails
the stage before it reads, and leaves that channel open. The stage is the only owner of
closing `output`: other writers MUST NOT rely on it staying open.

**Bounds.** An item occupies one of the `limit` slots from the moment it is read
until its child has physically retired and `output` has accepted its result. The
stage MUST NOT read while no slot is free. A stalled consumer therefore stalls
the producer after at most `limit` items plus the capacity of `output`. Memory
held by the stage MUST NOT grow with the number of items processed.

**Ordering.** Results are written in the order the stage read the items. A
worker MUST return a value, as above.

**Completion.** When `input` is closed and drained and every slot is free, the
stage closes `output` and then completes with the number of items written.

**Failure and cancellation.**

- A worker failure stops reading. It MUST be observed even while a write to a
  full `output` is pending.
- The stage requests cancellation of its unfinished children, waits for all of
  them to retire, closes `output`, and only then settles.
- `output` carries no error. Its consumer sees an ordinary close, and the
  stage's Future carries the failure or cancellation.
- Results already accepted by `output` stay readable. An item that was read
  but not written is dropped, because a committed channel read cannot be
  undone. Delivery is at most once.
- If `output` is closed by someone else, the pending write fails the stage.

**End of stream.** Read `output` through
[`stream.from_ch`](iterator-stream-lazy-v1.md#channel-source-streamfrom_ch), which
ends once the stage has closed `output` and it is drained.
Because `output` carries no error, `await` the stage as well to observe failure.

## Time limits and retries

```atto
import module timer from std.timer;

val page = await timer.within<Page>(two_seconds, susp || : Page -> fetch(url));
val sure = await timer.retry<Page>(4, first_wait, longest_wait, susp || : Page ->
  await timer.within<Page>(two_seconds, susp || : Page -> fetch(url)));
```

Both are library functions of the module `std.timer`. They take a callable and not
a started Future, because they cancel the work or run it again.

**`within(limit, step): Future<T>`**

- It completes with the value of `step`, or fails with the error of `step`.
- If `limit` passes first, it cancels `step`, waits for it to retire, and then fails
  with an ordinary error whose message starts with `E_TIMEOUT`. It MUST NOT settle
  while `step` is still running.
- Cancellation is cooperative. A step that never suspends cannot be stopped early,
  so the result settles later than `limit`.
- A value that `step` returns after `limit` is dropped, and the result still fails
  with `E_TIMEOUT`. An error that `step` throws after `limit` MAY come out instead.
- Cancelling the result cancels `step`.

**`retry(attempts, first_wait, longest_wait, [again,] step): Future<T>`**

- It runs `step` at most `attempts` times, one run after the other, and completes
  with the first value.
- After an ordinary failure it waits and runs `step` again. A panic or a
  cancellation ends it at once.
- After the last attempt, or a failure for which `again(error)` is `false`, it fails
  with that error unchanged.
- The wait after failure *n* is `first_wait`, doubled *n* - 1 times, and at most
  `longest_wait`. An implementation MAY shorten a wait by up to half, so that callers
  that failed together do not all come back together. It MUST NOT make one longer.
- Fewer than one attempt, or a `longest_wait` below `first_wait`, fails the result
  with a message that starts with `E_RETRY_POLICY`, before `step` runs.
- Cancelling the result cancels the run or the wait in progress.
- `retry` cannot know whether a failed step had an effect. The caller MUST use it only
  for a step that may safely run twice. Retrying a command to an actor or a saga step
  follows [actor-retry-undo-v1](actor-retry-undo-v1.md) instead.

## Effects

Worker slots in `map_limit`, `parallel_limit`, `within` and `retry` have the type
[`Sendable<fnc(...) -> U>`](generic-callables-v1.md#sendable-functions-owner-decision-2026-12-31).
They accept suspending and non-suspending callables. The ordinary-callable rules of the
[std.async proposal](../proposals/std-async-composability-v1.md) (EFFECT-001..012)
apply unchanged to every other slot. A suspending lambda in a slot that
excludes suspension MUST be rejected with `E_EFFECT` before any guest code
runs. A binding or an alias MUST NOT erase the marker. A backend MUST NOT rely
on runtime inspection to grant an effect that its checker would deny.

## Composition without virtual function members

Every slot in this contract takes an ordinary callable. No operation may
require `::partial`, `::curry`, `::ref`, `::compose` or any other
[virtual selection](explicit-invocation-v1.md) to be usable. Those selectors
stay optional shorthand. A backend that lacks them can still implement this
contract in full.

| To pass | Write |
| --- | --- |
| A function | `fetch` |
| A module function | `ops.fetch` |
| A function with extra context | <code>susp \|string url\| : Page -> fetch(url, token)</code> |
| A method | <code>\|string url\| : Page -> { val c = new Client(); ^ c.fetch(url); }</code> |

- The first three forms work in a worker slot whether or not the callee suspends.
- A worker may capture copyable, task-safe values only. `client.fetch(url)` with a
  captured `client` is therefore refused with `E_TASK_CAPTURE`: the worker
  creates its own receiver, or calls a function that does.
- A suspending worker lambda runs as a `task { }` that its child owns. The
  rules under [owned callees](#map_limit-and-parallel_limit) apply to it.
- Workers may run concurrently, so a worker lambda MUST NOT share a mutable
  local with its siblings or with the caller. Ordinary task capture rules decide.
- This version does not create an implicit bound method reference, because that
  would capture the receiver silently.

## Static types

| Operation | Worker or step | Result |
| --- | --- | --- |
| `map_limit(List<T>, int, worker)` | `T -> U`, `U` not `void` | `Future<List<U>>` |
| `map_limit(Channel<T>, int, worker, Channel<U>)` | `T -> U`, `U` not `void` | `Future<int>` |
| `parallel_limit(steps, int)` | `() -> U`, `U` not `void` | `Future<List<U>>` |

`U` is the value after the child awaits a returned `Future<U>`. A backend MUST
reject a wrong arity, item type, result type or channel element type before any
guest code runs. It MUST NOT give the result an unchecked element type.

## Reference model

`formal/check-std-async-composition-v1.mjs` exhaustively explores:

- `map_limit` over every ok/fail outcome vector of up to 4 items, with limits
  1–3 and every completion order. This includes cancelled siblings that fail
  anyway.
- `all_settled` and `any` over every ok/fail/cancel/panic vector of up to 3
  inputs, in every arrival order.

Eleven mutants, each breaking one MUST above, must be caught.

`formal/check-channel-stage-v1.mjs` explores every interleaving of read, retire,
write, consume and cancel for the channel stage. It covers streams of up to 4
items, limits 1–3 and output capacities 1–2, with and without a consumer. Eight
mutants must be caught. It does not model rendezvous outputs. Run both with
`node --test tests/std-async-composition-reference.test.mjs`. They are
source-free models, not compiled AttoLang conformance.

## Conformance

The executable fixtures are in
[atto-platform-conformance](https://github.com/atto-lang/atto-platform-conformance)
`fixtures/std-async-composition-v1/`, covering plan IDs A02–A05, A08, A18,
the `any`/`parallel_limit` cases, the channel stage (A14, A15), `WITHIN` and `RETRY`. A backend claim requires the following,
recorded for the exact compiler head:

- Each positive fixture produces its expected stdout.
- Each negative fixture is rejected with the stated diagnostic.

Zero-step or host-only runs are not evidence.

## Proposal: same-task join and initialization (not binding)

**Status: PROPOSAL.** No compiler implements this section and no fixture covers
it, so it is not part of the contract above. A compiler can conform to this page
without it. MUST-style wording below describes what an implementation would owe
if the section is accepted later.

Names describe operations, without adding grammar.
Preserve existing susp effects, checked ownership, and one-layer await.
Fixed-arity join is separate from Future.all over already started inputs.

### Join and try_join

* Accept an ordered tuple of two or more distinct owned lazy branches.
  Check every capture and transitive effect before admission. Reject reused
  affine inputs, critical loans across a suspension, eager task handles
  masquerading as branches, and suspending callables in synchronous positions.
* Evaluate descriptors once in source order. Multiplex branch frames within
  the caller TaskId. No child admission, independent dispatch, blocking,
  native stack per branch, or mandatory per-await allocation. Inline storage
  must be possible for fixed arities. Rotate the starting branch per round,
  poll each runnable branch at most once per round, and preserve wakes racing
  registration. No polling of retired branches. Pending branches release the
  carrier. Apply the parent reduction budget even on the ready path.
* join returns the ordered heterogeneous tuple once. Ordinary Result errors
  are values. try_join accepts compatible Result errors and selects the first
  observed Err in poll order. Stop starting work, request cancellation of
  unfinished owned branches and dispose of unused captures and completed
  payloads exactly once. External producers retain their authority. Parent
  cancellation and escaping faults stop both forms. Never convert panic to
  an ordinary error. Follow chapter 07 for cleanup and failure precedence.
* Public completion requires retirement of every branch, including cleanup,
  waiter revocation and callback fencing. Charge retained storage until
  retirement. An unresponsive branch requires escalation with storage fenced.
  A second result take is invalid. TaskScope children remain separate tasks.
  Inline sync task executes one body sequentially.

### OnceCell, OnceLock and AsyncOnceCell

A lifetime is bound to an owning domain and generation. No public reset.
A read returns empty or a checked immutable loan of the complete published
value. Reads never transfer unrestricted actor-heap aliases. OnceCell requires
exclusive local access, including in ordinary concurrent actors. OnceLock
requires share-safe T and a synchronous initializer. A concurrent try_init
reports busy without parking or spinning. Neither synchronous form accepts
a suspending initializer. AsyncOnceCell allows a suspending initializer and
independent cancellable wait receipts. These operations require no user executor.

| Transition | Required behavior |
| --- | --- |
| Empty to Initializing | Atomically acquire unique attempt identity and logical owner. Reject detectable recursion. |
| Initializing to Initializing | Register only after reserving waiter capacity. Linearize with publication. On quota failure leave no registration. Withdrawal affects only that waiter. |
| Initializing to Ready | After successful initializer retirement publish T with release ordering, detach registrations and resume each live waiter once on its authorized lane. Readers use acquire ordering. |
| Initializing to Empty | On failure or cancellation revoke commit authority, finish cleanup, then allow a fresh attempt. Report the original failure or authenticated cancellation to outstanding waiters. Retry is explicit. |
| Any to Closed | Invalidate on stop or restart. Revoke waiters and reject stale attempts. Retain physical resources until callbacks and loans retire. |

Attempt identities cannot wrap into reuse. Publication and cancellation
compete at one linearization point. A losing withdrawal cannot undo committed
publication. Cancellation before retirement cannot let a stale success win.
No initialization under a live synchronous guard across await. Cross-task
dependency cycles need detection or a bounded deadline with cancellation.
External side effects of retried initializers require separate idempotency.

### Dynamic work, memory and execution gates

TaskGroup.start reserves capacity before dispatch and rolls back failed
admission. Seal forbids new work. Close requests cancellation. A retirement
receipt waits for all admitted descendants and reports unsafe cleanup.
OneShot has one affine sender and receiver. Send or close wins once, the
receiver consumes one outcome, and losing sends retain or dispose of their
payload under checked ownership. No implicit clones.

Bound waiter count, retained bytes, frames and in-flight cleanup separately
per actor and TenantVM. Enforce across await, with, actor and task adapters,
and stream or Rx subscriptions. Preserve credits, deadline and cancellation
authority without creating unbounded queues. No dedicated collector thread
is required. Test single and multiple workers, no-collection execution,
allocation counters, stale generation, overload, and cleanup races before
promotion. Host evidence alone cannot establish backend support.

Run the bounded state exploration with the existing reference tests.
The companion formal/async-retirement-v1.smt2 checks single-step invariants
and deliberately broken controls. Expected answers alternate unsat and sat.

The reference tests also explore retirement for two through four branches
and reject early publication, missing disposal and double disposal. Each
disposition represents a transfer or release of the branch's owned slot.
The model abstracts scheduling and payloads. It does not establish fairness,
result ordering or compiler correctness. From formal/, run
`java -cp "$TLA2TOOLS" tlc2.TLC -config JoinRetirement.cfg JoinRetirement`
to check the coarser partition and publication invariants for four branches.
The SMT file includes a serialized OneShot receive check and a mutant
that leaves a consumed receipt available.
