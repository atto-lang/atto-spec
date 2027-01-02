# Iterator, async iterator, Stream and lazy pipeline contract v1

**Status: candidate normative specification, NOT implemented backend parity.**

Related prior work: atto-common-source/docs/GENERATORS_V1.md defines lazy generator activation and generator cleanup; atto-common-source PR #82 specifies async close. Atto-spec PR #31 defines Iterable, collection slice and spread semantics. Atto-spec PR #45 defines directed continuous pipe/rpipe graphs. This proposal specializes their iterator and stream combinator behavior without superseding any of those rules.

## Four capabilities, never implicitly interchanged

| Type | API | Semantics |
| --- | --- | --- |
| Iterable<T> | iter(): Iterator<T> | A source from which a cursor is obtained; repeatable only when the type promises it |
| Iterator<T> | next(): IteratorResult<T>; close(): void | Linear single-consumer synchronous pull |
| AsyncIterator<T> | next(): Future<IteratorResult<T>>; close(): Future<void> | Linear single-consumer async pull, at most one pending next |
| Stream<T> | susp next(): Step<T> | Linear single-consumer async pull, written in Atto in `std/stream` |

IteratorResult<T> is a tagged yielded(T) or done. Never encode exhaustion as null, None or Err: all three may be *data*. Normal DONE and failures are sticky, and never re-enter a producer. A failure remains observable on subsequent pulls until explicit close. A closed iterator cannot resume. Generator calls construct a lazy activation, executing nothing before the first pull. async gen* and suspend gen* return AsyncIterator<T>, not Future<AsyncIterator<T>>. A synchronous generator cannot implicitly block on an async source.

Stream<T> is NOT an Iterable<T> collection, rewindable cursor, implicit multicast bus or writable sink. A Stream has one owner, and only its owner reads it. To broadcast, a separate explicit tee/multicast adapter MUST specify its subscriber queues, boundedness, ownership and lag policy. Closing a nonowning view cancels its pending receive, not the underlying borrowed Channel<T>. Owned resources close under their owning scope.

### Stream is library code

