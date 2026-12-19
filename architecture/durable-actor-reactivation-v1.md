# Define durable actor hibernation and fenced reactivation

Draft design · NOT_EXECUTED

This proposal specializes [the polyglot actor guest contract, section 7](polyglot-actor-guest-contract-v1.md) for Atto Theater. It adds no keywords. Atto Director retains the logical address while Atto Runtime may release the resident heap. Hibernation is opt-in and only available between turns in this profile.

## State transitions

| Transition | Required action | Failure outcome |
| --- | --- | --- |
| Active → draining | Close dispatch under the scheduling barrier. Wait for actual turn exit and cleanup. Keep durable ingress open within quota. | Busy actors defer eviction. Reject volatile arrivals before acknowledgement. |
| Draining → dormant | Stage a bounded state image. In one owner-checked transaction publish its reference, consumed inbox position, timer generations and pending effect intents, then release ownership. | A known rollback allows the still-current owner to reopen. An unknown outcome fences local execution until reconciled. |
| Dormant → restoring | A queued message, due timer or supervisor requests activation. Atomically claim a fresh monotonically increasing epoch with a unique owner. | Losing requests leave work in the durable inbox. Never wrap an exhausted epoch. |
| Restoring → active | Verify tenant, actor, schema, code generation, integrity and decoded bounds. Reauthorize resources and recheck ownership before dispatch. | Quarantine incompatible state and notify the supervisor. Keep work durable. |

## No lost wakeups

Insert each accepted message and mark pending work atomically before acknowledging acceptance. A freeze may never overwrite a concurrent append with its earlier mailbox view. On handoff, compare the committed cursor with the current tail and retain a durable wake request if work remains. A recovery scan must rediscover unconsumed mail and due timers even if notification delivery fails. Deduplicate timer firings by actor, timer ID and generation. Cancellation invalidates the generation atomically before admission, while an already admitted firing follows mailbox rules.

Check the current owner and epoch at every authoritative read, state commit and effect admission. A delayed old owner cannot publish after takeover. External delivery requires stable intent IDs and reconciliation after ambiguous replies. A crashed restoring owner can be replaced only after fencing its epoch.

## Eligibility and retirement

Reject live borrows, native pointers, active invocations, outstanding continuations, locks, callbacks and non-restorable I/O. A stackless suspension alone does not establish quiescence. Use sealed AOT codecs. Charge staging and quarantine to explicit budgets and release memory only after retirement. Host I/O must allow progress in single-threaded guest mode.

## Review traces

Inject a message between staging and handoff, kill the process after commit but before notification, then race two wake attempts. Require one current owner and one committed application of the message. Repeat with a corrupt image and require zero guest turns. Run both traces with one and multiple guest workers.

## Bound memory before admitting work

Extend [chapter 24](../spec/24-aot-zero-gc-controlled-dynamism.md) with an opt-in bounded profile. Preserve the initial 4 GB per-actor heap ceiling. Record exact byte limits in the deployment manifest and allow lower limits. Multiple heaps and external shared storage may exceed one heap's limit. Never reserve the entire ceiling for each actor.

### Construction rules

1. A sealed build emits a resource summary for each reachable allocation, foreign call, mailbox, timer, continuation and spawned task. Require a finite static bound or a fallible operation carrying a linear reservation. Reject unmetered allocators, unchecked size products, escaping scratch borrows, unbounded recursion on a native stack, strong ownership cycles without a bounded region, and adapters without an enforceable maximum. Check indirect calls transitively. An unknown cost cannot silently select the strict profile.
2. Use a noncopyable reservation tagged by scope, generation, size class and resource kind. Check alignment, metadata, rounded capacity and peak overlap before allocating. For every actor, tenant and process, enforce **reserved + live + retiring + retained free capacity ≤ limit** with disjoint buckets. Precharge fixed runtime storage separately inside each limit. Charge unused slab capacity once to its pool and reclassify on reuse. Count physical shared bytes once at their parent and separately limit each participant's references and pinned bytes.
3. Admit all affected counters and a cleanup slot atomically. Compare request to remaining capacity using checked arithmetic. If any dimension fails, leave all counters unchanged and return a bounded failure or backpressure before acknowledging work. Limit blocked producers and their retained buffers too. Reserve independent headroom inside the cap for cancellation, receipt lookup and recovery. Ordinary work cannot borrow it.
4. A successful allocation consumes its reservation. Failure returns it. A move reattributes a unique backing allocation atomically with target admission. On failure the sender keeps ownership. For a copy or resize charge both old and new until retirement. A slice pins the entire backing storage. A remote send budgets the receiver separately and retains the local charge until release.
5. Compile every return, error and cancellation edge to a single cleanup path. A race between completion and cancellation elects one finalizer by generation. Retirement keeps its charge through pending I/O, deferred drops and quarantine. Return credit only after exclusive reuse is safe. A timeout alone never releases a pin.

### No dedicated guest collector thread

Reset bounded turn scratch after destructors and the last borrow. Promote only metered live values into stackless frames at suspension. Use explicit drops or bounded pools for durable mutable state. Drop deep graphs iteratively with prepaid work records. For immutable sharing require acyclic strong ownership or weak back edges with checked generation. A weak reference still costs metadata.

Existing workers spend a fixed work quantum on retirement between turns and before parking. If work remains, schedule a bounded maintenance turn even when user mail stops. Reserve queue capacity at admission and throttle producers above a high watermark until debt falls below a lower one. Stuck native resources remain billed and trigger isolation. A bounded system can refuse service indefinitely when cleanup cannot progress.

Guest accounting alone cannot bound resident memory. A strict process claim additionally needs bounded allocator mappings, thread stacks, code and host heaps, native buffers, file-backed pages and an independently enforced host limit with margin. Report guest tracing, host collection and background threads separately. A no-op allocator without reuse fails sustained churn.

## Recovery across years

[Temporal Continue-As-New](https://docs.temporal.io/develop/python/workflows/continue-as-new) retains logical identity while starting a fresh run history. For Atto, separate actor ID, run ID and fencing epoch. Before reaching history byte, event or replay-time limits, stop new dispatch, settle active handlers and commit a successor manifest with cursors, durable timers, outstanding effect IDs and schema version. Keep new ingress durable during the switch. Replay a pinned reducer version or require an explicit migration. A retry of the switch must find the same successor. Keep audit retention independent of the replay window.

[Cloudflare WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) motivates a separate host connection owner. Budget connection buffers even while the actor sleeps. Store only bounded non-authoritative attachment data, fence old callbacks, and require reconnect when the host cannot preserve the connection. Like [retried alarms](https://developers.cloudflare.com/durable-objects/api/alarms/), a wake can repeat. Deduplicate logical work independently of delivery attempts.

[Orleans idle collection](https://learn.microsoft.com/en-us/dotnet/orleans/host/configuration-guide/activation-collection) motivates separate inactivity and pressure policies. Neither may bypass quiescence. [Erlang binary sharing](https://www.erlang.org/docs/26/efficiency_guide/binaryhandling.html) motivates backing-size accounting. [Rust reference cycles](https://doc.rust-lang.org/stable/book/ch15-06-reference-cycles.html) motivate weak back edges. These are design inputs. No comparative performance result is claimed.
