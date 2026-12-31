; One live Rust HTTP actor, src/http_actor.rs at 11248119.
; Count tokens in transit to ReadyQueue, in it, held by the carrier
; before pop, or held through finish_turn after a pop or failed lease.
; Each enqueue and finish decision is one mailbox mutex operation.
; Excludes shutdown, failed posting, retirement and scheduling fairness.
; z3 verification/mailbox_wakeup.smt2 expects unsat unsat sat sat.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const q Int)
(declare-const posting Int)
(declare-const ready Int)
(declare-const carrier Int)
(declare-const finishing Int)
(declare-const scheduled Bool)
(define-fun inv ((n Int) (p Int) (r Int) (c Int) (f Int) (s Bool)) Bool
  (and (<= 0 n cap) (>= p 0) (>= r 0) (>= c 0) (>= f 0)
       (= (+ p r c f) (ite s 1 0))
       (=> (> n 0) s)
       (=> (= n 0) (= (+ p r c) 0))))
(assert (> cap 0))
(push)
(assert (not (inv 0 0 0 0 0 false)))
(check-sat)
(pop)
(assert (inv q posting ready carrier finishing scheduled))
(push)
; Counterexample to induction over all enabled non-stuttering transitions.
(assert (not (and
  (=> (< q cap)
      (inv (+ q 1) (+ posting (ite scheduled 0 1)) ready carrier finishing true))
  (=> (> posting 0)
      (inv q (- posting 1) (+ ready 1) carrier finishing scheduled))
  (=> (> ready 0)
      (inv q posting (- ready 1) (+ carrier 1) finishing scheduled))
  (=> (> carrier 0)
      (and (inv (- q 1) posting ready (- carrier 1) (+ finishing 1) scheduled)
           (inv q posting ready (- carrier 1) (+ finishing 1) scheduled)))
  (=> (> finishing 0)
      (inv q (+ posting (ite (> q 0) 1 0)) ready carrier (- finishing 1) (> q 0))))))
(check-sat)
(pop)
; Mutant: drop the retry on a busy lease.
(push)
(assert (and (= finishing 1) (> q 0) (not (inv q 0 0 0 0 false))))
(check-sat)
(pop)
; Mutant: producer emits a duplicate token during an active turn.
(push)
(assert (and (= carrier 1) (< q cap) (not (inv (+ q 1) 1 0 1 0 true))))
(check-sat)
(pop)
