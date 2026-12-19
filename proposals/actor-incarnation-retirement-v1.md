# Actor incarnation retirement and reclamation v1

**Status: PROPOSED DRAFT, 2026-12-18. Not adopted, not normative, nothing executed.**
This proposal decides *who* reclaims a dead actor incarnation's memory and resources,
*where* that work runs, and *how* clean and unclean terminations reach the same result
without a tracing collector. It refines, and does not replace:

- [chapter 27](../spec/27-actor-heaps-stacks-and-hot-upgrade.md) §1 rule 7 (retire only
  after physical quiescence) and §4 (restart);
- the deallocation contract in the
  [root object / root actor lifecycle](../spec/27-root-object-actor-lifecycle.md);
- the RECLAMATION phase and CONTROL routing of the
  [runtime control loop](../language/runtime-control-loop-v1.md);
- the control-plane allocation domain of
  [control and actor unmanaged memory](../language/control-and-actor-unmanaged-memory-v1.md);
- owner decision D1 in [control-loop owner decisions](control-loop-owner-decisions-v1.md).

**Out of scope:** reclaiming objects inside a *live* actor. That is the subject of
[actor-local reclamation research](actor-local-reclamation-research-v1.md) and
[actor reclamation pressure](actor-reclamation-pressure-v1.md), and this proposal takes
no position on it. Distributed actor GC and detecting unreachable but live actors are
also out of scope.

## 1. Why retiring an actor needs no tracing

A tracing collector exists to decide which memory is garbage. The existing contract
already answers that for a dead incarnation.

1. Each incarnation owns exactly one actor heap built from arenas (chapter 27 §1 rule 1, rule 4).
2. Heap addresses are u32 actor-relative offsets that are meaningless outside the heap
   and are never sent in mail (rule 2).
3. Only the owning incarnation's turns may touch the heap (rule 6). Other actors hold a
   generation-checked `ActorRef`, never an address inside the heap.

So when an incarnation ends, its entire heap is garbage by construction. Cycles inside
the heap are irrelevant: retirement releases slabs in bulk and never walks the object
graph. **The problem is deciding when it is safe to free, not what to free.** That is a
counting and fencing problem, and this proposal treats it as one.

What *can* outlive the incarnation, and therefore needs explicit handling, is everything
that leaves the heap: queued mail, timers, I/O watches, child tasks, suspended
continuations, read loans, FFI and DMA pins, OS handles, and retains on shared or frozen
values.

## 2. Proposed decisions

### R1. Retirement is runtime mechanism; supervision is policy

Trusted runtime code, the **reaper**, retires incarnations. It runs in the scheduler's
CONTROL and RECLAMATION phases. It is not guest code, and the compiler does not inline it
into user-written supervisor handlers.

The supervisor receives a notice and decides what happens next: restart, escalate or
stop. It never frees memory and is never on the path that frees memory.

Why the supervisor cannot own reclamation:

- **It may not run.** A supervisor that has crashed, is escalating, or is itself being
  retired cannot execute inserted cleanup. If reclamation depended on it, the whole
  subtree would leak.
- **After a panic, guest code is untrusted.** The lifecycle chapter already bypasses every
  guest hook on PANIC. Reclamation must therefore not depend on guest code, and that
  includes code the compiler emitted inside a guest supervisor.
- **The scheduler observes death first.** A trap, panic or budget overrun happens on a
  carrier, inside a turn. The supervisor learns of it only through a CONTROL notice.
- **D1 makes supervisors optionally actors.** A non-actor supervisor lives in the control
  plane and owns no heap. Reclamation must not depend on which form a supervisor takes.

### R2. One retirement path for every terminal cause

```text
clean:    stop() → QUIESCING → TEARING_DOWN (guest tear_down) ──┐
throw / raise with FailureAction stop or escalate ──────────────┤
cancel, drain deadline, budget overrun ─────────────────────────┤
panic, trap (guest hooks skipped) ──────────────────────────────┴→ RETIRING → TERMINATED
```

Clean and unclean terminations differ only *before* RETIRING: whether guest `tear_down`
and defers run. RETIRING is the same procedure (section 3) whatever the cause, so the
unclean path is not a separate, less-tested code path.

### R3. The compiler emits a retirement descriptor per actor type

The compiler's job is static: it emits facts the reaper reads. It emits no reaper logic.

| Descriptor field | Used for |
| --- | --- |
| state schema (already required by chapter 27 §3.3, rule 14) | sizing, migration, scrub extent |
| drop glue for resource-bearing persistent fields | clean-path release, before the ledger sweep |
| maximum frame and continuation reservation (chapter 27 §2.1) | budget admission and refund |
| message-type table and per-type drop glue | disposal of queued mail |
| `has_tear_down`, lifecycle table | whether TEARING_DOWN runs on clean stop |

