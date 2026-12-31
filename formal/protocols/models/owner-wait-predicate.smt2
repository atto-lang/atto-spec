; MODEL_ONLY: one owner in a wait episode; no dequeue/active callback.
; Atomic mutex check+park, producer state mutation under same mutex, then
; eventual notify. debt means a relevant producer notification is pending.
; No OS fairness, physical I/O, or source-code refinement theorem.
(set-logic QF_LIA)
(declare-const q Int)
(declare-const live Int)
(declare-const sealed Bool)
(declare-const parked Bool)
(declare-const debt Bool)
(declare-const op Int)
(define-fun ready ((x Int) (l Int) (s Bool)) Bool (or (> x 0) (and s (= l 0))))
(define-fun domain ((x Int) (l Int)) Bool (and (<= 0 x) (<= x l)))
(define-fun inv ((x Int) (l Int) (s Bool) (p Bool) (d Bool)) Bool
  (and (domain x l) (=> (and p (ready x l s)) d)))
; 0 check+park, 1 complete, 2 cancel reservation, 3 seal, 4 notify,
; 5 spurious wake, 6 timeout, 7 reserve. Notification is deferred.
(define-fun legal () Bool
 (or (and (= op 0) (not parked) (not (ready q live sealed)))
     (and (or (= op 1) (= op 2)) (> live q))
     (= op 3) (and (= op 4) debt)
     (and (or (= op 5) (= op 6)) parked)
     (and (= op 7) (not sealed))))
(define-fun qn () Int (ite (= op 1) (+ q 1) q))
(define-fun ln () Int (ite (= op 2) (- live 1) (ite (= op 7) (+ live 1) live)))
(define-fun sn () Bool (or sealed (= op 3)))
(define-fun pn () Bool (ite (= op 0) true (ite (or (= op 4) (= op 5) (= op 6)) false parked)))
(define-fun dn () Bool (ite (= op 4) false (or debt (and parked (or (= op 1) (= op 2) (= op 3))))))
; 1 initial state invariant
(push) (assert (= q 0)) (assert (= live 0)) (assert (not sealed)) (assert (not parked)) (assert (not debt)) (assert (not (inv q live sealed parked debt))) (check-sat) (pop)
(assert (inv q live sealed parked debt))
; 2 inductive invariant
(push) (assert legal) (assert (not (inv qn ln sn pn dn))) (check-sat) (pop)
; 3 cannot register waiter against already-true predicate
(push) (assert legal) (assert (= op 0)) (assert (ready q live sealed)) (check-sat) (pop)
; 4 readiness publication while parked creates notification debt
(push) (assert legal) (assert parked) (assert (not (ready q live sealed))) (assert (ready qn ln sn)) (assert (not dn)) (check-sat) (pop)
; 5 settling the relevant notify makes waiter runnable for recheck
(push) (assert legal) (assert (= op 4)) (assert pn) (check-sat) (pop)
; 6 no quiescent lost wake in inductive state
(push) (assert parked) (assert (ready q live sealed)) (assert (not debt)) (check-sat) (pop)
; 7 seal is monotonic
(push) (assert legal) (assert sealed) (assert (not sn)) (check-sat) (pop)
; 8 producer-side transition cannot make an already-ready predicate false
(push) (assert legal) (assert (or (= op 1) (= op 2) (= op 3) (= op 7))) (assert (ready q live sealed)) (assert (not (ready qn ln sn))) (check-sat) (pop)
; Witnesses: completion after park; final cancellation after seal; seal empty;
; notification delivery; spurious wake before predicate is true.
(push) (assert legal) (assert (= op 1)) (assert parked) (assert (= q 0)) (assert (not debt)) (assert (ready qn ln sn)) (assert dn) (check-sat) (pop)
(push) (assert legal) (assert (= op 2)) (assert parked) (assert sealed) (assert (= live 1)) (assert (= q 0)) (assert (ready qn ln sn)) (assert dn) (check-sat) (pop)
(push) (assert legal) (assert (= op 3)) (assert parked) (assert (not sealed)) (assert (= live 0)) (assert (ready qn ln sn)) (assert dn) (check-sat) (pop)
(push) (assert legal) (assert (= op 4)) (assert parked) (assert (ready q live sealed)) (assert (not pn)) (check-sat) (pop)
(push) (assert legal) (assert (= op 5)) (assert (not (ready q live sealed))) (assert (not pn)) (check-sat) (pop)
; Negative controls: split stale check/park; missing producer notification;
; notify that clears debt but does not wake the parked owner.
(push) (assert (not parked)) (assert (ready q live sealed)) (assert (not debt)) (assert (not (inv q live sealed true false))) (check-sat) (pop)
(push) (assert legal) (assert (= op 1)) (assert parked) (assert (= q 0)) (assert (not debt)) (assert (not (inv qn ln sn pn debt))) (check-sat) (pop)
(push) (assert legal) (assert (= op 4)) (assert parked) (assert (ready q live sealed)) (assert (not (inv qn ln sn parked false))) (check-sat) (pop)
