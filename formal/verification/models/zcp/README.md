# ZCP region and lifetime proof obligations

DRAFT / NOT_EXECUTED. Companion atto-spec #962, platform-conformance #2406. No machine-checked proof claimed.

Represent a loan by allocation identity, generation, half-open interval, access mode, owner and retirement token. Validate 0 <= start <= end <= allocation size with checked arithmetic. Two nonempty intervals overlap iff a.start < b.end and b.start < a.end. Conflicting live loans cannot overlap when either is exclusive. A generation cannot be reclaimed or reused while any live loan or outstanding operation references it. CancelRequested does not imply Retired. Completion or acknowledged retirement must be authenticated to the operation generation. Pinning prevents relocation until all address-retaining operations retire.

Proof obligations: admission preserves disjointness; split preserves bounds and consumes parent authority; cancellation preserves liveness of loans; retirement is idempotent; reclamation requires no outstanding references; stale completions cannot retire newer generations; actor transfer preserves ownership; TenantVM capability boundaries remain independent. Model single-thread and concurrent schedules, partial I/O and failure. Conditional liveness requires eventual completion or a safe retirement protocol, not merely a timeout.

Related formal PR #2 GPU completion/migration: reconcile exact diff before promotion. AI attribution: OpenAI GPT-6.2 Sol.