The compiler also keeps two things it already owns:

- **Turn-scoped drops and scratch reset** at every exit from a receive invocation or Task
  turn (return, throw, raise, cancel). This is what stops a long-lived actor leaking
  per-message temporaries.
- **The no-escape guarantee for heap offsets**: no offset reaches mail, a shared value, a
  continuation owned by another actor, or the control plane.

### R4. Each incarnation keeps a resource ledger in control-plane memory

Every acquisition of something that is not plain heap memory is recorded, **before the
resource is published to guest code**, in a per-incarnation **resource ledger**. That
covers OS handles, sockets, timers, I/O watches, FFI or DMA pins, shared/frozen retains
and child-task registrations.

The ledger lives in the control-plane allocation domain, never in the actor heap.

- **Guest view.** The guest holds an opaque, generation-checked resource handle: a typed,
  affine value naming one ledger entry. It cannot hold a `ControlRef32` or forge a handle.
- **Clean path.** Drop glue releases the handle. The ledger entry moves to RELEASED.
- **Unclean path.** The reaper releases every live entry in reverse order of acquisition.
  It **never reads the actor heap**, so a heap corrupted by a panic cannot misdirect
  cleanup.
- **Exactly once by construction.** A RELEASED entry cannot be released again, so it does
  not matter whether drop glue ran before the reaper. A double release is a rejected
  transition, not a double free.
- **Zero cost for pure-memory actors.** An actor that acquires no external resources has
  an empty ledger and pays only for its descriptor.
- **Exhaustion fails the acquisition.** If the ledger is full, acquiring the resource
  fails with a typed error before anything is published. The ledger never grows without
  bound or silently drops entries.

### R5. Quiescence uses counters with a zero-crossing wakeup, never polling

Each incarnation keeps these counters in control-plane memory:

```text
active_invocations, active_tasks, live_loans, pending_io_pins, pending_native_callbacks
```

Physical release requires all of them to be zero, as the lifecycle contract already
states. The decrement that brings the last counter to zero, while the incarnation is
RETIRING, enqueues one RECLAMATION work item for it. Nothing polls, and no carrier blocks
waiting. Each counter is updated atomically by the operation that creates or ends the
corresponding debt.

### R6. Two terminal observations: logical and physical

Retirement publishes two distinct facts.

| Observation | Meaning | Who sees it |
| --- | --- | --- |
| **LOGICALLY_RETIRED** | The generation is fenced, admissions are revoked, and old refs, tickets and continuations fail. The incarnation cannot be observed. | The supervisor's CONTROL notice; restart may proceed. |
| **PHYSICALLY_RETIRED** | Quiescence has been reached, payload has been scrubbed, slabs have been released and the budget refunded exactly once. | `get_done()` resolves; retirement metrics are published. |

A restart may publish its new incarnation's READY after LOGICALLY_RETIRED, which is the
condition the lifecycle chapter already requires ("unobservable before … READY"). It does
not have to wait for physical release.

The old incarnation's bytes **stay charged while RETIRING**, in a per-domain retiring
account, so admission of the restarted incarnation sees the true footprint. A restart
that does not fit the budget fails admission instead of overcommitting.

### R7. Memory that cannot be released is quarantined, not freed

If the drain or cleanup deadline passes while a pin, DMA operation or native callback is
still outstanding:

- the incarnation moves to QUARANTINED;
- its pinned slabs stay mapped and charged;
- `get_done()` publishes an explicit constrained terminal outcome, not success.

Pinned memory is never released on a timeout. A later zero-crossing (R5) may still
complete physical retirement.

### R8. A dead supervisor's subtree is retired without the supervisor

When a supervisor terminates, or escalation removes it, the runtime retires its children
bottom-up, using the same reaper procedure for each one, before or concurrently with the
supervisor's own retirement. No guest code of the dying supervisor is needed.

A supervisor that is an actor is retired like any other actor. A non-actor supervisor has
only control-plane state, which is released once its last child reaches
LOGICALLY_RETIRED and its own registry entries are fenced.

## 3. The RETIRING procedure

Steps 1–4 run as one CONTROL turn on any carrier in the actor's domain. Steps 5–7 run in
RECLAMATION.

1. **Fence.** Advance the incarnation generation in the actor directory. Every old
   `ActorRef` send, reply ticket, wake ticket and continuation for this incarnation is now
   rejected. This costs O(1) and does not depend on the heap.
2. **Revoke.** Seal DATA admission. Cancel timers and deregister I/O watches via the
   ledger. Request cancellation of child tasks and suspended continuations; on non-panic
   paths their defers run within the unwind reserve. Freeze new acquisitions on the
   ledger.
