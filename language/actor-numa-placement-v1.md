# Actor NUMA placement v1

Status: user-approved direction (NUMA and with/using notation), proposed detailed contract; NOT_EXECUTED on every guest backend. Extends [grouped spawn options](actor-spawn-options-v1.md), [scheduling policy](actor-scheduling-policy-v1.md), [scheduler domains](actor-scheduler-domains-v1.md) and [scoped using](type-tests-casts-and-using-v1.md). No new reserved word or alternative scheduler.

## Surface and typing

```atto
const ActorRef worker = await spawn Worker() with {
    schedule {
        max_parallelism = 8;
        affinity = sticky;
        numa = Numa.preferred(0);
    }
    resources {
        heap_size = 64 * 1024 * 1024;
        mailbox_capacity = 4096;
    }
};
```

Add one optional closed schedule key, numa, with a nominal immutable NumaPlacement policy: Numa.auto() (default), Numa.local() (snapshot of caller's eligible home locality at admission, soft), Numa.preferred(node), Numa.strict(node), Numa.colocate(actor_ref) (soft home-node snapshot of an authorized live actor). Node identifiers are checked nonnegative integers scoped to the authorized topology snapshot, not global authority. Unknown syntax, wrong types, duplicates, invalid node identifiers and stale/foreign colocate handles are rejected. Evaluate once in source order, use existing spawn effect and typed admission/failure channels; no new public Error ABI claimed. Strict means both execution and supported private heap placement within one authorized physical node, not one carrier. Preferred/local/colocate may spill only inside the authorized execution domain; bare spawn remains compatible. A single node, unavailable topology, browser or logical simulation must not pretend to satisfy physical strict placement. Soft unsupported policies may fall back to ordinary authorized scheduling, with effective policy reported; malformed or unauthorized input never becomes a fallback. Unsupported syntax/lowering rejects before artifact publication; an already implemented portable soft policy may degrade explicitly at runtime.

`using` remains scoped resource acquisition/cleanup. A future explicit allocation-region API could use `using Numa.memory_scope(Numa.preferred(1)) as region { ... }`; that spelling is illustrative and deferred, not an ambient thread memory policy or spawn alias. It must be suspension-safe, ownership-checked and exactly-once cleaned up before separate admission. No mutation of existing actor state via with.

## Topology and admission

Use host-validated, generation-tagged CPU/memory topology intersected with process affinity, cpuset CPU/memory restrictions, tenant grants, healthy worker inventory, runtime budgets and execution class. NUMA identifiers never confer authority. A topology snapshot is consistent or rejected; unknown locality remains unknown. Single-node hosts may satisfy strict only with verified eligible physical node and enforceable CPU AND allocation policy. Even under a soft policy, deny admission when there is no authorized memory node or no eligible authorized CPU. Runtime admission validates both before reserving and publishing an actor; rollback all charges and owned startup values according to existing spawn lifecycle. Strict policy denial/unavailable capability fails closed; a preferred node outside the granted set denies, even for a soft policy. A node merely offline or temporarily without capacity may fall back for soft policy if still authorized. No unbounded retries, no implicit threads-per-node, and no cross-tenant pointer or carrier transfers. Topology exposure is capability-filtered.

Use node subqueues and node-local pools/arenas within each existing authorized scheduler pool, preserving the global carrier cap and single-threaded mode. Local-first work stealing with age-bounded rotating remote opportunities is a target, not a promise of unconditional liveness. Preserve concurrent-default actors, serial receive gate, per-invocation stacks, effective max_parallelism, pinned/dedicated worker rules, CONTROL reservations and independent I/O progress. Reject incompatible placement and affinity instead of relaxing either strict constraint. No actor becomes a dedicated thread by choosing a node. First-touch or allocator hints alone do not certify strict memory placement; verify effective OS policy and eligible pages under the declared physical placement scope (actor-private runtime-controlled heap/arena allocations, not arbitrary JVM/CLR metadata, shared memory or foreign pages). Inability to enforce that scope rejects strict. Existing memory may remain remote under soft placement; no transparent copying of live graphs or unmanaged handles. Interleaved allocation is deferred: it is a memory policy distinct from actor execution placement.

## Reconfiguration and lifetime

Fence topology and carrier generations on every new execution lease. On loss of a strict node or enforcement ability, stop new DATA leases, use existing CONTROL/failure/retirement machinery, and do not run guest on a different node under the strict contract. Existing running bounded segments reach safe retirement; no claim of instant preemption or OS guarantees outside runtime control. Soft placements may reselect within authority. v1 may keep actor home stable and dispatch remote eligible carriers; moving existing heap pages or actor home dynamically is deferred until a quiescent, generation-fenced protocol proves safe ownership, no outstanding loans/FFI pins/critical sections and atomic resource accounting. Never duplicate execution permits or invalidate suspended stack references. Preserve admitted message ordering, supervisor delivery, and existing failure semantics. No new exactly-once message delivery guarantee.

## Verification and backend parity

Required targets: Java/JVM and Graal native, LLVM, Forge, Rust, Cranelift, .NET NativeAOT, Wasm and JS (host-dependent), HDL (separate target-specific locality mapping, physical NUMA unsupported unless proven). Each reports syntax, typed lowering, actual execution and effective placement independently. Test simulated multi-node topology independently of physical qualification. The simulation cannot certify strict physical placement. Required cases: bare default; preferred and local; strict eligible; strict denied; unsupported physical capability; unauthorized preferred; stale topology; no eligible worker; memory node disallowed; independent worker and memory policies; duplicate key; wrong type; unknown key; stale/foreign colocate; serial cap; pinned conflict; single-thread mode; node loss during execution; rollback; soft fallback telemetry; remote stealing fairness; CONTROL under saturation; no cross-domain migration; FFI/loan pinning; stable memory on soft remote execution. Add exact guest fixture IDs in atto-platform-conformance before certification. Hardware gate requires real multi-node host, cpuset restrictions, worker CPU and page placement observations, p99 latency and remote access baseline; no fixed performance claim. All guest results NOT_EXECUTED at proposal time.

Existing work: Java #981 (locality ranked stealing, complementary), #2002 and Rust #714 (grouped spawn parser fail-closed), atto-spec #207 (deterministic scheduling oracle); extend these rather than duplicate them. Historical Oreslang Java #1486 is provenance for #981; #1773 is related locality infrastructure requiring reconciliation before implementation. Existing HPC/HFT hold is not lifted. This amendment does not merge or modify those PRs.

## Reference evidence and traceability

The [26-case qualification registry](../conformance/actor-numa-placement-v1.json) names obligations for ten execution profiles, all NOT_EXECUTED. These are case definitions, not compiled fixture files. The [source-free bounded explorer](../formal/check-actor-numa-placement-v1.mjs) was evaluated from blob `a8231a59bc0fa33cce05a09fbdd4c3226e330186`: 768 admission combinations, 978 reachable states across four configurations, 3,231 edges and two deliberately injected protocol faults detected. Run independently with `node formal/check-actor-numa-placement-v1.mjs`. Its bounds are two nodes, one actor, two workers and topology epoch 0..2; it abstracts physical retirement and does not establish fairness, actual page residency, mailbox behavior, cleanup, or compiler correctness. Exact-head Actions and physical multi-node testing remain unverified.
