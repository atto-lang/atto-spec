# 27 — Actor heaps, stacks and hot upgrade

> Related draft on [actor ownership, incremental compilation and supervisor upgrades](../proposals/actor-ownership-and-supervisor-upgrades-v1.md). It proposes a policy replacement extension for ordinary supervisors. Current hot-loading eligibility remains unchanged.

**Status: normative target; partially implemented** (see the status table at the end).
Builds on [chapter 25](25-receive-invocation-stacks.md) (per-invocation stacks) and the
supervisor hot-upgrade contract. This chapter decides what an actor owns in memory,
and what happens to that memory when the actor's code is replaced.

## 1. One private heap per actor incarnation

1. Every actor incarnation owns exactly one **actor heap**. This includes SHARED actors:
   SHARED changes dispatch and shared-domain eligibility, never heap aliasing.
   A supervisor owns an actor heap only if it is also an actor (an Erlang-style
   supervisor process, chapter 13). A supervisor that is not an actor owns no
   actor heap; its child registry and CONTROL state live in the runtime control
   plane (decision D1 in `proposals/control-loop-owner-decisions-v1.md`,
   amended 2026-11-30).
2. The heap is addressed by **unsigned 32-bit actor-relative offsets** on every host,
   including 64-bit hosts. An offset:
   - is not a host pointer, a JVM reference or a CLR reference, and grants no authority;
   - is meaningful only inside its own heap;
   - is never serialized, sent in mail, or accepted from another actor.
3. One heap is at most 4 GiB of addressable space. Data larger than that goes into
   sharded or DOP regions (chapter 10), or into explicitly granted external regions,
   never into a wider pointer.
4. The heap is built on **arenas**: bounded slabs or pages, explicitly freed by
   compiler-emitted drops (chapter 4). It is not traced by a garbage collector. Backend
   bookkeeping objects (facades, metadata) may be managed. The heap's payload bytes may
   not be.
5. The heap is charged against the actor policy's `maxHeapBytes`, against the memory limit
   of every supervisor above it ([chapter 18](18-runtime-guarantees.md)) and against the
   runtime's aggregate budget, per slab. An allocation past any of these limits fails, and
   charges nothing.
6. Only the owning incarnation's own turns may touch the heap. That includes its
   receive invocations, child Task turns and resumed continuations. Any other thread
   or actor is refused, including a foreign actor holding a captured reference.
7. The heap is retired only after **physical quiescence**:
   - no running or suspended turns;
   - no outstanding read loans, FFI or I/O pins, or timers.

   Retirement scrubs the payload before the memory is reused or freed. If an
   outstanding loan blocks retirement, the incarnation is quarantined; pinned memory is
   never freed.

### 1.1 Elastic process memory (owner-directed target, 2026-12-17)

The 4 GiB limit is strictly a private actor heap boundary, not a process or logical actor-state ceiling. Preserve unsigned 32-bit private offsets. Explicitly authorized external regions outside the heap may exceed 4 GiB and use checked 64-bit logical addressing or equivalent segmentation. The aggregate process guest-memory target is at least 108 GiB of simultaneously live, accessed state on a provisioned host, not a maximum. Shared external backing is charged once, with separate capability and quota enforcement. See [stateful actors and elastic process memory v1](../architecture/stateful-large-heaps-v1.md) for ownership, reclamation, backend strategies and qualification requirements. This target is NOT_EXECUTED.

### Runtime-enforced heap access

A private arena is not an access-control boundary merely because it is separately
allocated. The actor-heap isolation guarantee requires compiler/runtime enforcement
on every guest access path.

- Every heap reference is bound to a trusted owner tuple
  `(execution_domain_id, execution_domain_generation, actor_id,
  actor_incarnation, heap_id)`. For tenant-owned actors, the execution domain
  is the `TenantVM`. Owner metadata is authenticated runtime state; guest-supplied
  identifiers and raw offsets never establish authority.
- Before dereference, the runtime MUST establish that the current execution
  context belongs to that exact owner tuple and validate offset arithmetic,
  allocation extent, bounds and alignment. A compiler-generated access lease may
  amortize checks only when it is non-forgeable and valid for the complete
  access lifetime. It may cross suspension only where the existing pinned-frame,
  alias and cancellation rules prove that safe. Callback/FFI boundaries and
  actor/domain switches MUST revalidate authority; cancellation, retirement or
  an owner-generation change invalidates the lease.