3. **Dispose of the mailbox.** Under the restart policy (chapter 18), unstarted envelopes
   are either transferred to the successor incarnation's mailbox or rejected to their
   senders as typed failures. The rest are dropped with the message type's drop glue.
   Envelope payloads must never live in the *sender's* heap, so a sender's death never
   affects mail it already sent, and a receiver's death releases only storage it owns.
4. **Publish LOGICALLY_RETIRED** and post the authenticated notice on the supervisor's
   reserved CONTROL lane.
5. **Release the ledger.** Release every entry that is still live, in reverse order of
   acquisition. Shared/frozen retains decrement their owning domain's counts; the dead
   actor never frees another owner's backing.
6. **Await quiescence** (R5). Quarantine if a deadline expires (R7).
7. **Scrub, release, refund.** Scrub the payload, return the slabs to the slab pool, move
   the charge out of the retiring account exactly once, and publish PHYSICALLY_RETIRED.

The **heap retirement** step at the end of a hot upgrade (chapter 27 §3.3 rule 17) reuses
steps 6–7 unchanged. It skips steps 1–5, because the incarnation's identity, mailbox and
ledger survive the upgrade.

## 4. Who does what

| Party | Responsibilities | Never does |
| --- | --- | --- |
| Compiler | Turn-scoped drops and scratch reset; retirement descriptor (R3); no-escape of heap offsets; safepoints and cancellation points | Emit reaper logic, or put frees in supervisor code |
| Scheduler / control plane | Fence, revoke, mailbox disposal, ledger sweep, quiescence counters, quarantine, scrub, refund; subtree retirement | Block a carrier waiting for quiescence; trust the actor heap after a panic |
| Supervisor (actor or not) | Restart, escalate or stop on the CONTROL notice; restart budget policy | Free memory; run on the reclamation path |
| Guest actor | Optional `tear_down` on clean stop; owned-value drops | Run anything after a panic; observe its own retirement |

## 5. Interaction with existing rules

- **Shared and frozen values.** A frozen value can reference only values that already
  existed when it was frozen, so frozen graphs are DAGs, and counting them in their own
  domain needs no cycle collection. This proposal relies on that property and asks the
  owner to confirm it explicitly (Q5).
- **Restart storms.** Reusing slabs from the pool keeps churn cheap, but the retiring
  account (R6) plus a per-subtree budget is needed so one repeatedly crashing child cannot
  exhaust the domain's pool (Q3).
- **Host collectors.** On Java and .NET the payload is freed deterministically, while
  facades and control-plane objects that are not in native domains remain host-collected.
  As the lifecycle chapter already says, guest retirement tests never certify process-level
  zero GC.

## 6. Open questions for the language owner

1. **Notice timing.** The control-loop routing table says failure notices are posted
   "after the child's terminal cleanup". This proposal posts them at LOGICALLY_RETIRED
   (R6). Should the routing wording be amended to name the logical point?
