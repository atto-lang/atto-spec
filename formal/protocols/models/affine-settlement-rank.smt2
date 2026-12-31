; Aggregate linear FIFO settlement, arbitrary finite fixed payload inventory.
; Atomic effective transitions only; no new payloads, no fairness or runtime proof.
(set-logic QF_LIA)
(declare-const N Int)
(declare-const cap Int)
(declare-const u Int)
(declare-const c Int)
(declare-const q Int)
(declare-const r Int)
(declare-const d Int)
(declare-const op Int)
(define-fun inv ((a Int)(b Int)(x Int)(y Int)(z Int)) Bool
  (and (>= N 0) (>= cap 1) (>= a 0) (>= b 0) (>= x 0)
       (>= y 0) (>= z 0) (<= x cap) (= (+ a b x y z) N)))
(define-fun rank ((a Int)(b Int)(x Int)(y Int)) Int (+ (* 3 a) b (* 2 x) y))
; u: uncancelled sender; c: cancelled sender; q: queued; r: receiver; d: disposed.
; 0 send, 1 cancel unsent, 2 receive head, 3 dispose received, 4 abandon cancelled.
(define-fun enabled () Bool
  (or (and (= op 0) (> u 0) (< q cap)) (and (= op 1) (> u 0))
      (and (= op 2) (> q 0)) (and (= op 3) (> r 0)) (and (= op 4) (> c 0))))
(define-fun nu () Int (- u (ite (or (= op 0) (= op 1)) 1 0)))
(define-fun nc () Int (+ c (ite (= op 1) 1 0) (ite (= op 4) (- 1) 0)))
(define-fun nq () Int (+ q (ite (= op 0) 1 0) (ite (= op 2) (- 1) 0)))
(define-fun nr () Int (+ r (ite (= op 2) 1 0) (ite (= op 3) (- 1) 0)))
(define-fun nd () Int (+ d (ite (or (= op 3) (= op 4)) 1 0)))
(define-fun complete () Bool (= d N))
(assert (inv u c q r d))
; Initial state, preservation, bounded rank, strict decrease.
(push) (assert (not (inv N 0 0 0 0))) (check-sat) (pop)
(push) (assert enabled) (assert (not (inv nu nc nq nr nd))) (check-sat) (pop)
(push) (assert (or (< (rank u c q r) 0) (> (rank u c q r) (* 3 N)))) (check-sat) (pop)
(push) (assert enabled) (assert (>= (rank nu nc nq nr) (rank u c q r))) (check-sat) (pop)
; Completion equivalence and existence of a drain move in every incomplete state.
(push) (assert (not (= complete (= (rank u c q r) 0)))) (check-sat) (pop)
(push) (assert (not complete)) (assert (not (or (> u 0) (> c 0) (> q 0) (> r 0)))) (check-sat) (pop)
(push) (assert complete) (assert enabled) (check-sat) (pop)
; Every effective operation has a satisfiable guard.
(push) (assert enabled) (assert (= op 0)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 1)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 3)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 4)) (check-sat) (pop)
; Mutation witnesses: empty FIFO is not completion; cancellation is not disposal;
; missing sender debit creates ownership; receiving without dequeue duplicates.
(push) (assert (= q 0)) (assert (not complete)) (assert (> r 0)) (check-sat) (pop)
(push) (assert (= q 0)) (assert (= u 0)) (assert (= r 0)) (assert (> c 0)) (assert (not complete)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 0)) (assert (not (inv u nc nq nr nd))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert (not (inv nu nc q nr nd))) (check-sat) (pop)