- A reference owned by actor A MUST NOT be dereferenceable by actor B, even if
  it is captured in a closure, task or continuation, copied as integer bits,
  reconstructed from an offset, or passed through a host helper. Forged, stale,
  recycled, cross-domain, cross-actor, cross-incarnation and out-of-bounds
  references MUST fail closed before guest memory is read or written. Equal
  numeric offsets in different heaps identify unrelated locations.
- Raw native pointers or unrestricted JVM/CLR references into an actor-private
  heap MUST NOT be exposed as transferable guest references or cross an actor
  or tenant boundary. An explicitly permitted FFI pin remains scoped to its
  owner and declared lifetime; it does not grant another actor access.
- Cross-actor communication uses bounded, typed messages or an explicitly
  admitted ownership transfer. If either endpoint is isolated, the receiver MUST
  use independent backing for the entire guest payload graph, including
  immutable data. Copy or serialize and reconstruct it. Moving the original
  backing or sharing a frozen graph is forbidden across that boundary.
  Where both endpoints permit it, payload graphs may cross by a proved move
  (`take!`), copy (`copy!` / `copy!!`), or permitted frozen sharing
  (`share!`) under the transport rules in [chapter 04](04-ownership-and-memory.md)
  and [Mailman actor delivery](../language/mailman-actor-delivery-v1.md).
  Mutable references and raw pointers never cross as aliases.

This is a runtime-enforced memory boundary inside the TenantVM, not a separate
OS process or hardware address space. It does not replace TenantVM isolation.
It also does not by itself serialize concurrent turns of the same actor:
scheduling and conflicting state access remain governed by
[chapter 05](05-actors-and-state.md) and
[chapter 22](22-concurrency-and-shared-ownership.md). A backend that cannot
enforce these rules MUST report the relevant isolation profile as
`UNSUPPORTED` or `DENIED`; separate allocation alone is not evidence.

## 2. Stacks

Chapter 25 governs:
- one logical stack per live receive invocation and per child Task;
- a serial actor has exactly one;
- a continuation resumes the **same** stack.

This chapter adds where the frames live and who pays for them.

8. A suspended invocation's frames (locals, operand state, return point and cleanup
   state) are **actor-owned storage**, charged to the actor that owns the invocation.
   The backend chooses where:
   - in the actor heap;
   - in a per-actor frame arena;
   - in host frames whose size is counted against the same quota.

   The frames are released when the invocation completes, fails or is cancelled.
9. A stack is bound to the **code generation** it started under: its frames refer to
   that generation's code and that generation's state layout. A stack is never
   rewritten to new code (see section 3).

### 2.1 Fixed continuation reservation profile (proposed)

For a restricted execution profile, associate each live invocation or child task i with a conservative fixed reservation R(i), covering its maximum simultaneously live stack/continuation bytes and cleanup reserve. R(i) must include any temporary coexistence of native and materialized frames, alignment, metadata and runtime overhead charged by the profile. Do not infer R(i) from source call depth alone. If a backend cannot bound or account for any of these bytes, this profile cannot certify it.

Maintain charged bytes C = sum of R(i) over all admitted, not physically released invocations, including running, suspended and cleanup phases. Admit a new reservation only when R(i) <= budget - C, using checked arithmetic. Parking, resuming and entering cleanup preserve the reservation: carrier release is not frame release. Refund exactly once, after cleanup and physical frame quiescence. A rejected admission changes neither live reservations nor charge. These rules apply independently of whether the backing storage is preallocated or dynamically admitted; zero allocation requires a separate proof of reuse.

Induction over these abstract transitions proves 0 <= C <= budget and equality to the live reservation sum: admission adds one fitting reservation, phase changes preserve it, and release removes exactly one existing reservation. Since every live invocation's charged physical footprint is at most its reservation by assumption, the sum bounds simultaneously retained bytes. A runtime must separately prove identity/generation binding, atomic accounting, pin and cleanup quiescence, and target-specific footprint correspondence. The sequential model assumes valid invocation identities and quiescence before the release action; it is not a concurrent scheduler proof.