2. **Ledger granularity.** Should every timer and I/O watch be its own ledger entry, or
   should high-churn tables (D6's 64-bit handle tables) register one entry per table per
   incarnation?
3. **Subtree restart budget.** Is a per-supervisor budget for retiring plus live bytes part
   of supervisor policy, or a domain-level limit?
4. **Mail under panic.** Should carrying over unstarted mail be allowed after a PANIC, or
   must it always be rejected to senders, given that the panicking incarnation's admission
   decisions may be suspect?
5. **Frozen-value DAG invariant.** Confirm that no construct (lazy fields, self-referential
   freeze, interning) can create a cycle among frozen values.

## 7. Conformance cases to build (all NOT_EXECUTED)

1. A clean stop and a panic of the same actor type leave identical ledger, budget and slab
   pool states after PHYSICALLY_RETIRED.
2. After a panic, the reaper releases OS handles while the heap payload has been
   deliberately corrupted, without reading the heap.
3. Releasing a handle through drop glue and then sweeping the ledger releases the
   resource exactly once.
4. An old `ActorRef`, reply ticket and continuation are all rejected after the fence and
   before physical release.
5. A pin still outstanding at the deadline causes QUARANTINED. The pinned slabs are not
   reused, and a later pin release completes retirement.
6. A restart whose new heap does not fit while the old heap is still charged fails
   admission and charges nothing.
7. Killing a supervisor with N children reaches PHYSICALLY_RETIRED (or an explicit
   quarantine) for all N without running any of the supervisor's guest code.
8. Mail sent by an actor that then panics is still delivered and dropped correctly by its
   receiver.
9. Reaching quiescence enqueues exactly one RECLAMATION item, and never-quiescent
   incarnations are not polled.

## 8. Current backend observations (from chapter 27 §7; not parity claims)

- **Java:** restart creates a new incarnation and heap (`SupervisorStrategy`, #3174). The
  ledger and logical/physical split are not implemented.
- **.NET:** `ActorArena` is scrubbed and refunded at retirement. There are no per-invocation
  stacks or ledger yet.
- **LLVM:** the native supervisor lifecycle FSM (#864) and per-actor frame arenas (#1537)
  are open.
- **Wasm/rs:** re-instantiation per incarnation is planned.

## 9. Bounded model and cross-backend vector (2026-12-18)

[`research/actor-retirement-model-v1.mjs`](../research/actor-retirement-model-v1.mjs)
(Git blob `15c9a4d50e182a7b8251eb7be848e25116120ec0`) explores every reachable state of
the R1–R8 transition system. Bounds:

- one supervisor and two child slots;
- at most one restart in total;
- one ledger entry, one invocation and one queued message per incarnation;
- one pin, on slot 0 only;
- a heap budget of 2 or 3 incarnation units.

Run `node research/actor-retirement-model-v1.mjs`. Executed locally on Node v24.21.0 in
about 47 seconds:

| Budget | States | Transitions | Terminals | Clean retirements | Panic retirements | Quarantine, then retired | Restarts before predecessor freed | Restarts refused for retiring charge |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 655,560 | 2,687,660 | 816 | 47,520 | 47,520 | 18,512 | 192 | 3,252 |
| 3 | 1,835,496 | 9,198,932 | 816 | 373,728 | 373,728 | 169,904 | 3,624 | 0 |

What it checks:

- **In every state:** no double release, no double refund, no heap read after a panic, no
  guest code after a panic, no free while pinned or active, no notice before the fence, no
  mail admitted after logical retirement, no budget overcommit, and no successor admitted
  before its predecessor is unobservable.
- **In every terminal state:** every incarnation is physically retired with exactly one
  refund. All 816 terminal states at each budget have a dead supervisor and a fully retired
  subtree.

Budget 2 shows R6's admission rule at work: a restart is refused while a retiring
predecessor is still charged and the sibling is live. Its 192 restarts before the
predecessor was freed all happen after the sibling had already been freed. Budget 3 shows
a restart proceeding after logical retirement alone.

Each deliberately broken variant (mutant) yields a counterexample:

| Mutant | Rule | Violation found | Budgets |
| --- | --- | --- | --- |
| `reaper_reads_heap` | R4 | reaper read a corrupt heap | 2, 3 |
| `double_release` | R4 | resource released twice | 2, 3 |
| `guest_after_panic` | R2 | guest code ran after panic | 2, 3 |
| `refund_before_quiescence` | R5 | memory freed while pinned or active | 2, 3 |
| `timeout_frees_pinned` | R7 | memory freed while pinned or active | 2, 3 |
| `notice_before_fence` | R6 | supervisor notified before fence | 2, 3 |
| `restart_ignores_retiring_charge` | R6 | budget overcommitted | 2 |
| `subtree_needs_supervisor` | R1/R8 | incarnation never physically retired | 2, 3 |

**The model generates a vector for every backend.** The model writes
[`conformance/actor-incarnation-retirement-v1.json`](../conformance/actor-incarnation-retirement-v1.json)
(blob `ffc553030b8ba427bc534f7b89e50dffdee283e6`), and `--check-vector` fails if the
committed file is stale. It holds 14 abstract action traces, which are what the
`atto-source.*` backends share:

- **6 `accept` traces:** clean stop; panic with release from the ledger; quarantine, then
  retirement; restart after logical retirement; restart that waits for the refund under a
  tight budget; and a supervisor that dies first, whose subtree the runtime then retires.
- **7 `refuse_last` traces:** one per safety mutant. A conforming runtime executes every
  prefix action and refuses the final one.
- **1 `must_complete` trace:** after the supervisor dies, retirement must still finish with
  no supervisor action.

Each backend maps the labels (identified as `slot.gen`) onto its own guest fixture. This
replaces per-compiler test design for retirement. Each backend's job is to make the same
14 traces pass. CI runs the model and the staleness check in
`actor-reclamation-research-v1.yml`.

**Status: HOST_MODEL_ONLY.** The model assumes atomic, sequential transitions and abstract
pins, and models no real allocator, scrubbing, timing or weak memory. A notice to an
already-dead supervisor is modeled as posted and not consumed; how the runtime routes it
(drop or escalate further) is not modeled. No backend has executed the vector.

## 10. Next steps

1. Owner decisions on R1–R8 and Q1–Q5.
2. Amend chapter 27 §1 and §4 and the control-loop routing table if the decisions are
   accepted.
3. A vector replay harness in each backend's conformance suite, starting with the
   runtimes that already have retirement pieces (Java `SupervisorStrategy`, .NET
   `ActorArena`), then LLVM once #864 lands. Record results against exact heads; a runner
   that does not execute is NOT_EXECUTED, not PASS.
4. Extend the model if Q2 (ledger granularity) or Q4 (mail carry-over after a panic) is
   decided in a way that adds transitions.
