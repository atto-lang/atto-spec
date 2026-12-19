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