The executable companion exhaustively explores all reachable states for three slots, independent weights 1 through 3, and budgets 0 through 9. It compares incremental accounting against recomputation from live slots after every permitted or rejected transition. It explicitly exercises parking, resuming, cleanup, release and exact-budget admission. This is an abstract bounded model plus an informal inductive argument, not compiler or runtime qualification.

### 2.2 Invocation generation refinement (proposed)

A reservation slot may be reused only after the preceding invocation has completed cleanup and physical release. Each admission advances a nonwrapping generation. A phase transition or refund applies only to the live slot and its matching generation. The identity is part of the runtime's checked invocation record, not a guest-supplied authority. At generation exhaustion a slot cannot be admitted again within this profile; a separately verified incarnation/identity transition is required. Do not reuse a counter by wrapping it.

Induction on linearized abstract transitions preserves both the charge invariant in section 2.1 and monotonic generation. Admission advances the generation while adding exactly one fitting reservation. Other valid transitions preserve the generation, and release removes precisely the matching live reservation. Rejected transitions leave the abstract state unchanged. Consequently a previously released generation cannot affect a later reservation, and a slot never receives two concurrent reservations. This assumes atomic transitions, independent identity admission and physical quiescence before release. It does not prove lock-free memory ordering, asynchronous I/O cancellation, or target frame byte bounds.

The executable reference compares an incremental transition implementation with an independent phase-indexed relation and recomputed charge for all reachable states with two slots, weights 1/2, budgets 0 through 4, and generation cap 3. The finite cap is a verification parameter, not a production generation width.

## 3. Hot upgrade

A hot upgrade replaces an actor incarnation's code generation `N` with `N+1`. The
incarnation keeps its identity and its `ActorRef`s. A **restart**, by contrast,
creates a new incarnation (see section 4).

### 3.0 Scope and linkage independence (owner decision, 2026-12-13)

**Only actor implementations are eligible for live hot loading and hot upgrade in the current Atto language contract.** This is a normative scope restriction, not a claim that any backend implements the feature. A supervisor qualifies only when it is itself an actor; a non-actor supervisor may coordinate an upgrade but its control-plane implementation is not a hot-upgrade target.

The following are distinct dimensions:

| Concept | Meaning |
| --- | --- |
| Static linking | Resolve package code into an artifact at build/link time. |
| Dynamic linking | Resolve separately built, admitted dependencies at startup or another explicitly supported load point. |
| Hot loading | Stage an admitted new actor implementation while the containing runtime remains running; staging is not activation. |
| Hot upgrade | Transactionally publish a replacement actor code generation on the same live incarnation, preserving the identity and obligations specified below. |

Dynamic linking does **not** imply hot loading or hot upgrade support, nor does it authorize live rebinding of existing non-actor code. Ordinary dynamically linked packages, standalone functions (including pure functions), classes, methods, modules, interfaces, records, enums, generic specializations, foreign libraries and runtime subsystems are not independently hot-loadable or hot-upgradeable. An ordinary dependency can be admitted at a qualified load point and pinned to its binding; a compatible replacement may be selected for a subsequent process execution. No guest-controlled arbitrary loader or live symbol replacement is implied.

An actor image may contain generation-private helper functions, types and other implementation dependencies. They may change **as part of the actor image** if their dependency closure is validated and references are generation-bound; this is not independent replacement of a helper or of a shared live dependency. Shared non-actor bindings and instances must not be mutated or silently redirected. If a new actor requires incompatible shared dependencies, reject the upgrade or use a separately planned process replacement.

AOT and linkage are independent: an actor candidate may be compiled ahead of time and staged through a target-qualified image loader, or selected from prelinked versions where explicitly supported. No JIT is required or permitted as an implicit fallback. A sealed static target may reject live loading entirely; prelinked version activation is not evidence of dynamic linking. Ordinary dynamic linkage alone is not evidence of actor upgrade support. See [package linkage profiles](../language/package-linkage-profiles-v1.md) and [actor deployment API](../architecture/actor-deployment-api-v1.md).

A supported actor hot upgrade MUST satisfy the remaining drain, generation, migration, publication and mail rules in this chapter, including independent authorization, compatible protocol/effect/capability contracts, and retention of code until physical quiescence. Reject unsupported targets or non-actor upgrade requests before changing live dispatch, state or ownership. Do not silently fall back to restart. Broader live replacement of non-actor code requires a future explicit language-owner decision and separate verification.