`Stream<T>` is not built into a compiler. It is the class in
[`stdlib/std/stream.atto`](https://github.com/atto-lang/atto-common-source/blob/main/stdlib/std/stream.atto),
written once and shared by every backend. A backend MUST NOT carry a second
implementation. A backend that cannot run the module MUST reject the program.

```atto
import module stream from std.stream;

val evens = stream.filter(stream.from_ch(numbers), |int x| -> x % 2 == 0);
for await const n of evens { handle(n); }
```

- **next().** It suspends and returns a `Step<T>`. `step.item` is `Some(value)` for an item and `None` at the end, where `step.ended` is true. An item that is itself `None` arrives as `Some(None)`. The end is sticky.
- **next_until(due_ns).** As `next()`, but it gives up at that time and returns a step with `late` set. No item is lost.
- **One owner.** An operator takes over the stream it reads. Using a stream again after `take!` is `E_MOVED`, and a task cannot capture one (`E_TASK_CAPTURE`). So two readers, or two pulls at once, cannot be written. `Stream` needs no lease and no `E_CONCURRENT_PULL`.

### for await over an object

`for await` accepts an `AsyncIterator<T>`. It also accepts an object whose class
declares a suspending `next()` with no arguments that returns an object with a
field `item: Option<T>`. Each round awaits `next()`, and the loop ends at the
first `None`. Leaving the loop early calls nothing, and the object stays usable.
Any other `next()` MUST be rejected when the program is checked. A class that
declares `[Symbol.asyncIterator]()` uses that method instead.

### Channel source: stream.from_ch

`stream.from_ch(ch: Channel<T>): Stream<T>` reads an existing channel. `T` must be `Sendable`.

- Constructing the Stream MUST NOT read, buffer or prefetch. Each `next()` performs at most one channel read, so the channel's own backpressure is unchanged.
- Once the channel is closed and drained, `next()` reports the end.
- Cancelling the reading task, or leaving `for await` early, MUST NOT close the channel and MUST NOT lose an item. An item whose read committed before cancellation won is delivered by the next `next()`. An uncommitted item stays in the channel.
- Direct channel readers, or another Stream over the same channel, share the work. This is never a broadcast.

Java and Graal run this section, the Stream column of the table below and `merge` and `zip` from the shared module ([atto-source.java#4277](https://github.com/atto-lang/atto-source.java/pull/4277), [atto-source.graal#84](https://github.com/atto-lang/atto-source.graal/pull/84)). .NET passes the module's guest program, but has no `for await` over an object. The Rust, LLVM and Cranelift compilers cannot run the module yet. Adapters on Iterator and AsyncIterator are not implemented.

## Typed operations: lazy adapters versus terminal consumers

| Operation | Iterator<T> | AsyncIterator<T> | Stream<T>, as `stream.op(source, ...)` | Evaluation |
| --- | --- | --- | --- | --- |
| map(f: borrow T -> U) | Iterator<U> | AsyncIterator<U> | Stream<U> | Lazy, one callback per received element |
| filter(predicate: borrow T -> bool) | Iterator<T> | AsyncIterator<T> | Stream<T> | Lazy, may pull many values for one accepted value |
| take(n), skip(n) | Iterator<T> | AsyncIterator<T> | Stream<T> | Lazy, nonnegative checked count |
| flat_map(f) | Iterator<U> | AsyncIterator<U> | Stream<U> | Explicit one-layer, ordered, sequential delegation |
| fold(init: U,f) | U | Future<U> | U, method, suspends | Terminal, sequential left reduction |
| collect(max_items=n) | Result<List<T>,CollectError> | Future<Result<List<T>,CollectError>> | Result<Array<T>, Error>, method, suspends | Terminal, bounded materialization |

All adapters construct their stage descriptors without executing callbacks or obtaining source data. Downstream demand controls upstream pulls. The source is evaluated once, callbacks run in order once per item they inspect, and no stage may reorder user effects. A filter scanning many nonmatching elements must honor scheduler cooperation checkpoints without spawning work for every rejection. No default prefetch, detached pump or unbounded cache is permitted; the only early reads are the bounded open pulls of `stream.merge` below. A synchronous map/filter callback producing a Future must be rejected: a separately named map_async/filter_async would be necessary for async callbacks. No implicit flattening by map or await; flat_map removes exactly one declared iterator layer. The generic APIs do not introduce a Monad, dynamic method operator overloading or runtime reflection.

Unknown-length iterators and streams require a nonnegative, checked max_items argument to collect. Known finite collections may provide a proved bound. After exactly max_items retained items, collect may pull ONE extra value to detect overflow, but must destroy that overflow value and every retained unpublished element exactly once, close upstream, and return CollectLimitExceeded rather than a silently truncated success. Use take(n).collect(max_items=n) to request truncation explicitly. fold need not allocate proportional to input size and might not terminate on infinite sources without a deadline or take.

~~~atto
val result = samples.iter()
    .filter(|number| -> number > 0)
    .map(|number| -> number * 2)
    .take(100)
    .collect(max_items=100);

val iterator: AsyncIterator<Event> = read_events();   // an async generator
for await const event of iterator {
    process(event);
}
await iterator.close();
~~~

These are target source examples, not proof that a particular compiler accepts them. A callable with an explicit named nonvoid return still requires return or ^; lambda expression bodies follow their independently established rules. All callable names remain snake_case.

### Stream operator rules

- **Ownership.** An operator takes over its source, as [Objects in lambdas](../decisions/2027-01-01-objects-in-lambdas.md) requires of a lambda that keeps one. Write `stream.map(take! source, f)` for a named source.
- **Counts.** `take`, `skip` and `collect` refuse a negative count with `E_STREAM_COUNT`.
- **take.** Once `take(source, n)` has passed n items, no further upstream pull may occur, and `take(source, 0)` pulls nothing.
- **flat_map.** The callback returns a `Stream<U>`. Each inner stream is read to its end before the next outer pull.
- **Transit.** At most one item is in transit through the stages of a pipeline. Cancelling a pull while a callback holds an item may drop that item. An item that has not entered a stage is kept for the next pull.
- **Failure.** A callback failure fails the current pull and every later pull. In `fold` and `collect` it fails the call. It is never reported as `E_COLLECT_LIMIT`.
- **Callbacks.** They are ordinary functions. A suspending lambda, or a callback that returns a Future, MUST be rejected. For asynchronous work use [`future.map_limit`](std-async-composition-v1.md#map_limit-and-parallel_limit).
- **Fairness.** A pipeline MUST yield to the scheduler after a fixed, documented number of source items per turn, counting rejected items.

### Combining Streams

| Constructor | Result | Ends |
| --- | --- | --- |
| `stream.merge([a, b, ...])`, one or more `Stream<T>` | `Stream<T>` | When every source has ended |
| `stream.zip(a, b)` | `Stream<(A, B)>` | At the shorter source |
| `stream.zip_all([a, b, ...])`, one or more `Stream<T>` | `Stream<Array<T>>` | At the shortest source |

- **Construction** is lazy and starts no work. An empty list fails with `E_STREAM_COUNT`.
- **merge order.** Items from one source keep their order. Between sources, a pull takes a ready source, and the search start rotates past the last source used. A source that stays ready is passed over at most `n - 1` times for `n` sources.
- **merge bound.** A pull checks the sources in rotation order and may open one pull on each source it checks. Such a pull may complete after another source has won, so the merge may hold at most one undelivered item per source. It MUST deliver a held item on a later pull, unless the merge fails first.
- **zip order.** A row pulls its sources left to right, one at a time. When a source ends, sources to its right MUST NOT be pulled for that row. Items already taken for a row that a source end or a failure leaves incomplete are released exactly once.
- **Failure.** A failure in any source fails the combined Stream, and it stays failed. In `merge`, a failed source counts as ready: its failure is reported when the rotation reaches it, after all of its own items.
- **Cancellation.** Cancelling the consumer revokes every open pull, so no abandoned reader can take a later item. Held `merge` items and the items already taken for a `zip` row MUST be kept: the next pull continues that row at the source it had reached. Dropping them would pair later items with the wrong partners.
- **Types.** `merge` and `zip_all` require one element type. They never form a union implicitly.

**Reporting a failure.** An `Error` has one owner, so only one pull can receive the original. The pull that fails first MUST throw the original `Error`, with its class and message. Every later pull MUST throw an `Error` with the same message, and MUST NOT pull a source or call a callback. Its class may be plain `Error`. This holds for every Stream, and a combined Stream passes on the original `Error` of the source that failed. A cancelled pull is not a failure. For items that may fail one by one, use a Stream of `Result`.

`formal/check-stream-combine-v1.mjs` explores `merge` for up to three sources over every order of arrival, end, pull completion and demand, with at most one failing source and at most one cancellation. It checks `zip` for every pair and triple of lengths up to 3, with one cancellation at any pull. Fifteen rule-breaking mutants must be caught, each by the rule it breaks. It does not model callbacks, or failure in `zip`.

## Ownership-safe elements and cleanup

Each stage owns its cursor capability. Normal nonprimitive callback parameters are readonly loans by default under implicit-argument-borrow-v1. Neither a map nor filter callback may leak that loan, move an owned item through a borrowed parameter, or synthesize Shareable/Sendable authority. Move-only transformations require a separately statically proven consuming-callback mode. Unsupported owned callbacks must be rejected; never implicitly clone, share or leak a graph. Existing take!, copy!, copy!!, share!, drop!, freeze! and critical-region checks continue to apply. A borrowed slice iterator cannot outlive its backing store, cross a suspension boundary without a proven lifetime or escape an actor critical-read/write region.

A value handoff is committed only after a successful receiving slot or buffer admission. An uncommitted producer retains the item until it is accepted or released once on cancellation. A committed ownership move cannot be rolled back by cancellation. Failure, overflow, early break, cancellation, delegated-iterator failure, and normal exhaustion run finally/defer/delegate close and release staged elements/borrow loans exactly once. Panic remains supervisor CONTROL, not a recoverable ordinary item error. Option.None and Result.Err elements do not signal stream end.

At most ONE async next() may be outstanding. Overlapping calls fail deterministically as E_CONCURRENT_PULL; they must never queue a second producer task or duplicate demand. Calling AsyncIterator.close() returns promptly with a memoized Future<void> and must not park a scheduler/actor worker. It cancels a pending pull, retires the physical producer frame, runs its delegated/finally/defer cleanup once, and settles only after that cleanup. Structured for await early exit performs the equivalent awaited close. Repeated close calls share that same cleanup and never amplify work. A terminal producer error remains sticky until close; close cleanup failures are observable and cannot be suppressed.

## Backpressure, allocation and scheduling

A Stream backed by a channel/sink declares an integer capacity >=0; zero means rendezvous. Each admitted item consumes exactly one credit/slot or matches a waiting reader; a full queue backpressures the writer. Pending write registrations have a finite separate quota. Shutdown, cancellation, failure and actor-generation invalidation wake waiters and refund *uncommitted* credits. Reentrant callbacks, retries and duplicated pulls must not mint extra credits, bypass queue bounds or deliver an item twice. Blocking source syntax means cooperative suspension, not a parked OS worker. A reactor or Future completion callback never runs arbitrary guest logic.

For a chain of pure synchronous map/filter stages, the target is O(stage_count) metadata and O(1) transient values per stage, with optional allocation-free fusion ONLY when preserving effect/loan/order semantics. Stream buffers take O(capacity) storage. collect takes O(n) for at most n accepted items; callback-allocated memory remains an explicit user effect. The compiler should record allocation effects and reject unsupported profiles, never silently exceed a hard resource quota.

Functional |> is single-value function application. Directed actor/transport pipe and rpipe create continuous graphs with checked PipeHandle ownership/completion, and are NOT synonyms for map/filter or |>; << and >> remain narrowly typed one-operation I/O / integer shifts as specified elsewhere. Observable.from_ch is a separate explicitly admitted subscription adapter, not an automatic Stream-to-multicast conversion.

## Diagnostics and adoption gates

Canonical categories: E_CONCURRENT_PULL, E_STREAM_COUNT, E_ITERATOR_CLOSED, E_ITERATOR_BORROW_ESCAPE, E_ITERATOR_OWNERSHIP, E_STREAM_ISOLATION, E_STREAM_CALLBACK_EFFECT, E_STREAM_UNBOUNDED_COLLECT, E_COLLECT_LIMIT, E_STREAM_CREDIT, E_STREAM_QUOTA and E_UNSUPPORTED. A backend without complete typed lowering must fail closed with a specific diagnostic; accepting syntax does not prove execution.

Positive and negative conformance needs: laziness and callback order, fold/collect boundedness and overflow resource release, Option/Result as data, sticky error identity, concurrent pull denial, repeated async close and physical quiescence, close versus pending read, 0/1/N capacity FIFO backpressure, write registration quota, cancellation before/after commit, borrowed-view escape rejection, move-only item transfer and actor restart/generation fencing. Record exact source HEAD/tree, compiler/runtime version, compiled guest artifact, real executed test steps, observed output/errors, high-water buffers, and owner/release counters per backend. Zero-step CI, model-only Node tests, skipped jobs and parser-only acceptance are **not_executed**, not parity evidence.

Initial implementation order:
1. Ratify this contract and align it with existing generator v1, collection PR #31 and pipe PR #45; preserve their canonical grammar.
2. Add typed map/filter/fold/collect stage admission and explicit unsupported errors to each parser/type checker, then real generator/iterator frames.
3. Implement bounded Stream<T> and channel adapters on structured task continuations with cancellation and ownership-safe buffers.
4. Run real guest cases on Java/GraalVM JDK25 + Native Image, LLVM with sanitizers, .NET Native AOT, Rust/Wasm, Forge, and declare JS/Cranelift/HDL profile status accurately.

Reference implementation and test registry in this branch are **host-side models only**; they cannot certify cross-backend source execution.
