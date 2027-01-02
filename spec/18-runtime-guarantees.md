# 18 — Runtime Guarantees and Actor Failure

**Status: DRAFT / TARGET.** This chapter gathers in one place what the runtime promises, what it does not promise, and how actors behave when they fail. No backend implements all of it today. See [What happens today](#what-happens-today).

Labels used here:

- **TARGET (decided):** the language owner decided this on 2026-11-03 or 2026-11-04, unless another date is given.
- **TARGET:** carried over from an earlier chapter or contract.
- **PROPOSED:** a recommended design that has not been confirmed.

## Failure domains

Every failure ends exactly one of these domains. A failure must never take down a wider domain than its class allows.

| Domain | What ends | What survives |
| --- | --- | --- |
| Turn | The current message's uncommitted work | The actor, after restart |
| Actor incarnation | One actor's memory and in-flight message | Its queued mail and stored state, then its siblings |
| Pipeline | One actor graph, once restarts are exhausted | The rest of the tenant |
| Tenant VM | All of one tenant's actors and memory | Other tenants and the process |
| Process | Everything | Nothing in memory |

## Failure classes

| Failure | Domain | Response |
| --- | --- | --- |
| `throw` not caught, including a failed `unwrap()`; `raise` not recovered | Actor | Restart |
| `panic`, including a failed `expect(msg)` | Actor | Restart |
| Checked integer overflow or division by zero, caught by `trap!` / `catch` | Expression / callable | Typed error; no actor restart |
| Unhandled checked arithmetic failure | Actor | Supervised failure after ordinary throw/raise escalation |
| Stack exhaustion | Actor | Restart |
| Guest trap or out-of-bounds access | Actor | Restart |
| Turn deadline exceeded | Actor | Restart |
| Tenant CPU budget exceeded | Tenant VM | The tenant stops |
| Access outside the tenant's memory | Tenant VM | The tenant stops, with no restart, because the boundary itself failed |
| Runtime bug, VM corruption, OS kill | Process | No recovery is promised |

That an actor's failure restarts the actor, including on stack exhaustion and unhandled integer overflow, is **TARGET (decided)**, because one untrusted actor must not end hundreds or thousands of siblings. The exact class of each other row is **PROPOSED**. A backend that cannot contain an actor-level failure must not run untrusted actors directly on that path.

## Stacks

An actor does not require a dedicated OS-thread stack, but **each live receive invocation and independently scheduled child Task owns a distinct logical execution stack**. A suspended receive retains its invocation identity, live frames and bounded continuation roots even when its carrier thread is released. Ordinary actors are concurrent by default and admit several live receive invocations, each on a separate stack; a `define serial actor` does not admit a second DATA receive while the first remains suspended. Separate stacks never form a shared mutable frame store. See [chapter 25](25-receive-invocation-stacks.md) for lifecycle, quotas, generation fencing and backend obligations.

**TARGET:** every backend that runs untrusted actors MUST:

1. Detect exhaustion before it can corrupt memory, whether with a guard region, a stack limit or an equivalent mechanism.
2. Handle exhaustion on separate stack space.
3. Contain exhaustion that happens inside a runtime call, not just in guest code. A guest can recurse to just short of the limit and then call into the runtime.
4. Prevent a single large frame from stepping over the guard.

**TARGET:** every actor has a **logical stack**: frames that belong to that actor and are accounted to it. This gives the Erlang containment property, where one actor's runaway recursion ends that actor and nothing else, without Erlang's interpreter. It does not have to be a separate native stack. A backend may use a guarded native stack per carrier, heap-allocated frames, segmented stacks or explicit continuations. The LLVM tenant VM uses the first. Pony is the model to avoid: its actors have private heaps but run on the scheduler thread's native stack, so one actor's overflow is not reliably contained.

**TARGET:**

5. **Per-actor quota.** Each actor kind has a configurable stack quota, so the depth at which an actor overflows does not depend on which carrier runs it, or how deep that carrier already is. The quota is about predictable behaviour. Containment does not depend on it, because a guard region already stops an overflow safely.
6. **Proper tail calls.** A call in tail position does not grow the stack, on every backend, so tail-recursive code never overflows. Today this happens only when an optimizer chooses it. On the LLVM path through Wasm, lowering disables the Wasm tail-call proposal, so the guarantee needs either that proposal admitted or the compiler turning tail calls into loops itself.
7. **Deterministic failure.** Overflow ends the turn with `StackOverflow`, and the actor restarts under its budget.
8. **A test on every backend.** It exhausts one actor's stack, including from inside a runtime call, and checks that unrelated actors, carrier threads and the OS process keep working.

Status of rules 5 to 8 (for item 7, the restart part):

| Backend | Overflow contained to the actor? | Per-actor quota | Proper tail calls |
| --- | --- | --- | --- |
| LLVM tenant VM | Yes, with restart. Exhaustion inside a runtime call is contained | Yes, per tenant and not yet per actor kind: `actor_stack_bytes` gives the same depth on every carrier and host (atto-source.llvm #2893) | No guarantee |
| LLVM native, no tenant VM | No: the process dies with SIGSEGV | No | No guarantee |
| Java/GraalVM | No: the program exits with status 1 | No | No guarantee |
| .NET | No: a CLR stack overflow ends the process, which is why tenants run through the native core | No | No guarantee |
| Wasm (Wasmtime) | A spike traps on stack overflow, at the Store level. Actor-level restart is not built | Per Store | No guarantee |

## Restarting a failed actor

**TARGET (decided):** a failed actor is restarted from its stored state by default.

1. The failed turn's uncommitted work is discarded, and the supervisor receives the reason on CONTROL.
2. The new incarnation gets fresh memory, runs initialization, and loads the last committed state before READY. For [typed startup](../language/actor-spawn-options-v1.md#ordinary-restart), the supervisor supplies the original inputs without evaluating the caller again. The state restored after initialization determines the next receive's starting values.
3. The message that was running is not redelivered, because it may be what caused the crash. A waiting caller receives a typed actor failure, and the supervisor receives a record of the loss. If the receive had taken a batch, this holds for every message in it ([decision](../decisions/2027-01-01-batch-receive-and-urgent-mail.md)).
4. **Mail that was queued but never started carries over** to the new incarnation in its original order. It never ran, so this cannot duplicate work.

This changes an existing rule. `ACTOR_RUNTIME_RESILIENCE_V1` section 9 says mail accepted by a failed incarnation is not replayed into a new one. An amendment is drafted but not yet merged.

Durable replay of mail that had started remains an explicit protocol, and is never automatic.

[The startup conformance cases](../conformance/actor-init/README.md) distinguish a new actor from a restarted one. A seed of 40, a committed +4, a failing step and a subsequent +2 yield 44 then 46.

### Stored state

**TARGET (decided):** the last committed state outlives the incarnation that failed. A restart always begins with it, never with a half-finished change.

How a backend keeps that promise depends on what can go wrong:

- **Inside a tenant VM** the state lives in a table outside the actor, in the manner of an Erlang ETS table. Its format is not yet chosen.
- **In native code without a tenant VM** the committed values may stay in the actor's own heap, apart from the values that a turn is changing. The runtime takes them out when it retires that heap. This is enough where only checked failures lead to a restart: the heap is whole then. It does not protect against memory corruption, for which no recovery is promised.

An actor that is being upgraded also keeps its state from before the upgrade for a while ([chapter 27](27-actor-heaps-stacks-and-hot-upgrade.md), section 3.5).

**TARGET (decided):**

| Tier | Survives | Mechanism |
| --- | --- | --- |
| Default | Actor crash, but not tenant or process failure | Tenant VM: a table that the VM owns and the actor cannot address directly, charged to the tenant's quota. Native code: the committed values in the actor's heap |
| Durable, opt-in | Tenant and process failure | The durable-objects store |

The actor's sealed state ([chapter 05](05-actors-and-state.md)) is what gets stored, so programmers need no separate API or manual save step.

Fixed-size state is straightforward. Heap-backed state is an open problem, because arena memory can be half-written at the moment of a crash, and this also affects the zero-GC goal (S-27).

### Commit

**TARGET (decided):** a successful turn commits its state and its outbound mail together, and a failed turn commits neither.

A send during a turn reserves mailbox capacity and returns its admission result straight away. The message is published at commit, and a failed turn releases the reservation. Without this, a producer that sends sequence 5 and crashes before saving would restart at 4 and send 5 a second time.

**TARGET for child admission:** A child spawned in a receive step may reserve resources and return a provisional reference in that step. Delay the child's startup and external publication until the spawning step commits. If the step fails, discard that child and release its reservations, including its startup inputs and supervisor edge. A later failure cannot undo a child admission committed at an earlier `await`. For `await spawn`, commit admission before waiting for the child's READY. [Supervisor ownership](13-supervisor-hierarchies.md) is checked before admission.

**DECIDED 2026-12-31 (language owner, S-67):** every `await` commits, in ordinary and `serial` actors alike. If a receive fails later, only the work since its last `await` is undone.

- An `await` splits a receive into **steps**. A step runs from the start of the receive, or from the last `await`, to the next `await` or the end of the receive. Each step is one turn in the rule above: its `handle_state` changes and its mail are committed together, or neither is.
- The commit is in memory, inside the actor's heap. Nothing is written to disk.
- This includes an `await` whose work has already finished, where the receive does not pause. Otherwise timing would decide what a failure undoes.
- The end of a `handle_state` block only releases access to the state. It does not commit, so a failure later in the same step undoes the block. A block cannot contain an `await`, so a half-finished block is never committed.
- A failure still restarts the actor. The failed message is not redelivered, although its finished steps stay. State must therefore make sense at the end of every step.
- Another receive of an ordinary actor may run during the `await`, so state read before it must be read again after it.
- Printing to standard output may wait for room, but it is not an `await` and does not commit.
- A compiler should warn when a receive changes state in more than one step. The usual fix is to work in locals and change state once, after the last `await`.

**How this fits stacks and continuations.** Each live receive has its own logical stack and execution context ([chapter 25](25-receive-invocation-stacks.md)). An `await` is where the receive's state machine can pause. The step commits first. Only then may the continuation resume, or another receive use the state. Locals stay in the receive's frame and are never part of a commit. Actor state stays in the actor's heap, behind `handle_state`.

**WORKING CHOICE (S-70; the language owner can change it):** a receive never sees another receive's uncommitted state. A step that may change state has the state to itself from its first use of it until the step ends. Other steps that need the state wait in line without blocking a thread. Steps that only read may share it, and work that does not touch state can still run in parallel. Inside a step, any wait for another receive, Task or actor must be an `await`, so a waiting step never keeps the state and this rule adds no deadlock ([details](../proposals/await-commit-boundary-v1.md#waiting-and-deadlock)).

The [reasons and details](../proposals/await-commit-boundary-v1.md) cover failure, cancellation, restart, cost and durable actors.

**PROPOSED:** mail from one sender to one mailbox arrives in the order the sender's turns commit, and within a turn in the order it was sent. When one turn starts after another has committed, its mail always arrives later. Turns that overlap may commit in either order. There is no order between senders or across mailboxes. If the receiving actor declares [urgent mail](../decisions/2027-01-01-batch-receive-and-urgent-mail.md), this order holds within each of its two queues, and an urgent message may start before older normal mail.

**PROPOSED:** `mail.sequence` identifies an accepted send to a mailbox. Numbers are never reused. They may have gaps and may arrive out of number order, so a gap does not mean lost mail.

Effects outside the language runtime, such as a network call already made, cannot be undone by this rule.

### Restart limits and identity

**TARGET (decided):**

- The default supervision is `one_for_one` with `#transient` children, so an actor that fails restarts and one that stops normally does not.
- Each supervisor has a restart budget, with backoff between attempts. The starting numbers are 3 restarts in 10 seconds and a 10 ms backoff that doubles. They have not been measured.
- Restart work is charged to the tenant's CPU budget, so a crash loop cannot starve other tenants.

**TARGET (decided 2026-12-25):** each supervisor also has a memory limit in bytes, under the tenant's overall limit.

- It covers the supervisor's whole subtree, so memory under a nested supervisor counts toward every supervisor above it.
- It counts live incarnations and dead ones whose memory has not been released yet, including quarantined memory.
- A spawn or restart that would pass either limit is refused and charges nothing.

This stops one crash-looping subtree from using up its siblings' memory. It is separate from the restart budget, which counts attempts. No default size has been chosen.

The restart budget is essential, because stored state can itself cause the crash, and reloading it would otherwise loop forever. An actor whose upgrade is on trial goes back to its earlier code when the budget is used up, and gets a new budget once ([chapter 27](27-actor-heaps-stacks-and-hot-upgrade.md), rule 24).

**TARGET (decided):** a reference from `spawn` addresses the actor instance and resolves to its current incarnation, so a restart never strands its callers. Once the instance has ended, a send through the reference fails as `TERMINATED`, and it never reaches a later instance in the same slot. A handle bound to one incarnation may be added if a feature needs one.

Pipeline edges and other supervisor-published routes work the same way, so a restart needs no rewiring. **PROPOSED:** a reply addressed to a failed incarnation is rejected rather than handed to its replacement.

## Pipelines

**TARGET (decided):** pipeline behavior follows the principle of least surprise.

**TARGET (decided):** a pipeline stops once a stage has spent its restart budget, and the rest of the tenant keeps running. The other rows below are **PROPOSED**. A stage's crash should not be visible to its neighbours while a restart can still succeed.

| Event | Behavior |
| --- | --- |
| A stage crashes and restarts | Neighbours keep working. A full mailbox gives ordinary `FULL` backpressure |
| Restart budget spent on a consumer | Producers' sends fail as `TERMINATED`, and queued mail is reported as abandoned |
| Restart budget spent on a producer | The consumer finishes accepted mail, then receives an **upstream-failed** signal |
| Fan-in | That signal is per edge, so the consumer knows which upstream failed |
| Round-robin worker terminal | No silent rerouting. The edge reports failure, and the selection still uses up its position |
| After a stage is terminal | The pipeline stops by default, and the rest of the tenant keeps running. A supervisor may declare otherwise |

An upstream failure must never look like normal completion. Otherwise a consumer would treat partial data as a finished result.

## Guarantees

**Scope** says who can rely on each one. *Language* means every conforming backend. *Profile* means only a validated target profile. All are targets until backed by evidence.

| Guarantee | Scope | Defined in |
| --- | --- | --- |
| At most one conflicting turn per actor at a time | Language | [05](05-actors-and-state.md), [06](06-async-and-scheduling.md) |
| Actor state is reachable only through its turn or sealed state access | Language | [05](05-actors-and-state.md) |
| Mailboxes are bounded, and no API bypasses the limit | Language | [05](05-actors-and-state.md) |
| A rejected send fails explicitly with a typed reason | Language | [05](05-actors-and-state.md) |
| Accepted mail is processed or reported as abandoned, never lost silently | Language | This chapter |
| Mailbox admission does not mean the message was processed | Language | [05](05-actors-and-state.md) |
| Supervisor failure notices do not depend on mailbox room | Language | [05](05-actors-and-state.md), [13](13-supervisor-hierarchies.md) |
| No supervisor code runs on the failing actor's carrier | Language | [13](13-supervisor-hierarchies.md) |
| Actor identity is not thread identity | Language | [06](06-async-and-scheduling.md) |
| Cancellation releases slots, wakes waiters and settles Futures exactly once | Language | [06](06-async-and-scheduling.md) |
| `defer` runs in reverse order on normal and unwinding exits | Language | [07](07-errors-and-failure.md) |
| Moved values cannot be used again | Language | [04](04-ownership-and-memory.md) |
| Mutable aliases do not cross isolation domains | Language | [04](04-ownership-and-memory.md) |
| Unsupported syntax is rejected, not reinterpreted | Language | [00](00-scope-and-status.md) |
| Up to 1000 tenants in one OS process, one VM per tenant | Profile | This chapter |
| A tenant's faults do not reach another tenant | Profile | This chapter |
| No tracing GC on admitted paths | Profile (LLVM) | [04](04-ownership-and-memory.md) |
| Bounded latency | Profile (hard real-time) | [10](10-dop-and-realtime.md) |

### Tenant VMs

**TARGET (decided):** one OS process hosts up to 1000 tenants, with one in-process VM per tenant. A tenant is not given its own OS process as the design; moving a suspicious tenant out is a permitted exception that is not yet specified. On GraalVM a VM is a Graal isolate. LLVM, Wasm and .NET provide the equivalent: guest code is compiled from `.atto` through validated Wasm into a memory cage, so tenants never supply native code. Validated AttoAssembly is the intended server-side alternative once the [AttoAssembly tenant profile](../proposals/attoassembly-tenant-profile-v1.md) is qualified. Bounds checks are the default for lowered guests, and they are what separates actors within a tenant.

Sharing a process has real costs:

- A bug in the runtime, validator or compiler path can reach every tenant.
- A crash outside guest code ends every tenant.
- Speculative side channels between tenants are not addressed by any backend today. The [AttoAssembly tenant profile](../proposals/attoassembly-tenant-profile-v1.md) proposes a first set of requirements.

## What is not guaranteed

- Exactly-once delivery, or delivery across a restart for the message that was running.
- Survival of in-memory stored state when the tenant or process dies.
- Recovery from memory corruption, unsafe FFI, out-of-memory conditions at the host level, or OS termination.
- Undoing external effects made by a failed turn.
- Cleanup when the host dies. `defer` cannot run in a killed process.
- An actor being a security boundary on its own. See [chapter 08](08-isolation-and-permissions.md).
- A specific thread count. JVM, CLR and OS runtimes create their own threads.

## What happens today

These results are local observations, not conformance evidence. See [chapter 19](19-observed-status-2026-11-03.md).

| Scenario | Result | Meets the target? |
| --- | --- | --- |
| Java: an actor overflows its stack, and `main` awaits it | `get_done()` fails, `main` ends, and the process exits 1. A healthy actor in the same program never receives its message | No |
| Java: an actor overflows its stack, and `main` does not await it | The process exits 1 instead of 42 | No |
| LLVM: plain recursion with no tenant VM | The process dies with SIGSEGV | No |
| LLVM tenant VM branch: a source actor traps, overflows its stack or passes its deadline | Only that actor restarts, from its last finished turn, and queued mail stays in order | Yes for this case, with fields only as stored state |
| LLVM tenant VM PR #1424: an actor spends its restart budget | Only that actor ends, and the tenant keeps running | Yes, once merged. There are no supervisors or pipelines at this level yet |
| LLVM tenant VM branch: recursion with a runtime call at each level, from C or a validated Wasm module | The process dies with a bus error. Fixed in PR #1419, not yet merged | No, until the fix merges |
| LLVM: `int` overflow, native | The process traps | Partly: the arithmetic is checked, but the failure is not actor-level |
| LLVM tenant VM branch: `int` overflow in a source actor | Only that actor restarts | Yes |
| Java: `int` overflow | Wraps silently | No |