### 3.1 What survives, and what does not

| Owned thing | Hot upgrade (same incarnation) | Restart (new incarnation) |
| --- | --- | --- |
| Identity, `ActorRef`s, supervisor, group memberships | kept | new incarnation id; `spawn` references resolve to the new incarnation (chapter 18); handles bound to the old incarnation fail |
| Heap | kept, or migrated into a new heap (3.3); the state from before is kept for the trial (3.5) | new heap with the last committed state; the old heap is scrubbed and retired |
| Running and suspended stacks | **drained on generation N**, never migrated (3.2) | cancelled; defers run (chapter 7) |
| Queued mail | kept; old mail finishes on generation N (3.4) | carried over per restart policy (chapter 18) |
| Code generation leases | released as generation-N invocations end | all released |

### 3.2 Stacks drain, they do not migrate

10. The upgrade first lets generation N handle the queued mail that only it can read
    (rule 19). Then it **freezes admission of new invocations on generation N**. Mail
    keeps queueing, up to mailbox capacity.
11. Every invocation that is running or suspended on generation N, including
    continuations awaiting I/O, finishes **on generation N's code**. A continuation
    carries `(incarnation, code generation)` and resumes only with that generation.
12. The drain, including the old mail of rule 19, has one deadline. When it expires, the upgrade policy decides:
    - **cancel:** cancel the remaining generation-N invocations at their next
      safepoint; defers run within the unwind reserve. This cleanup has a time limit too
      (see below); or
    - **roll back:** abandon the upgrade, keep generation N and resume admission.

    After a **cancel**, the cancelled invocations finish their cleanup on generation N. They
    get the same time once more, counted from the cancel:
    - when they have ended, the upgrade goes on. What their cleanup wrote to the state is
      part of the state that moves;
    - if the time runs out first, the upgrade is abandoned as under **roll back**, and this
      is reported. What was cancelled stays cancelled, and its cleanup runs to its end on
      generation N, which handles mail again as before the upgrade;
    - nothing is cancelled a second time. So under either policy, an upgrade waits for
      generation N at most twice its deadline.

    Generation N handles no more mail between the cancel and the switch. Old mail that is
    left stays in the mailbox until then (rule 19).

    The supervisor chooses the policy. Waiting never blocks a carrier.
13. Generation-N and generation-N+1 invocations never run at the same time on one
    incarnation. This is what makes the heap migration in 3.3 sound: no old frame can
    observe a new layout, and no new frame can observe an old one.

### 3.3 Heap continuity and migration

14. Each code generation declares the **state schema** of its heap: layout, field
    types and offsets of the actor's persistent state.
15. If the schemas are identical, the heap is kept as is. Offsets are actor-relative,
    so no fixups are needed.
16. If the schemas differ, a **migration** runs as one CONTROL turn, after the drain. It
    has one of two sources:
    - **Derived.** The change is derivable when every old field has a field with the same
      name and type in the new schema, and every other new field has a literal
      initializer. The matching fields are carried and the new ones start from their
      literals. The author writes nothing. A
      [draft rule](../proposals/canonical-type-digests-v1.md) proposes when two types
      count as the same.
    - **Written.** Any other change needs a compiler-checked migration function
      `migrate(N -> N+1)`. Its accepted source form is an
      [`upgrade from` block](../proposals/actor-upgrade-from-syntax-v1.md). Without one
      the upgrade is refused, at compile time where the old schema is available and
      always at staging, before the old heap is touched. A change that removes, renames
      or retypes a field is never derivable.

    Both kinds follow the same rules:
    - it reads the old heap and writes a **new** heap;
    - it is total and bounded, and performs no I/O and no `await`;
    - it translates offsets explicitly; there are no raw pointers to rewrite.
17. The switch is atomic. Under one publication, the runtime installs:
    - the new code generation;
    - the new heap;
    - the new epoch.

    Ingress then resumes. The old heap is retired under the section 1 rules, after
    every generation-N lease has gone. The state that it held is kept for the trial
    (section 3.5).
18. If migration fails or overruns its budget, the upgrade rolls back:
    - the old heap and generation N stay installed;
    - the new heap is scrubbed and retired;
    - the actor's state is unchanged.

    Copy-then-switch is what makes rollback possible.

