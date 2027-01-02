# Actor–reactor dataflow v1

**Proposed normative amendment for [#1197](https://github.com/atto-lang/atto-spec/issues/1197).** The requirements below apply to implementations claiming this profile. Guest execution and backend parity remain unverified. Names and signatures illustrate library roles. This amendment adds no grammar, changes no existing stream encoding and reserves no keywords.

An actor receives an event, decides which inputs to change together and submits one update. A computational reactor evaluates a closed graph of pure functions. The actor can use a committed output batch to send messages or perform I/O. No guest function runs on a kernel I/O reactor thread or under a runtime lock.

## Relationship to reactive signals

This is an **opt-in fixed-output reactor** extending [reactive signals v1](../architecture/reactive-signals-v1.md), including its bounded transactions. The existing synchronous `batch` still delays notification, exposes writes immediately to the owner and does not roll back. Its direct subscribers still receive the current value on registration. A reactor transaction instead publishes a separate stream of commits. It cannot roll back earlier writes to an external signal.

The regular bounded transaction still permits ordered successive writes to a source. The scalar reactor accepts at most one assignment per input per transaction. All declared reactor outputs are demanded at every step. This profile specifies eager errors and full reference evaluation over explicit arguments. Outside it, lazy computed values retain dynamic dependency tracking, failed-refresh retry and equality cutoffs. The optional append-only static signal builder still requires earlier dependencies. Explicit seeded feedback belongs to a separately sealed reactor plan.

## Values and events

| Role | Contract |
| --- | --- |
| `Signal<T>` | Owns one explicit initial value. Preserve scoped reads, tracked get, untracked peek and typed read-only and write-only views. The reactor stages copies through authorized inputs. |
| `Computed<T>` | A lazy, memoized read-only derivation. A reactor may expose a committed result through a read-only view. Its explicit dependency arguments do not change the ordinary zero-argument computed callback. |
| `Reactor` | Owns the graph, its generation, the current snapshot and the sole right to commit updates. |
| `Observable<T>` | Ordered occurrences. Equal occurrences remain distinct. The graph output adapter is hot, starts at subscription, and has no implicit replay or initial event. |
| `Flow<T>` | Demand-controlled delivery of occurrences under [chapter 23](../spec/23-pull-push-and-lazy-collections.md). |
| `Subscription<T>` | One owned, generation-bound lease for demand, cancellation and retirement of a delivery cursor. |

A signal has a current value even when nobody subscribes. Completion, error and cancellation belong to streams. Closing an adapter does not erase a committed value. Converting events into state requires an explicit seed and update rule. Observing a signal as events requires an explicit adapter and overflow policy. A read of several values MUST pin one snapshot for the full read. Independent reads may straddle a commit.

## Graph admission and feedback

The graph is finite and fixed for its generation. Give each node a unique, stable ASCII identifier. Check input and output membership, dependency existence, callback arity, argument order and types, seed types, ownership, effect summaries and profile limits. Validate every node, including disconnected components. Reject malformed graphs before evaluating any callback or installing a subscription.

For a statically known graph the compiler MUST diagnose invalid structure before guest execution. A dynamic builder MUST validate the complete candidate at sealing time before installation. It can select only previously admitted call targets. Report a cycle with a concrete path and edge sites when available. A rejected candidate leaves any installed generation intact.

An instantaneous edge reads a dependency from this evaluation. An explicit delayed edge, illustrated by `delay(source, seed)`, reads its typed seed during initialization and the source's **previous committed value** on every update. It introduces no independent timer or update. Remove only validated delayed edges for cycle detection. Reject every remaining cycle, including a self-loop or an instantaneous subcycle inside a larger feedback loop. A missing seed is an error.

Compute one stable topological order by repeatedly taking the lexicographically smallest ready identifier in ASCII byte order and releasing its outgoing instantaneous edges. If any nodes remain when the ready set empties, reject the graph. Dependency argument order is independent of this scheduling order.

## Transactions and publication

The first reference profile uses exact signed 64-bit integer values. Reject booleans, fractions and out-of-range values. Check arithmetic at each operation. Overflow fails the transaction without wrapping or saturation. The epoch is an unsigned 64-bit integer.

1. Evaluate the initial inputs and all derived nodes in topological order. Use delayed seeds. Install the complete immutable snapshot at epoch 0 without emitting a batch. Failure leaves no live graph.
2. Serialize submissions through one writer. Reject reentrant mutation. A transaction specifies a nonempty set of distinct input assignments. Reject unknown, repeated or derived targets, invalid values, stale generations and epoch exhaustion before evaluation. An assignment equal to the current value is valid. Epochs never wrap. Keep signal versions separate. Advance an input or derived version only on a distinct value under its existing equivalence policy. Version exhaustion aborts the whole stage. An equal input can advance the reactor epoch without advancing that signal's version or triggering a signal subscriber.
3. Reserve bounded workspace and any required reliable publication capacity. Pin the prior snapshot. Stage all assignments together, retaining the prior values of omitted inputs. No callback can read a live signal through an undeclared edge.
4. Visit every node once in the specified order for the reference evaluation. Each computed node consumes staged instantaneous arguments and prior committed delayed arguments. Stop at the first failure in this order. Any optimization MUST preserve results, failure selection, budget outcomes and publication order, including feedback triggered by equal assignments.
5. Prepare one immutable output batch for the new epoch with outputs in a fixed, declared order. Commit the snapshot, epoch and batch together with one atomic replacement of the published state. Readers see the entire old or new version. Only after this point may an adapter deliver the batch. Each successful update advances the epoch once and publishes exactly one batch, including when all values compare equal.
6. On refusal, typed failure, exhausted budget or cancellation before commitment, release provisional resources exactly once. Preserve inputs, computed values, delayed history and epoch, publish nothing and return the failure to the submitter. Retrying starts from the last commit. Cancellation after commitment cannot undo it. Delivery failure never reruns the graph implicitly.

For example, let `B = A + 1`, `C = A * 2`, `D = B + C` and `S = delay(S, 0) + D + X`. The declared output is `(D, S)`. These are equations, with no proposed parser spelling.

| Action | Epoch after action | Committed (B, C, D, S) | Published batch |
| --- | --- | --- | --- |
| Initialize A = 1, X = 0 | 0 | (2, 2, 4, 4) | None |
| Set A = 2 and X = 3 together | 1 | (3, 4, 7, 14) | (7, 14) |
| Set A to the maximum signed 64-bit integer | 1 | (3, 4, 7, 14) | None, B overflows |
| Set A = 2 again | 2 | (3, 4, 7, 24) | (7, 24) |

The diamond never exposes 5 or 6 for D on the first update. The last row consumes 14 from the last successful commit.

## Callback admission

Apply [chapter 3 purity](../spec/03-functions-and-effects.md#purity-and-critical-sections), [unified effect inference](unified-inferred-effects-v1.md) and [typed lifetime checks](../spec/23-effects-and-lifetimes.md). Reuse the same typed effect analysis for functional conditionals and graph callbacks. Check every reachable branch, including indirect callees, closure captures, constructors, cleanup, operators, generated code and latent effects. Compute a fixed point over recursive call groups. Unknown targets or summaries fail closed. Diagnostics should show the path from callback to rejected operation.

Reject external mutation, mutable ambient reads, actor state access, send, spawn, permission use, I/O, clocks, randomness, scheduling observations, suspension, blocking and unverified foreign calls. A callback may use private temporaries and only the local allocation admitted by its profile. An annotation alone cannot establish deterministic behavior, termination or a work bound.

The scalar reference profile requires deterministic, bounded callbacks with no escaping throw, raise or possible panic. A callback may return a designated typed failure. An ordinary nested `Result` payload is data unless explicitly selected as the callback outcome. General language purity can allow panic. Where admitted, a panic aborts staging and follows [chapter 7](../spec/07-errors-and-failure.md) through actor supervision or root failure. Neither an adapter nor a trap may turn panic into an ordinary error, cancellation or a successful epoch.

## Resource profiles

| Profile | Additional admission requirements |
| --- | --- |
| General | Enforce finite graph, storage, staging and queue quotas. Use finite work slices with safe yield or abort points. Reject uninterruptible work without an enforceable limit. No completion deadline follows. |
| Bounded | Establish finite upper bounds on callback work, recursion, iteration, allocation, stack, propagation and cleanup before admission. Include fanout and retained snapshots. Check totals without wrap. The first scalar reference uses this profile. |
| Hard real time | Also require fixed preallocated storage, bounded synchronization and a target-specific end-to-end worst-case execution and scheduling argument under [chapter 10](../spec/10-dop-and-realtime.md). Reject any unqualified path. |

Charge nodes, edges, input bytes, work, output copies, subscriptions, pending waiters and pinned old versions to the owning domain. Reserve before retaining work. Release physical charges only at retirement. Maintain finite fair scheduling across eligible graphs and preserve actor CONTROL capacity. A suspended evaluation holds only private staging state. No second writer may overtake it.

## Ownership, isolation and delivery

The owner exclusively holds mutable graph state. Access to sealed actor state still requires `handle_state` and the appropriate critical read or write grant. Snapshots, seeds, captures and published payloads must be transitively immutable. Callback read loans expire on return. Reject escaping stack or actor-state borrows, retained mutable aliases and references across suspension. A reader may retain an owned immutable snapshot within quota. Move or copy payloads explicitly within an admitted domain. Sharing requires proven frozen rights. Across an isolated boundary allow **copy only**, using a validated deep copy or bounded serialization and reconstruction in the recipient heap. Reject handles, capabilities, closures, graph references, borrowed views and shared pointers.

Adapters check actor identity, generation, permissions and [isolation](../spec/08-isolation-and-permissions.md) on admission and before dispatch. Revocation fences pending work. Untrusted work requires a live authorized tenant incarnation. A graph confers no authority. Restart retires the old generation and its subscriptions before reuse. The actor-free mini profile may opt into pure graphs within its limits without importing actors, supervision, Theater or TenantVM.

Each reliable subscriber needs reserved queue space before commit. If unavailable, return backpressure before mutation. Never wait while holding the writer lock. Explicit LATEST or LOSSY adapters must specify coalescing or drop order and account for discarded complete batches. A lossy delivery cannot change which batches the graph committed.

Apply chapter 23's four outcomes exactly. Preserve `Ok(Some(value))` for NEXT, `Ok(None)` for COMPLETE, `Err(None)` for CANCELLED and `Err(Some(error))` for ERROR. For Flow, each NEXT consumes one positive demand credit per batch. Invalid or overflowing requests leave credits unchanged. Terminal outcomes need no credit. Graceful completion drains committed FIFO entries. Error or cancellation retires undelivered entries exactly once. One terminal decision wins. Fence new callbacks on cancellation, settle in-flight loans before acknowledging retirement and reject further use of a retired lease. Actor adapters handle effects and route failures to their configured supervisor after commit.

## Evidence required

Extend the existing `core.reactive` caller-owned storage contracts and `alloc.reactive` owned graph and scope APIs. Integrate event streams with `std.reactive` and keep actor adapters above it. Preserve the existing [signal conformance traces](../conformance/reactive-signals-v1.json). Test the table above plus empty updates, missing seeds, direct and indirect cycles, indirect I/O, unbounded pure loops, stale leases, isolated aliases, zero credit, queue exhaustion and epoch exhaustion. Check rejection before any observable effect. Model arbitrary interleavings of readers, commit, cancellation and acknowledgement under one writer and finite quotas. Establish snapshot consistency, unique publication, no post-retirement delivery and bounded capacity independently of example traces.

Record exact compiler and fixture revisions, selected profile, diagnostics, observed epochs, batches, terminal outcomes and cleanup. Follow the [backend execution decision](../decisions/2026-12-31-backend-execution-modes.md). Report Truffle execution under atto-source.graal separately from direct compiled execution under atto-source.java. Host models, parser acceptance and a legacy interpreter run cannot certify direct compilation.
