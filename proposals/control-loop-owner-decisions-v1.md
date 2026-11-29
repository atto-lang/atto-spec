# Control-loop owner decisions v1 (proposal)

**Status: PROPOSAL awaiting the language owner (2026-11-29). Nothing here is
decided until the owner accepts it.** Each item records a conflict found by a
survey of the spec, the conformance repo and all 6,853 PRs across 22
`atto-lang` repositories. It gives a recommended resolution and its
consequences. The companion contract is
[runtime control loop v1](../language/runtime-control-loop-v1.md).

For each item the owner may accept, reject or amend. Accepted items should
then be applied to the cited chapters in separate, focused PRs.

---

## D1. Is a supervisor an actor?

**Conflict.** Chapter 13 says a supervisor is a distinct nominal type with a
private CONTROL executor/turn lane, no ordinary DATA inbox, and is not
castable to or from `ActorRef`. Chapter 27 §1 says "Supervisors are actors and
own heaps too."

**Recommendation.** Keep chapter 13 and amend chapter 27 to say "Supervisors
own heaps too; they are not actors." A supervisor has its own heap (u32
offsets, arena, quiescent retirement) and its own CONTROL execution contexts.
It has no DATA mailbox and no `ActorRef`. Application traffic for a supervised
subsystem goes to an ordinary service actor beside the supervisor.

**Why.** Keeping CONTROL authority non-castable is what stops a DATA sender
from forging or consuming supervision notices. The memory model stays uniform:
every runtime principal that runs guest code owns a heap.

**Affects.** Chapter 27 §1 (one sentence) and Theater/Director docs (no
change). Java #613's typed supervisor AST is already consistent.

## D2. Which turn class carries timer and I/O wakes?

**Conflict.** Timers and sleep v1 says to use "the scheduler CONTROL wake
mechanism, not a normal mailbox message." The LLVM scheduler (#1149, #1192)
publishes timer and I/O expiry on the WAKE class (CONTROL > WAKE > DATA), and
Java #1800 routes continuation wakeups through OresScheduler.

**Recommendation.** Use **WAKE**. Amend the timers spec to read "use a
scheduler-owned wake (the WAKE class), never a normal mailbox message and never
the supervisor CONTROL lane."

**Why.** The CONTROL lane is reserved, bounded capacity for supervision and
lifecycle (four reserved slots per supervisor). Routing every timer and socket
wake through it would let ordinary I/O volume compete with panic delivery.
WAKE still outranks DATA, cannot be blocked by a full mailbox, and is
generation-fenced. That is the property the original sentence was protecting.

**Affects.** `language/timers-and-sleep-v1.md` (one sentence). No code changes.

## D3. Dedicated reactor thread or a carrier role?

**Conflict.** Chapter 06's boot topology describes about two explicit service
threads: "one reactor/event loop and one supervisor/main control path."
Scheduler domains v1 says reactor ownership is "a temporary role on an
existing worker, not a required dedicated thread."

**Recommendation.** Make the reactor a **carrier role** by default: the keeper
protocol in the control-loop contract §6. Amend chapter 06 so the bootstrap is
the caller plus a lazily populated shared pool (2 carriers on multicore, 1 on a
single CPU), with no dedicated reactor thread. A dedicated reactor or timer
thread is allowed only as an explicit, observable profile (for example
hard-real-time, or a host whose poller cannot be shared), counted in the
domain's thread budget.

**Why.** A dedicated poll thread adds a hand-off on every completion and an
extra wakeup before guest code runs. It also breaks single-threaded mode,
because the reactor thread would be a second guest-adjacent thread. The keeper
gives one blocking call per domain covering I/O, timers and signals.

