# NonStop reference oracle hardening audit v1

Status: corrective review for the bounded NonStop reference oracle. The exact source revision listed below executed successfully in an alternate-organization mirror. This remains finite model evidence, not implementation refinement or a consensus theorem.

## Corrections applied to the bounded reference model

1. **Separate Raft term from actor ownership epoch.** Election/commit certificates use the Raft term. Sink fencing uses a distinct monotonically increasing ownership epoch.
2. **Voter and candidate membership.** Vote journals reject non-members, candidates outside the fixed cluster, malformed terms and invalid persisted/fresh flags.
3. **Replica certificate validation.** Commit acknowledgements reject malformed records and non-member replicas before quorum counting.
4. **Joint configuration validation.** Old and new membership sets reject empty, malformed and duplicate member identifiers. Acknowledgements must have valid shape.
5. **Full deduplication scope.** Effect identity includes tenant, cluster, namespace, logical actor, incarnation and command ID. Payload digest conflicts are explicit.
6. **Untrusted command and ledger types.** Reject arrays/primitives as command records and require an actual Map as the abstract dedup ledger.
7. **Commit acknowledgements bind one committed prefix.** Commit and joint-quorum predicates require the requested Raft term and caller-pinned prefix digest at/above the target index. Different prefixes cannot combine into a quorum.
8. **Recovery rejects impossible term regression and foreign replicas.** The bounded committed-log reference checks nondecreasing terms and member-only durable-replica certificates.
9. **Command identity binds payload bytes.** The reference recomputes SHA-256 over UTF-8 payload bytes before deduplication; changed bytes with an old hash are rejected, and correctly rehashed changed payload under the same scoped command ID conflicts.

## Exact-head alternate-organization execution

- Source repo: `atto-lang/atto-formal-verification`
- Source head: `0b9c9d1c548fcd8daf8efc9ff5b8e9b9fc1f0447`
- Source file set: workflow, three proposal/audit files and the Node model.
- All five source Git blob SHAs were checked in `ores-uni-threads-test/atto-ci` before executing Node.
- Mirror workflow: [run #47726465282](https://github.com/ores-uni-threads-test/atto-ci/actions/runs/47726465282)
- Runner ID: `1000001148`
- Result: **PASS, 340 finite checks**, including 11 negative/mutation witnesses:
  - 216 election cases
  - 27 competing-leader journal cases
  - 16 joint-membership quorum cases
  - 5 committed-prefix recovery cases
  - 48 commit-certificate cases
  - 20 ownership-fence cases
  - 8 effect/dedup cases

The source repository's own workflow run #47725500014 was queued with no completed source-runner steps at last inspection. It remains `NOT_EXECUTED`; the mirror is portable execution evidence for exact source blobs, not a claim that source-org CI ran.

## Evidence boundary

Even a passing finite oracle does not implement Raft, durable vote persistence, joint-consensus transition execution, network messaging, replicated log repair, crash-consistent storage or transactional external sinks. It does not prove log matching across independently stored replica contents, atomic database transactions, unbounded safety or liveness. The model assumes the supplied prefix digest is authenticated by a real transport/storage boundary; that binding needs separate protocol and integration proof. Concurrent fence advancement and effect settlement require a linearizable sink model; the synchronous JavaScript reference does not model concurrency.

No TLC, SMT solver, compiler guest, storage provider, cross-backend runtime or distributed fault-injection proof is claimed. Production support remains unestablished.

## Required follow-up implementation and proof work

- Crash/restart between persisting a vote and replying to a vote request.
- Log matching, conflicting suffix truncation and commit-index monotonicity under reordered messages.
- Joint-consensus transition crashes at every old/new quorum boundary.
- Atomic fence advancement concurrent with effect settlement.
- Dedup durability across snapshot restore and compaction.
- Correct same-term, same-index-prefix joint quorum accepted; wrong prefix digest rejected.
- Acks at higher indexes count only when carrying the authenticated digest for the requested committed prefix.
- Crash around append, commit-index advancement, reply and outbox settlement.
- Independent formal model of authenticated configuration/replica membership and prefix-digest provenance.

Keep implementation and model claims separate. Future backend results must report passed, failed, unsupported or not_executed on exact source heads. Zero-step/no-runner CI is not a pass.