### 3.4 Mail across an upgrade

19. Mail queued under generation N is delivered to generation N+1 only if its message
    type is unchanged, or a declared message migration converts it. Other mail is
    **old mail**, and generation N handles it before the switch:
    - generation N keeps taking messages, in mailbox order, up to and including the last
      old message. Messages before that one also run on generation N, whether or not
      generation N+1 could read them;
    - the messages after it are delivered to generation N+1;
    - a message is never dropped silently, never handled out of order and never
      delivered against the wrong type.

    `send` returned `Ok` for this mail, and a sender has no later way to learn that it
    was refused. That is why the receiver finishes it
    ([decision](../decisions/2026-12-31-upgrade-old-mail-finishes.md)).

    While the upgrade waits, a new message is admitted only if both generations can read
    it. Otherwise `send` returns a typed `SendError` at once:
    - `Closed` if generation N+1 cannot read the message. This keeps the wait finite;
    - `Full` if only generation N+1 can read it. The sender may try again.

    The type of a request (`UnaryRequest<T>`) includes the answer `T` its caller was
    promised. A request whose fields or answer type changed is old mail, and the code that
    takes a request also answers it. A caller therefore gets one answer or an error, and
    never an answer of another type.

    If the deadline expires with policy **cancel**, old mail that is left is lost when
    generation N+1 is installed, and not before. The loss is counted and reported. If the
    upgrade is abandoned instead, because the cleanup runs out of time or the migration
    fails, generation N keeps all of it
    ([decision](../decisions/2027-01-01-cancelled-upgrade-keeps-old-mail.md)). With policy
    **roll back**, generation N always keeps all of it.

    A restart does not weaken this rule. A message sent while the actor restarts gets the same
    check, against the generation that will run. Old mail that was given up under **cancel** never
    reaches generation N+1, even if the actor fails before it is counted.

    An actor with
    [urgent mail](../decisions/2027-01-01-batch-receive-and-urgent-mail.md) has two mail queues,
    and this rule applies to each queue separately:
    - while old mail is left in the normal queue, generation N also keeps handling urgent mail. The
      limit on urgent messages in a row still holds, so the old mail finishes;
    - normal mail behind the last old message in its queue waits for generation N+1. While it
      waits, it does not count toward that limit, or old urgent mail could never finish;
    - when no old mail is left in either queue, urgent mail waits for the switch too;
    - a batch on generation N takes only messages that generation N may start;
    - if generation N+1 declares other urgent variants, waiting mail is sorted into the new
      queues at the switch, in the order it was delivered.

    Mail whose sender has not committed yet counts as queued for this rule, in actors with one
    queue too. Its `send` already returned `Ok`, so the switch waits until the sender's step
    commits it or fails.

### 3.5 Trial of an upgrade

Rule 18 covers a migration that fails. It does not cover one that succeeds with a wrong
result, or new code that cannot run on a correct one. So an upgrade is on **trial** until
the new code has proven itself ([decision](../decisions/2027-01-01-upgrade-keeps-old-state.md)).
These rules are numbered after rule 20, so that existing references stay valid.

21. **Kept state.** At the switch, the runtime keeps the last committed state of
    generation N, together with generation N's code. The form is free: the sealed old
    heap, or its values outside any heap.
    - No guest code can read or write it. The state of the actor is always the one in its
      installed heap.
    - It is charged like any other memory of the actor.
    - It is kept as well when the schemas are identical and the heap stays (rule 15).
    - It belongs to the last code that had proven itself. Another upgrade during the
      trial does not replace it.
    - An actor whose state has not been used yet needs none.
22. **Going back.** When the actor returns to the code of the kept state, by a rollback,
    a canary or a new publication of that code, the switch waits as in 3.2. Then:
    - if no turn has changed the state since the trial began, the kept state is installed
      with its code, exactly and without a migration. No way back has to be declared;
    - otherwise the present state migrates under rule 16. The kept state stays until the
      earlier code has proven itself in turn.
23. **When that migration fails or does not exist.**
    - An operator's request leaves the actor on its newer code (rule 18). The operator may
      ask for the kept state instead and name how many changes may be lost. If there are
      more, the request is refused.
    - A canary that ends because the candidate failed installs the kept state.
