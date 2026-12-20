# Reactive signals v1

Design target for Atto standard libraries. No new grammar. A host implementation
can qualify individual cases only for its host. Guest support requires compiled
Atto fixtures on each target, including separate AOT evidence where claimed.

## A current value

Signal<T> owns one initialized value. A read establishes a dependency only
inside an active synchronous tracking frame. get tracks, peek and version do
not. For owned noncopyable data use a scoped read borrow or explicit owned
snapshot. No implicit deep clone or reference escaping a borrow. A read_only
view cannot write or upgrade. A write_only view exposes only set. update and
replace require both authorities because they reveal the previous value.

Start at version zero. Same-value writes do nothing. For floating point all NaNs
compare alike and signed zeroes differ. Use exact typed equality for scalars
and stable identity for reference values. Mutating the inside of a referenced
object does not publish a new value. Other payloads require an explicit pure
equivalence policy. On exhaustion fail before mutation, never wrap. Each
distinct set advances the version even inside a batch. replace returns the old
value. update evaluates a synchronous pure transform before publishing.

## Propagation

Computed<T> is lazy, pure and memoized. Track the reads actually performed.
Replace dependencies only on successful evaluation. Refresh inputs before
consuming a cached value. Equal computed results suppress downstream work.
Reject cycles and writes during evaluation. Failed refreshes propagate the
error and must permit retry. Never report the old cache as a successful refresh.

Effects run initially and subsequently in registration order after the outermost
synchronous batch. A batch delays notification, has read-your-writes semantics
and does not roll back on error. Refresh a diamond consistently before each
effect. Queue writes by effects for subsequent notification rounds. Bound
feedback (100 rounds in the JS profile) and surface an explicit loop error.
A subscriber gets the current value immediately and tracks only its source.
Run cleanup untracked before rerun and on disposal. Disposal is idempotent,
removes queued callbacks and never reattaches an in-flight effect. Dispose
scope children in reverse registration order, continuing after cleanup errors.

## Asynchronous observation

wait_until takes a synchronous Boolean predicate and returns a Future of the
matching snapshot for transferable values. Registration and initial observation
must have no wakeup gap. At registration check the current value, then sample
at propagation boundaries. A transient true value inside a later batch may be
missed. Use a channel for every transition. Resolve, predicate failure and
cancellation compete for exactly one terminal state. Detach all registrations
on every terminal path, including scope shutdown and cancellation of a losing
select arm. Never hold a borrow or lock across suspension. A predicate failure
must not interrupt unrelated observers.

## Actor ownership and replication

A graph belongs to one owner by default. Sealed state still requires
handle_state and critical-read or critical-write. Cache maintenance cannot
race concurrent readers. Publish effects only after releasing exclusive access.
Capture an owned snapshot or reenter through the authorized state API.
On actor teardown dispose owned scopes. A surviving child owns its own graph.
Never send graph handles, captured references or shared guest backing between
isolated actors. ReplicatedSignal uses existing Proxy routing and Ensemble
subscriptions. Copy or reconstruct snapshots independently. Fence by authorized
source identity and incarnation, reject stale or duplicate versions, resync
gaps from an authoritative snapshot. Replica freshness is local. No implied
distributed transaction or simultaneous observation across actors.

## Implementation stages

1. core.reactive exposes read/write contracts and bounded caller-provided
   storage. Preflight capacity before changing links. Atto Mini opt-in only.
2. alloc.reactive owns dynamic graphs, subscriptions, projected SignalView
   values and ReactiveScope. Reclaim unreachable graph edges deterministically.
3. std.reactive integrates waits, changes streams with explicit coalescing,
   and AsyncComputed with cancellation and stale-generation suppression.
   Add actor adapters, browser DOM and native widget bindings above this layer.
4. Qualify replicated snapshots, then optional static graph extraction, fusion
   and bounded allocation against the same traces with optimizations disabled.
   Preserve errors, ownership, equality cutoff, cleanup and observable order.

## Acceptance

Use [the trace manifest](../conformance/reactive-signals-v1.json). Record actual
observations, backend, mode, exact source revision and executed commands.
Keep host and guest results separate. Prove bounded graph capacity, single
waiter completion and absence of lost wakeups under the target synchronization
model before claiming concurrent or hard real-time support.
