# Strict-majority quorum intersection: arithmetic lemma and SMT checks

## Arithmetic lemma

Let a configured voter set have cardinality $N$. A strict-majority quorum has at least $\lfloor N/2\rfloor+1$ members. For any two such quorums $Q_1$ and $Q_2$:

\[
|Q_1\cap Q_2| \ge |Q_1|+|Q_2|-N
\ge 2(\lfloor N/2\rfloor+1)-N > 0.
\]

Therefore any two strict-majority quorums over the same fixed membership intersect. This is a counting lemma; it is not by itself the Raft election/commit safety proof. Real protocol safety additionally depends on persisted one-vote-per-term, log freshness, entry terms, configuration history and the exact commit rule.

## Executable SMT checks

`models/quorum_intersection_smt_v1.py` encodes two candidate quorum sets as Boolean membership vectors and asks Z3 whether both can be strict majorities while disjoint.

- Cluster sizes 1 through 12: all 12 disjoint-majority queries must be UNSAT.
- Negative control: replace strict majority with $\lfloor N/2\rfloor$. For sizes 2 through 12, Z3 must find a SAT disjoint-quorum witness.
- The script verifies returned witness cardinalities and disjointness, rather than merely checking SAT.

The negative control ensures the executable specification catches the classic off-by-one quorum defect.

## Limits

The solver checks finite encodings of the cardinality lemma. The algebraic inequality above is the general argument for arbitrary finite $N$. Neither proves Raft implementation correctness, durable vote persistence, network behavior, joint-consensus transition refinement, storage atomicity, linearizability or unbounded liveness. Those require separate transition-system and implementation proofs.

## Integration

The model complements the merged [atto-formal-verification #3](https://github.com/atto-lang/atto-formal-verification/pull/3) reference oracle, which exercises election/commit certificate predicates, joint-membership rules, committed-prefix recovery, ownership fencing and command deduplication. Do not treat either artifact as a production consensus implementation.
