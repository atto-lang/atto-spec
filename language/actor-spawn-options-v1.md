# Grouped actor spawn options v1

Status: user-approved surface 2026-11-26; semantic details below are proposed for review. NOT compiler/runtime verified. Extends [actor scheduling policy](actor-scheduling-policy-v1.md) (merged PR #49), not a competing lifecycle or scheduler.

## Explicit supervision amendment (owner-directed TARGET)

[Chapter 13](../spec/13-supervisor-hierarchies.md) requires explicit selection of exactly one authorized owning supervisor for every application actor admission. The examples below/above using bare `spawn` describe lifecycle or option behavior only and are legacy surface illustrations, not valid standalone source under this amendment. They require an explicitly selected supervisor receiver or an explicitly declared, unambiguous supervision scope; the exact general spawn/scope grammar remains open. No implicit caller-owner or root fallback is permitted. Validate supervisor identity, generation, domain, authority and admission state before publishing any actor reference; reserve child edge and terminal CONTROL capacity atomically with other admission resources. On rejection or cancellation before publication, roll back all reservations and settle owned payloads exactly once. A supervisor shutdown racing admission must linearize before admission (reject) or after admission (retire the registered child). READY/DONE semantics and option defaults are unchanged; defaults never supply supervision authority. Backend evidence remains NOT_EXECUTED.

### Selecting the supervisor

[The interim syntax accepted in Q7](../decisions/2026-12-31-open-surface-forms.md) allows a supervisor to attach the same closed set of options to its own `self.spawn_actor(...)` call. Inside an authorized supervisor, the receiver selects the owner explicitly.

```atto
val worker = await self.spawn_actor(Worker(), restart: #permanent) with {
    init { seed = 40; step = 2; }
};
```

The compiler must preserve that selection through typed lowering. Neither an ordinary actor method with a similar name nor an `init` value can supply supervision authority. Reject a missing or ambiguous selection. Reject stale, foreign or unauthorized supervision before publishing the child. The general syntax for selecting an owner outside a supervisor remains open.

The [Java source worker test](https://github.com/atto-lang/atto-source.java/blob/f45fba622be31802b5d8f4dfa9be258031a29c69/src/test/java/dev/oreslang/ExplicitSourceWorkersGuestTest.java) uses `spawn Worker() with { supervisor = workers; init { seed = 40; step = 2; } }`. This is a Java-specific owner selector. It does not add a portable `supervisor` setting to the grammar below, and it cannot be supplied as an initialization key to authorize a spawn.

## Canonical example

```atto
const ActorRef a = await spawn MyActor() with {
    schedule {
        max_parallelism = 2;
        affinity = sticky;
    }

    resources {
        heap_size = 64 * 1024 * 1024;
        stack_size = 64 * 1024;
        mailbox_capacity = 1024;
    }

    init {
        name = "worker-1";
        seed = 42;
    }
};
```

## Grammar and static admission (proposed)

```text
spawn-options := 'with' '{' spawn-section* '}'
spawn-section := ('schedule' | 'resources' | 'init') '{' spawn-entry* '}'
spawn-entry   := IDENT '=' expression ';'
```

Each section occurs at most once; unknown sections/keys, duplicate entries, missing required initialization fields, unknown actor types and invalid effects are compile errors. Omitted or empty options use declaration/runtime defaults, except required init fields remain required. Existing bare spawn and legacy target with schedule(...) retain their option semantics only; explicit supervision selection is additionally required. Do not accept an arbitrary executable with block, implicit self, dynamic spread, or fallback on unrecognized options. Format canonical sections in source order to preserve expression evaluation. Schedule/resource keys use closed schemas; init keys require an actor-declared nominal typed startup schema (its declaration syntax is proposed below). Do not invent an init schema from caller-supplied keys or treat init data as public state setters. No implicit constructor or direct caller invocation of init. Existing actor spawn argument rules remain in force; do not silently combine duplicate init channels.

## Evaluation and security

- Evaluate supplied expressions once in caller context, in lexical order, with ordinary effect and ownership checks. Admission validates all options before actor allocation/publication. No caller closure or loan crosses into actor memory.
- Resource requests are positive checked integers, in bytes for heap/stack and messages for mailbox; overflow, zero, negatives, nonintegral values, and unsupported policies fail closed. Declaration, host and tenant limits are authoritative. Deny oversized requests rather than silently granting or clamping. Separate stack per invocation, total charged stacks, mailbox bytes and message count budgets; a count is not a byte quota. No new capability can be conferred by the options.
- Preserve existing scheduler rules: schedule request may narrow declaration limits, serial physical cap and tenant pool confinement; sticky is preference only. Never interpret pool names as authority.
- Actor owns its heap and stacks. Init payload uses checked owned move, independent logical copy, or authorized immutable sharing under existing transfer rules; reject mutable aliases, escaping loans, foreign raw pointers and nontransferable handles. No mandatory GC, JIT, reflection or serialization for safe same-process transfers.
- Reserve resource charges atomically; allocate and install typed init payload into private runtime-owned startup storage before invoking the reserved one-shot `on_start()` hook under actor context. The proposed zero-arg init accessor is specified below; no public state authority is introduced.
- Bare spawn preserves admission semantics; await spawn additionally waits for successful initialization/readiness, not termination. Fence DATA execution and actor state until ready; any provisional reference must be generation-fenced and cannot access partial state. Follow established mailbox admission contract; never run receive before ready.
- On failure/cancellation before publication, reclaim reservations, payloads, stacks and mailbox exactly once; prevent leaked or stale references. After admission, cancellation/readiness observation follows existing lifecycle ownership contract rather than silently cancelling a published actor. Define exact typed failure ABI before runtime certification. Preserve existing spawns and suspension effect checking.
- AOT: lower options to checked typed metadata and owned init payload; no dynamic name lookup, runtime source eval, or reflection. Unsupported backend/profile must issue deterministic compile/admission rejection, never ignore options.

## Acceptance matrix (not execution evidence)

Positive: canonical example; empty options; one section; reordered sections and side effects observed once in lexical order; defaults; legacy schedule syntax; owned init payload; await observes completed one-shot init; actor-local stacks/heap and actual resource accounting.
Negative: duplicate sections/keys, unknown keys, missing required init field, wrong type, nonpositive/overflow quota, cap escalation, serial max_parallelism=2, forbidden pool, mutable/borrowed cross-actor payload, direct init call, duplicate initialization sources, unsupported target, failure before publication, cancellation/STOP race, stale generation and leaked charge.
Require formatter roundtrip and exact positive/negative source fixtures plus actual compiler-emitted guest execution, resource/lease telemetry and failure rollback. Java/GraalVM JVM/AOT, LLVM, .NET NativeAOT, Rust, Wasm/browser and Forge each report separately. Parser-only and host-only runs are not guest parity. Exact head and root tree, toolchain and artifact hashes, executed jobs and independent review required. If source CI is zero-step, mirror exact tree into an authorized private funded carrier, compare tree identity, build using destination token; do not treat this as overriding branch protection.

## Actor-owned startup schema and one-shot access (review proposal, 2026-11-26)

The caller-side syntax above is user-approved; the following actor-side surface is proposed, not yet ratified across backends. A declaration-local `init { ... }` schema is distinct from the existing zero-argument lifecycle method `on_start()`. There is no second startup hook. For example (target syntax):

```atto
define actor MyActor as
    init {
        string name;
        int seed;
    }

    state {
        let string name;
        let int seed;
    }

    on_start(): void using state.write {
        const startup = self.take_init();
        self.handle_state(critical-write |mut s| -> {
            s.name = startup.name;
            s.seed = startup.seed;
        });
    }
end
```

The schema is compile-time nominal metadata attached to the actor descriptor, not a second state object or a constructor. Every field in v1 is required, with no implicit default or conversion. Reject duplicates, unknown fields, type mismatches, and nontransferable or borrowed caller data; defaults are a separate extension. Existing positional spawn argument forms remain separately supported and may not populate the same schema simultaneously. An actor without a schema admits an empty init section only.

`self.take_init()` is a proposed compiler-owned, statically resolved intrinsic, available only to the authenticated `on_start()` body for that actor and incarnation. It consumes a linear startup slot and yields a nominal actor-private owned aggregate with no borrowed caller storage. It may not be overridden, referenced as a method value, or called from a helper, receive, task, supervisor, foreign actor, constructor or after initialization. Reject paths that can consume it twice, including loops and conditional merges; if never consumed, dispose of it on exit. A schema is not automatically installed into state; explicit guarded state initialization is required. Noncopyable fields must use existing explicit move semantics, not implicit shallow aliasing. Ownership and destructor checks apply to the aggregate and its fields. The compiler may eliminate the aggregate allocation when observationally equivalent.

The admission boundary is transactional: (1) evaluate arguments and options once left to right; (2) check schema, transfer and authority before reservation; (3) reserve all charges atomically; (4) construct private actor heap, stack and startup slot; (5) run `on_start()` under a generation-bound permit; (6) retire the startup slot and publish readiness only after initialization and any required state restoration succeed; (7) on failure fence first, clean up exactly once, and settle the readiness observation. A provisional reference is not ready authority. No DATA execution before ready, and no raw heap pointer or mutable host capability in any message. Already-moved values are not magically restored to caller on an admission failure; the runtime must dispose of owned values on its failure path. Cleanup errors cannot replace the original failure or suppress quota release; use existing panic/cleanup contracts.

Failure categories to encode in the existing spawn ABI: invalid request, quota/authority denial, unsupported profile, allocation failure, init failure, cancellation/stop. Do not invent a new public error type until existing spawn/await and error contracts are reconciled. Bare spawn and await spawn keep their existing result/effect types; a readiness failure must never be represented as a successfully initialized ActorRef. Explicitly test races between initialization, cancellation, publication and generation reuse. No new suspension permission follows from the accessor.

## Integer startup profile and recovery

The first executable profile supports local trusted generic-transport actors with no type parameters or base classes. Declare one nonempty schema of at most 256 distinct required `int` fields. The first statement of `on_start()` must bind `const data = self.take_init();` or an equivalent immutable `val` binding. This stricter rule proves single consumption without control-flow analysis. The binding provides read-only, named scalar projections. Reject missing takes, nested takes and later attempts. No dynamic spreading or name-based assignment into actor state is allowed. Unsupported profiles must diagnose the request.

### Startup inputs, actor state and configuration

| Data | Owner | Lifetime |
| --- | --- | --- |
| `init` values | A private slot for one incarnation | One immutable binding in `on_start()`. Release the slot on consumption or failed startup. |
| Sealed `state { ... }` | The logical actor instance | A successful step commits changes. The last committed state survives ordinary incarnation failure. |
| Actor-local configuration | Outside this integer profile | No `config` or `inherit` section is admitted. No ambient parent variables or task bindings cross the boundary. |

Capture caller expressions once in written order and map their values to schema keys. Apply field initializers before `on_start()`. The slot belongs to one incarnation. A carrier, actor reference or shared code image must never hold this slot. Keep persistent values in the [actor state block](../decisions/2027-01-01-actor-state-block.md) and access them through `handle_state`.

For a restartable child, the authorized supervisor retains a **separate immutable input snapshot** in its child specification and accounts for it until retirement. Recheck policy, resource limits and the same supervisor's authority on each admission. Reject replay of unique resources without an explicit fresh-resource provider.

### Ordinary restart

Follow [chapter 18](../spec/18-runtime-guarantees.md#restarting-a-failed-actor). A new incarnation has fresh memory. It runs initialization from the original inputs through a fresh slot, then restores the last committed state **before** READY or DATA. The caller may already be gone. Its expressions never run again. An implementation may elide pure initialization work only when all observable behavior, failure checks and accounting are preserved.

For example, a counter starts at 40 and commits a change of +4. Its next message fails. After recovery, +2 produces **46**. A separately spawned counter seeded with 40 would produce **42** on its first +2. A failed step cannot contribute a partial write to either result.

Initialization failure fails READY and prevents DATA. Cancelling a READY observer alone cannot cancel the child. The public reference follows the logical instance across restarts, while acknowledgments and permits remain bound to the issuing incarnation. Preserve [lifecycle semantics](actor-spawn-ready-pipe-lifecycle-v1.md) and [generation isolation](actor-failure-supervision-v1.md).

The [integer fixtures](../conformance/actor-init/README.md) exercise initialization independently of supervisor selection. Their plain spawns isolate the startup behavior. A run of those examples alone supplies no evidence for the separate supervision requirement.

## NUMA locality (proposed extension)

The [actor NUMA placement v1 amendment](actor-numa-placement-v1.md) proposes an optional typed `schedule.numa` key, retaining all existing spawn options, effects, resource admission, and lifecycle rules. No backend support is implied. `using` remains a separate scoped-resource mechanism.

### Explicit actor configuration (experimental extension)

The extension adds an optional actor declaration such as
`config { int step; String label; bool trace; }`. These fields are required,
immutable values in the child's own environment. A handler and its startup
hook may read `self.config.step`. No other actor can read this record through
an ActorRef. The fields remain available after `self.take_init()`.

```atto
val child = spawn Worker() with {
  inherit { label; }
  config { step = 2; trace = true; }
  init { seed = 40; }
};
```

Each key must be supplied exactly once. An inherited key copies the same
name and type from the spawning actor's declared config. A routine with no
actor has no parent config. Copying a parent variable requires an explicit
expression. No wildcards, ambient environment, implicit propagation, or
fallback to a grandparent are admitted. Explicit and inherited entries for
the same key conflict. Config and one-shot inputs have separate namespaces.

Evaluate expressions once in written order before publishing a reference.
A replacement receives the original snapshot. Repeated reads cannot consume
the config or observe changes in another actor. Mutable data belongs in
sealed state, whose committed value is restored after startup on restart.

The Java preview accepts int, bool and String config values. Integers and
booleans use one word each. A String uses a length word and one word per
four UTF-16 code units, rounded up. The combined snapshot has a 256-word
limit including the integer init fields. The JS preview accepts explicit
integer config only. Hosts without this extension must reject unsupported
sections. The integer init profile above remains separately testable.
