# Ready policy alias and rate refinement obligations

Status: TARGET; host bounded exploration is not compiler/runtime certification.

Let D be an immutable descriptor after resolving the sealed intrinsic schema,
formal identities, constant values, units and defaults. Alias expansion is
finite (bounded depth and cycle rejection). Induct on the number of alias
edges: an inline descriptor is the base case; an alias edge changes only
provenance, and delegates to the same normalization operation. Thus aliases
and inline forms with equal resolved formals produce equal D. Given equal D,
initial independent state and equal input/clock/arbitration traces, induction
over commit transitions gives equal observable policy behavior. This
argument assumes correct frontend resolution and runtime refinement; it
does not prove either implementation.

For a burst bucket with period P, rate R and capacity K=B*P, let credit c
satisfy 0 <= c <= K. At monotonic time t, delta=t-last >=0. Compute
a=min(K,c+R*delta). If a>=P and all other eligibility checks pass, commit
c'=a-P. Then 0<=c'<=K. A losing or cancelled attempt leaves c,last and
history unchanged. Time elapse can be represented lazily because saturation
and nonnegative addition compose under min(K,...). Overflow-safe refinement:
if delta >= ceil((K-c)/R), a=K; otherwise R*delta < K-c and the product
and sum fit the representable K. Compute ceil(x/R) as x/R plus a checked
one when x mod R is nonzero, never (x+R-1)/R.

For any interval [u,v], the credit present before u is at most K; refill
during the interval contributes at most R*(v-u), and saturation only
discards credit. Each successful commit consumes P. Therefore N*P <=
K + R*(v-u) for commits in the closed interval. Independently, immediately
before a successful commit at t, remove history timestamps <=t-P; require
history length < R. Appending t yields at most R in (t-P,t]. Between
commits this count cannot increase. Combining both checks preserves both
bounds. At an exact boundary several slots can expire simultaneously; a
full burst may then commit immediately if both constraints allow.

Policy eligibility alone is not an ownership transfer or a winner. These
arguments rely on one authoritative commit linearization point shared with
reservation validation, actor generation and cancellation. Two invocations
reading an old snapshot can violate the bound; a real implementation must
serialize/atomically validate and update policy plus channel state, reject
stale versions, and prove physical retirement independently. No liveness,
fairness or concurrent runtime proof is claimed. The BigInt reference oracle
is a bounded check of a mathematical transition system only.
