# Par-inspired verified actor sessions (research RFC)

Status: DRAFT / NOT_EXECUTED. Extends, does not replace, [actor protocol typestate](../language/actor-protocol-typestate-v1.md), spec #203 and tracking issues #271 and #541. Inspiration: [Par](https://par.run/), [Propositions as Sessions](https://homepages.inf.ed.ac.uk/wadler/papers/propositions-as-sessions/propositions-as-sessions.pdf), and [Mailbox Types for Unordered Interactions](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ECOOP.2018.15). No imported implementation.

## Owner-directed surface
Use the declaration header before `as`, not a competing process calculus:
```atto
define protocol FileSession
    sends OpenFile
    receives OpenResult
as
    initial Unopened
    state Unopened as
        on OpenFile -> Opened replies OpenResult
    end
    terminal state Opened
end
```
Header spelling is owner-directed; body above is an illustrative minimal one-step client contract, pending reconciliation with existing actor-centric on/replies rules. For this RFC the header is from the declared endpoint's perspective: outgoing request, incoming reply. Existing actor `implements` sees the checked complementary direction. Do not reverse existing actor-centric declarations by inference. Resolve role/perspective explicitly at binding; headerless existing syntax retains existing meaning. Additional header entries, branching, stream cardinality, recursive sessions and role binding spelling remain review decisions. Header describes the permitted nominal message inventory, not chronological order; the body defines transitions. Header/body mismatch and ambiguous direction are errors. For a real file workflow add Read/Close messages and a Closed terminal, rather than interpreting Opened as a closed file.

## Semantics and parameters
- Keep ordinary actors, `ActorRef`, typed sends/receives and sealed state. Session endpoints refine affine ProtocolHandle, with a distinct optional strict completion obligation (resolve, cancel or transfer on all exits); no copy/share/forged cast or raw ref authority.
- Derive binary duality from a normalized protocol graph (send/receive, select/offer, end); require involution and matched nominal payload/cardinality. Do not conflate mailbox admission with protocol commit. Successor is minted only once after correlated commit/reply or drained normal EOF; failure/cancel/restart never recreates old authority. Exactly-once local completion is not exactly-once distributed delivery.
- CFG tracks possible state set and linear obligation; joins require all alternatives safe, `select` consumes only chosen authority and retains/cancels other obligations. Preserve throw/raise/panic, priority CONTROL, generation fencing and separate sealed state correspondence. Scope failure must resolve pending completion even if actor cannot catch panic.
- Pilot parameters: binary, finite nonrecursive graph, at most one in-flight transition per endpoint, explicit queue capacity and checked resource budgets; no global fairness assumption. Unbounded progress or multiparty deadlock freedom is not implied. Later guarded recursion, session delegation and mailbox-type analysis require separate proofs; dynamic actor topologies get conservative unknown results.

## Acceptance targets
P01 parse/format header round trip and legacy headerless positive; P02 wrong-direction and undeclared nominal message diagnostic; P03 mismatched dual/cardinality; P04 successful one-step transition returns exactly one successor; P05 before-open/read-after-close rejection in extended fixture; P06 double use, share and escaping loan rejected; P07 branch join of incompatible states; P08 select cancellation preserves loser endpoint; P09 admission without commit cannot mint successor; P10 stale generation after restart; P11 stream EOF versus failure; P12 unresolved completion on normal exit; P13 panic supervisor CONTROL plus terminal abort; P14 bounded wait cycle reported without universal deadlock claim. Negative semantic fixtures must parse paired positives and emit no guest artifact.

## Engineering sequence
Reconcile #541 and #271; choose header perspective/role syntax before ratification. Extend existing protocol model and typed HIR/MIR instead of separate protocol compiler; formatter round-trip; shared oracle; Java/Rust/LLVM first guest slice; then remaining applicable profiles with differential trace equivalence. Model-check duality, linear conservation and terminal uniqueness; state bounds and fairness. All profiles NOT_EXECUTED. No compiler implementation or proof asserted.
