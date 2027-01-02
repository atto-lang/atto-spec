; One account pair and one distinguished operation. Serial storage order,
; unbounded integer arithmetic, successful commit publishes balances and
; receipt together. Handoff never reuses epochs. The sender can lose any ACK.
; Expected answers: sat, unsat, unsat, unsat, unsat, sat, sat.
(set-logic QF_LIA)
(declare-const debit Int)
(declare-const credit Int)
(declare-const amount Int)
(declare-const requestEpoch Int)
(declare-const currentEpoch Int)
(declare-const prior Bool)
(declare-const crashBeforeCommit Bool)
(assert (and (>= debit 0) (>= credit 0) (= (+ debit credit) 1000)))
(assert (and (> amount 0) (> requestEpoch 0) (>= currentEpoch requestEpoch)))
(define-fun eligible ((balance Int) (epoch Int) (seen Bool)) Bool
  (and (= epoch currentEpoch) (not seen) (<= amount balance)))
(define-fun publish () Bool
  (and (eligible debit requestEpoch prior) (not crashBeforeCommit)))
(define-fun delta () Int (ite publish amount 0))
(define-fun left () Int (- debit delta))
(define-fun right () Int (+ credit delta))
(define-fun recorded () Bool (or prior publish))
; Positive control: a fresh commit exists.
(push)
(assert publish)
(check-sat)
(pop)
; Invariant preservation under one arbitrary serialized step.
(push)
(assert (or (< left 0) (< right 0) (distinct (+ left right) 1000)))
(check-sat)
(pop)
; A stale owner, rolled-back attempt or duplicate changes no state.
(push)
(assert (or (< requestEpoch currentEpoch) crashBeforeCommit prior))
(assert (or (distinct left debit) (distinct right credit) (distinct prior recorded)))
(check-sat)
(pop)
; Retry with refreshed epoch after a lost ACK cannot publish again.
(push)
(assert publish)
(assert (eligible left currentEpoch recorded))
(check-sat)
(pop)
; Precommit interruption leaves the operation eligible if funds remain.
(push)
(assert (and crashBeforeCommit (not prior) (<= amount debit)))
(assert (not (eligible left currentEpoch recorded)))
(check-sat)
(pop)
; Mutation: omit the commit fence and a stale write becomes possible.
(push)
(assert (< requestEpoch currentEpoch))
(assert (and (not prior) (<= amount debit) (not crashBeforeCommit)))
(check-sat)
(pop)
; Mutation: lose the receipt after publication and permit a second debit.
(push)
(assert publish)
(assert (eligible left currentEpoch prior))
(check-sat)
(pop)