**Affects.** Chapter 06 "Worker pools and boot topology". Java still has one
MonotonicTimerDriver thread (#2096) and separate reactor threads; those are
labelled transitional until a Selector keeper lands. LLVM's legacy
`NativeEpollReactor` thread should migrate onto the #1192 PARK.

## D4. Default actor receive concurrency

**Conflict.** atto-spec#151 (merged) says ordinary actors are reentrant by
default, with bounded receive concurrency and separate invocation stacks, and
`serial` allows one live receive across suspension. The conformance contract
`NIO_ACTOR_EXECUTION_V1` §4 still defines `MaxActorThreads.LOW = 1` as the
default. LLVM #517's ledger keeps every compiled actor non-reentrant across
suspension.

**Recommendation.** Adopt atto-spec#151 everywhere:

- Retire `MaxActorThreads` as a default-setting enum in favour of scheduling
  policy v1 (`max_parallelism`, a physical cap) plus a bounded logical receive
  limit. Java's default is 32.
- A backend that can only run one live receive per actor must report capability
  `receive_concurrency = 1`. It must fail the "B enters while A is suspended"
  conformance case honestly. It must not claim parity, and it must not
  silently relabel ordinary actors as serial.

**Why.** It is decided spec, and Java already implements it.

**Affects.** atto-platform-conformance `contracts/v1/NIO_ACTOR_EXECUTION_V1.md`
§4 (follow-up PR). LLVM ledger: it is correct for `serial` actors; ordinary
actors need per-invocation stacks before they are concurrent.

## D5. Is `Duration` signed or unsigned?

**Conflict.** Timers and sleep v1 defines `core.time.Duration` as an exact
**unsigned** u64 nanosecond value. Java std/time (#1785) and the LLVM
`arm_after_atto` adapter use signed i64.

**Recommendation.** Make it **unsigned u64 ns** everywhere in guest-visible
types. Signed i64 is allowed only at a host boundary, with explicit range
checks: reject negatives, never wrap. Java std/time migrates when it is ported
to the current ownership checker. The timer engines already use non-negative
monotonic nanoseconds internally.

**Affects.** Java std/time (#1785), LLVM `NativeTimerQueue::arm_after_atto`
comments, rs duration bridge (#226). The spec is unchanged.

## D6. Handle encoding for runtime-internal control tables

**Conflict.** Control and actor unmanaged memory v1 specifies `ControlRef32`
(12-bit generation, 20-bit slot+1) for control-plane references. The timer
engine (`TIMER_ENGINE_V1`) and the LLVM I/O watch table use 64-bit
`(generation32 << 32) | (index + 1)` handles.

**Recommendation.** Ratify both, by scope:

- **`ControlRef32`** for control references that cross an ABI or compiler
  boundary, or can reach guest-adjacent metadata.
- **64-bit generation handles** permitted for runtime-internal tables that are
  never guest-visible, serialized or stored in actor memory, such as timer
  wheel records and poller watches.

**Why.** Timers and watches churn far faster than actor-directory slots. A
12-bit generation wraps after 4,096 reuses of one slot, which is reachable in
seconds on a busy timer table. The 32-bit generation keeps stale-handle
rejection sound. The tables also need more than 2^20 slots (the timer
conformance vector exercises 1M timers).

**Affects.** `language/control-and-actor-unmanaged-memory-v1.md` (scope
paragraph). No code changes.

## D7. Pool granularity and default thread counts

**Conflict.** Scheduler domains v1 specifies a distinct private pool **per
isolated actor**, a distinct pool and TenantVM **per untrusted tenant
generation**, and a startup goal of 2 shared carriers plus the caller. LLVM
`NativeOresVM` has four fixed domains (MAIN, SHARED, TRUSTED_PRIVATE,
UNTRUSTED), and Java #617 has one PRIVATE and one UNTRUSTED dispatcher. Both
default to 5 carriers per domain. The owner has stated a default of 2–10
threads per memory space.

**Recommendation.**

1. Keep the spec granularity as the target.
   - Per-isolated-actor private pools and per-tenant pools are lazily created
     scheduler instances under a global worker budget.
   - The current four-domain layout is a named **coarse profile** that
     runtimes must report in diagnostics. It must never claim per-actor or
     per-tenant pool separation.
2. Default sizing per memory space (pool):
   - Start with 2 carriers (1 on a single CPU) and grow on demand up to
     `clamp(cpus, 2, 10)`.
   - An explicit configuration may raise or lower that ceiling.
   - `--single-threaded` forces 1.
   - Lazy pools add no threads until they first get work.
3. Each pool (scheduler instance) owns its own poller and timer wheel, so no
   I/O or timer work crosses pool boundaries. This is already true of LLVM
   #1192, which is per scheduler instance.

**Why.** It matches the owner's 2–10 guidance and the spec's startup goal, and
keeps the security model honest about what is actually separated.

**Affects.** Chapter 06 and scheduler domains v1 (default sizing paragraph).
Java #617 and LLVM `NativeOresVM` defaults (follow-up code PRs). LLVM #585
(tenant VMs) is the path to per-tenant pools.

---

## Evidence and provenance

- The survey artifacts (classifier, PR shortlists, discrepancy list) are kept
  outside this repository. No PR body is quoted here as normative.
- Primary sources:
  - spec chapters 06, 13, 18, 25 and 27;
  - `language/actor-scheduler-domains-v1.md`, `actor-scheduling-policy-v1.md`,
    `runtime-threading-mode-v1.md`, `timers-and-sleep-v1.md` and
    `control-and-actor-unmanaged-memory-v1.md`;
  - atto-spec#17 and #151;
  - atto-common-source#17 (`docs/runtime-loop-safety-v1.md`);
  - atto-source.java#574, #617, #1800 and #2096;
  - atto-source.llvm#517, #1149, #1167 and #1192;
  - atto-platform-conformance `NIO_ACTOR_EXECUTION_V1`.
- No compiler, runtime or guest execution is claimed by this proposal.