24. **Failing for good.** An actor on trial does not end when its restart budget is used
    up, its start hook fails, or there is no memory for the next incarnation. It goes back
    under rules 22 and 23, like a canary that failed, and starts again with an empty
    restart count. If it already runs the code of the kept state, that state is
    installed and the trial is over. If the code then fails for good again, the actor ends.
    A third version that was already published for the actor comes first: the actor takes
    it up with its last committed state (rule 16), and the trial goes on. If that
    migration fails, it goes back as above.
25. **Losses.** Whenever the kept state is installed, the number of committed turns that
    had changed the state since is reported. If an actor goes back by itself, mail that
    its earlier code cannot read is a counted, reported loss. Mail that it has sent and
    other effects are not undone.
26. **End of the trial.** The kept state is released when:
    - the present code has completed a configured number of receives, and a configured
      time has passed, since it was installed or last failed. The defaults are 100
      receives and 60 seconds (working choice);
    - an operator accepts the upgrade or promotes the version;
    - memory is short. Kept states are released before an allocation has to fail for
      them where the runtime can foresee it. This is reported;
    - the actor ends.

    If there is no memory for the kept state at the switch, the upgrade goes on without
    a trial, and that is reported.

### 3.6 Several kinds of actors

A change can touch several kinds of actors that send each other messages. The order in
which they switch, and which of them switch together, is worked out from their message
types: [one release plan](../proposals/actor-release-plan-v1.md).

## 4. Restart

20. A restart creates a new incarnation. It gets:
    - a new heap with the last committed state ([chapter 18](18-runtime-guarantees.md)),
      on which `on_start` runs again. `init` does not;
    - new stacks;
    - a new incarnation id, which fences every handle, ticket and continuation bound to
      the old incarnation. A reference from `spawn` addresses the actor instance, so it
      stays valid and resolves to the new incarnation
      ([chapter 18](18-runtime-guarantees.md)).

    The old incarnation's stacks are cancelled (defers run). Its heap is retired after
    quiescence, as in section 1.

## 5. Backend mapping

