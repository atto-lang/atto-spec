# Candidate tail-call and collection optimization contracts

Non-normative; tracks #913 and #903. Reconcile existing recursion, ownership and persistent collection clauses before adoption.

A guaranteed tail call must preserve evaluation order, resource cleanup and bounded stack across the specified call graph. Unsupported targets must report their limitation rather than silently claim a guarantee. Tail-modulo-constructor may reuse a partially initialized destination only when initialization order, failure cleanup and observable effects remain equivalent. Persistent collection reuse requires uniqueness, no conflicting loans, and unchanged observable identity and value semantics.

Semantic controls: mutual tail recursion with bounded stack; non-tail recursion rejected under a guaranteed-tail contract; constructor failure cleans initialized fields exactly once; aliased persistent collection retains its old value. Compare optimized and baseline execution and record allocation and stack evidence separately.

Open decisions: guarantee scope across ABI boundaries, cleanup ordering, eligible constructors, diagnostic contracts. No proposed keyword or grammar change. NOT_EXECUTED.