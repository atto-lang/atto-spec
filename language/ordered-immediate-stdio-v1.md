# Ordered immediate stdio admission

Proposed extension of [stdio endpoints](stdio-channel-endpoints-v1.md). Builds on #750, #751 and #768. Keeps the supervised channel operations of #813 separate. This proposal does not establish backend support.

## Surface and effect rules

```atto
stdio.println("A");
let admitted = nb stdio.println("B");
stdio.println("C");
```

The middle statement illustrates binding only. The caller must inspect the checked result before leaving scope. Ordinary buffered stdout and stderr retain implicit capacity parking. Their callers require resumable frames where reachable, without a new keyword, inferred permission for explicit suspension, or module defaults.

Bare `nb` selects a statically registered immediate operation. Initially admit only canonical stdio print and println operations after capability and symbol resolution. Preserve existing identifier uses and parse `nb!` separately. Never lower through a Future, a spawned task, an ordinary write fallback or an implicit retry. The existing channel try operation retains its own payload recovery rules.

The proposed outcome is a checked result with Accepted and WouldBlock success variants and the endpoint's typed errors. A pressure miss is a final answer to this attempt. Accepted transfers the complete encoded record to the service. Physical output can still fail. For bare nb stdio print and println in statement position, the caller explicitly opts into best-effort admission. The statement has type void. Other checked operations retain their own discard rules. Never insert loss reports into program data.

## Result use

```atto
nb stdio.println("B");
```

Emit a void operation with no guest result slot, Future, receipt, waiter or per-call task. Preserve argument evaluation, formatting, permission checks and one ordered admission attempt. Count acceptance, pressure misses and terminal failures at the endpoint. A dropped attempt never retries. The host still observes internal status for accounting. Accepted payload storage remains necessary.

A captured expression retains the checked immediate admission type even if its binding is unused. Validate obligations before dead-code elimination. A successful attempt for "B" plus LF admits two UTF-8 bytes. Only the sink can confirm physical bytes written. Neither form waits for physical completion. A future reporting bytes written would require a separate completion contract.

## Compiler checks

Build a synthetic expression root with the selected primitive, receiver, arguments, conversions, formatting calls, callbacks and cleanup edges. Evaluate operands once in language order. Preserve ordinary operational effects and endpoint authority. A pressure miss does not roll back argument side effects. An unrelated parking call in the enclosing function does not disqualify the site.

| Condition | Diagnostic |
| --- | --- |
| Missing immediate operation | E_NONBLOCKING_VARIANT_UNAVAILABLE |
| Unresolved target or missing blocking summary | E_NONBLOCKING_EXPRESSION_UNRESOLVED |
| Physical blocking reachable | E_NONBLOCKING_EXPRESSION_MAY_BLOCK |
| Explicit suspension reachable | E_NONBLOCKING_EXPRESSION_MAY_SUSPEND |
| Cooperative parking reachable | E_NONBLOCKING_EXPRESSION_MAY_PARK |

Propagate facts through recursive components and imported summaries. Invalidate dependent checks when a summary changes. Unknown or over-budget analysis fails closed. No permission to park with an unsafe loan. Nonparking imposes no constant CPU time guarantee.

## Owner and sink

1. Authenticate the live generation and current physical carrier. Reject calls from a frame with an outstanding waiter.
2. Encode one bounded record including the final LF for println. Reject oversize records even on an empty descriptor. Do not retain borrowed guest bytes.
3. On the serialized owner lane, use the same FIFO, record and byte credits as ordinary writes. A pending older writer or insufficient credits returns WouldBlock without a ticket, ID, retry or waiting slot. Count pressure separately from terminal errors. Never let a small immediate write bypass a larger waiter.
4. Append accepted records once in admission order. Retain credits through physical retirement, including short writes. Retry only the unwritten suffix at the sink. An independent reactor or bounded I/O pool drives progress even with one scheduler worker.
5. Flush covers the prior accepted prefix, excludes rejected attempts and observes sticky sink failure. Shutdown seals admission and drains within its deadline. Keep independent endpoints independent. Do not infer ordering between simultaneous producers before admission.

## Required implementation evidence

| Case | Expected observation |
| --- | --- |
| A ordinary, B immediate, C ordinary | ABC when B fits, AC when B misses, each line terminated exactly once |
| Five bytes, active A plus LF, pending BBB plus LF, repeated C plus LF | All C attempts miss until the older waiter is admitted and enough credits return |
| Revoked generation or stale carrier | No admission or mutation of authorized counters |
| Three-byte limit | é plus LF fits, € plus LF is oversize |
| Parking formatter through mutual recursion | Compile-time rejection even on an empty stream |
| Saturated stdout and independent stderr | Peer task and stderr make progress on one worker |
| Partial sink write followed by failure | No duplicate prefix, failed flush and observable failed shutdown |

Report host checks separately from compiled guest runs. Mailbox extension requires ownership-preserving rejection and an explicit supervision contract before enabling that target.