| Backend | Heap | Frames | Upgrade substrate |
| --- | --- | --- | --- |
| Java / GraalVM | `ActorNativeArena`: direct-buffer slabs, u32 actor-relative offsets; `ActorLinearMemory` pages over it. Facades and metadata are JVM-managed (minimum GC, not zero GC). | Truffle frames, bounded by `LogicalStackQuota`; arena `TaskFrame` for persistent task state | `ActorRef.upgrade(ActorUpgrade)`: freeze, drain, rebind or migrate copy-then-switch, rollback, old mail finished on the old code. Compiled serial actors whose state is `int`, `bool`, `String`, enums of these and `ActorRef` migrate with `upgrade from` and `downgrade to` blocks; other compiled actors fail closed |
| LLVM / native, also used by Cranelift | General actors (`receive(ActorMail<T>)`): `ActorMemory` on the 32-bit `ActorSlabHeap`, at most 64 MiB, holds state, saved frames, and the class values, strings and arrays that receives create (atto-source.llvm #2684, #2750). `Bytes` values are outside it. Older scalar profiles keep `ActorOwnedI64Heap` (scalar i64 slots, 64-bit slot handles) | Saved frames are blocks of the actor's heap | `AttoSourceActorUpgradeV1`: drain, copy into a second heap, switch, or keep the old code and heap |
| .NET | `ActorArena`, one per actor of every kind and bound to the incarnation: `NativeMemory` persistent and scratch regions outside the CLR GC, int32 offsets (non-negative, so u32-compatible), at most 64 MiB, turn-scoped (`ActorArenaTurn`). Opened at spawn by `ActorRuntime`, and by `OresVmHost.RegisterActor` for compiled source actors, whose state words live in it (8 bytes per field) and are scrubbed and refunded at retirement (atto-source.net 5ed2444f). General actors also keep the values of a suspended receive in it (#1375); while a receive runs, its values are CLR objects. `ActorNativeAggregateStore` still builds its own unfenced `ActorNativeArena`; it is not wired to any actor and must move onto the actor's `ActorArena` before compiler lowering uses it | `ActorExecutionStack`, one per actor (`ActorStackBytes`); a suspended receive of a general actor is stored in the `ActorArena` | `UpgradeAsync` for general actors: drain, migrate into new state, switch, or refuse |
| Wasm / rs | Per-actor linear memory, which is natively 32-bit | Call-depth quota (atto-source.rs #261) | Re-instantiation per incarnation (planned) |

## 6. Conformance

1. Two actors of every kind write different values at the same heap offset and each
   reads back its own. SHARED is included.
2. Heap access from another actor's turn, or from a non-carrier thread, fails closed.
3. An allocation past `maxHeapBytes` fails, without a partial charge.
4. Retirement refunds the budget exactly once and closes the heap. An outstanding read
   loan blocks retirement and quarantines the incarnation.
5. During an upgrade, a generation-N continuation resumes on generation N's code, and
   no generation-N+1 invocation starts until the drain completes.
6. A schema-changing upgrade reads the migrated state from the new heap, whether the
   migration is derived or written. A failing migration leaves generation N and its
   unchanged heap installed. A change that is not derivable and has no written migration
   is refused before the old heap is touched.
7. Queued mail that generation N+1 cannot read runs on generation N before the switch,
   in order. Mail behind it runs on generation N+1. If the deadline expires first under
   the roll-back policy, generation N stays and no mail is lost. A later send of such a
   message returns a typed error.

   Under the cancel policy, generation N+1 starts only after the cleanup of every cancelled
   invocation has ended. If that takes longer than the deadline once more, generation N
   stays, the cleanup still finishes, and the actor handles all of its mail, old mail
   included. The same holds if the migration fails after a cancel.
8. A restart's new incarnation cannot be reached through handles, tickets or
   continuations bound to the old one. A `spawn` reference reaches the new incarnation.
9. Actor B cannot read or write actor A's heap using a reference captured
   in a closure, task or continuation, reconstructed from an offset, or passed
   through a host helper. The rejection occurs before guest memory access.
10. Forged, stale, recycled, cross-domain, cross-actor and cross-incarnation
    references fail closed, including when two actors use the same numeric
    offset in their distinct heaps.
11. Raw native/JVM/CLR pointers into actor A's heap cannot be transported to
    actor B or another tenant. Any explicitly admitted FFI pin remains bound
    to A and its declared lifetime; callbacks cannot use it under B's identity.
12. Typed message transfers using the admitted move, copy and frozen-share
    operations preserve their distinct ownership semantics and never create
    an untracked mutable alias in the receiving actor. For an isolated endpoint,
    test both directions and reject shared backing even for immutable subgraphs.
13. Cached access proofs/leases cannot be replayed after owner-generation
    changes, cancellation or retirement; suspension/resumption and callback/FFI
    paths preserve or revalidate the proof exactly as its declared lifetime allows.
14. An upgrade whose migration computes a wrong state is taken back before any turn has
    changed that state. The actor has exactly its old state, also if it has restarted in
    the meantime, and also without a declared way back.
15. An upgrade is taken back after turns have changed the state. The present state is
    migrated. If that fails, an operator's rollback leaves the newer code and its state
    installed; a request that names enough changes, and a failed canary, install the kept
    state and report the number of lost changes.
16. New code that fails until the restart budget is used up, or whose start hook fails,
    does not end an actor on trial: the actor runs on its earlier code. If the state that
    was carried back fails that code too, the kept state is installed once. After that,
    the actor can end.
17. The kept state is charged, and its memory is refunded exactly once when the trial
    ends, whatever ends it.

## 7. Status (2027-01-01)

"Native" is the runtime that LLVM and Cranelift share, for general actors. Older
scalar actor profiles of those compilers are not covered by its column.

| Item | Java | Native | .NET | Wasm |
| --- | --- | --- | --- | --- |
| One heap per incarnation, all kinds | **yes**: legacy Java runtime PR 3164; state of compiled actors since atto-source.java #4096 | **yes** for general actors (atto-source.llvm #2684) | **yes** (`ActorArena` at spawn; compiled source actors' state in it since atto-source.net 5ed2444f) | per-actor memory, host only; rewound after each receive (atto-source.rs #2486) |
| u32 offsets | yes | yes, at most 64 MiB (1 MiB on 32-bit hosts) | yes (int32, at most 64 MiB) | yes (native) |
| Turn-scoped access | yes | by scheduling: only the actor's own turns reach its heap, and an access is not checked | yes | host only |
| Frames charged to the actor | quota only; suspended receives are JVM objects | **yes**: saved frames and what receives create (#2684, #2750) | suspended receives of general actors (#1375); running ones per serial actor | depth quota |
| Hot upgrade drain + migrate | **yes** for host Behaviors (legacy Java runtime, `ActorHotUpgradeTest`) and for compiled serial actors with scalar, enum, `ActorRef` and array state (atto-source.java #4170, #4192, #4528; atto-source.graal #208), and for actors of programs compiled ahead of time, with scalar state: derived, `upgrade from` and `downgrade to` (atto-source.java #4346, #4426); other compiled actors fail closed | **yes** for general actors: derived, `upgrade from` and `downgrade to`, also with arrays (atto-source.llvm #3106, atto-source.cranelift #1494) | **yes** for general actors: derived, `upgrade from` and `downgrade to`, also with arrays (atto-source.net #1604) | no |
| Restart = new incarnation + new heap | **yes** (`SupervisorStrategy`, #3174) | **yes** for general actors, with the last committed state | **yes** for general actors, with the last committed state | no |
| Drain deadline policy (rule 12) | **yes**: ROLL_BACK, and CANCEL (cancels owned Futures; cleanup runs on N; rolls back after a second deadline; old mail that is left is counted as lost at the switch). In programs compiled ahead of time it is chosen like on Native, and cancels receives (atto-source.java #4346) | **yes** for general actors: ROLL_BACK, and CANCEL, chosen for one deploy with `atto-deploy stage --drain-policy` or for the whole program with `--actor-drain-policy` (cancels receives and their tasks; cleanup runs on N; rolls back after a second deadline; old mail that is left is counted as lost at the switch) (atto-source.llvm #2875, #2887, #3001) | **yes** for general actors: ROLL_BACK, and CANCEL as in the native runtime, chosen for a single upgrade, for one deploy or for the whole program (atto-source.net #1489, #1529) | no |
| Old mail finishes first (rule 19) | **yes** for host Behaviors and for compiled actors whose message types can be compared (atto-source.java #4223); a directly compiled actor and a saved actor must keep their message type | **yes** for general actors (atto-source.llvm #2749) | **yes** for general actors, atto-source.net #1409 | no |
| Trial of an upgrade (section 3.5) | **yes** for actors that a program starts itself, compiled ahead of time or not, in atto-source.java only (#4384, #4400); `atto-source.graal` does not have it. HTTP workers, supervised host actors and saved actors have no trial. An operator asks for the kept state of a whole type with `atto-deploy rollback --lose-changes N` (atto-source.java #4509). **Gap:** the kept state is given up when its own actor needs the memory, but not for another actor | **yes** for general actors (atto-source.llvm #2907, #2997), tested with programs from LLVM and from Cranelift (atto-source.cranelift #1347). `atto-deploy rollback --lose-changes N` as on Java (atto-source.llvm #3075) | **yes** for general actors (atto-source.net #1596), with the same request. The oldest kept states are given up before an allocation of any actor fails for them. Saved actors have no trial | no |

### Actors inside a tenant VM

They are not covered by the columns above. They are compiled to Wasm by atto-source.rs and run
in the shared tenant core of atto-source.llvm, which the LLVM, Cranelift, .NET, Java and Graal
hosts use. So this is the same on all five. Actors that take one `int`, compiled by
atto-source.llvm itself, cannot be upgraded there yet.

| Item | Tenant core |
| --- | --- |
| Hot upgrade | **yes** (atto-source.llvm #2861): all actors of a tenant switch together, in the same process |
| State schema (rules 15 and 16) | **yes** (atto-source.llvm #2913, atto-source.rs #2573): derived, `upgrade from` and `downgrade to`. Every state of the tenant is rewritten on a copy before any actor switches (rules 17 and 18). Actors with arrays in their state, or that answer requests, have no migration: any change of their schema is refused |
| Old mail finishes first (rule 19) | **yes** (atto-source.llvm #2882). An enum is one message type here, so if one variant changes, all queued messages of that enum are old mail. A `SendError` does not tell `Full` from `Closed` |
| Drain deadline policy (rule 12) | ROLL_BACK only |
