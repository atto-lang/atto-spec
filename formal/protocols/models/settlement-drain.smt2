; Constructive quiescent drain policy, not a scheduler implementation.
; No arrivals; cancelled sender obligations require explicit abandonment.
(set-logic QF_LIA)
(declare-const N Int)
(declare-const cap Int)
(declare-const u Int)
(declare-const c Int)
(declare-const q Int)
(declare-const r Int)
(declare-const d Int)
(define-fun inv ((a Int)(b Int)(x Int)(y Int)(z Int)) Bool
  (and (>= N 0) (>= cap 1) (>= a 0) (>= b 0) (>= x 0)
       (>= y 0) (>= z 0) (<= x cap) (= (+ a b x y z) N)))
; A deterministic witness schedule: dispose, receive, abandon, cancel.
(define-fun choose () Int (ite (> r 0) 3 (ite (> q 0) 2 (ite (> c 0) 4 (ite (> u 0) 1 5)))))
(define-fun enabled ((op Int)) Bool
  (or (and (= op 1) (> u 0)) (and (= op 2) (> q 0))
      (and (= op 3) (> r 0)) (and (= op 4) (> c 0))))
(define-fun nu () Int (- u (ite (= choose 1) 1 0)))
(define-fun nc () Int (+ c (ite (= choose 1) 1 0) (ite (= choose 4) (- 1) 0)))
(define-fun nq () Int (- q (ite (= choose 2) 1 0)))
(define-fun nr () Int (+ r (ite (= choose 2) 1 0) (ite (= choose 3) (- 1) 0)))
(define-fun nd () Int (+ d (ite (or (= choose 3) (= choose 4)) 1 0)))
(define-fun rank ((a Int)(b Int)(x Int)(y Int)) Int (+ (* 2 a) b (* 2 x) y))
(assert (inv u c q r d))
; Every incomplete state selects an actually enabled operation.
(push) (assert (< d N)) (assert (not (enabled choose))) (check-sat) (pop)
; The selected transition preserves conservation and capacity.
(push) (assert (< d N)) (assert (not (inv nu nc nq nr nd))) (check-sat) (pop)
; Exactly one rank unit per effective drain move.
(push) (assert (< d N)) (assert (not (= (rank nu nc nq nr) (- (rank u c q r) 1)))) (check-sat) (pop)
(push) (assert (or (< (rank u c q r) 0) (> (rank u c q r) (* 2 N)))) (check-sat) (pop)
(push) (assert (not (= (= d N) (= choose 5)))) (check-sat) (pop)
(push) (assert (not (= (= d N) (= (rank u c q r) 0)))) (check-sat) (pop)
; Nonvacuity: each branch, including termination, is reachable in the domain.
(push) (assert (= choose 1)) (check-sat) (pop)
(push) (assert (= choose 2)) (check-sat) (pop)
(push) (assert (= choose 3)) (check-sat) (pop)
(push) (assert (= choose 4)) (check-sat) (pop)
(push) (assert (= choose 5)) (check-sat) (pop)
; Defective policy witnesses: skip cancelled obligations, choose receive on empty,
; treat cancellation as zero work, or treat queued messages as zero work.
(push) (assert (< d N)) (assert (= u 0)) (assert (= q 0)) (assert (= r 0)) (assert (not (enabled 5))) (check-sat) (pop)
(push) (assert (< d N)) (assert (= q 0)) (assert (not (enabled 2))) (check-sat) (pop)
(push) (assert (= choose 1)) (assert (not (= (+ (* 2 nu) (* 2 nq) nr) (- (+ (* 2 u) (* 2 q) r) 1)))) (check-sat) (pop)
(push) (assert (= choose 2)) (assert (not (= (+ (* 2 nu) nc nr) (- (+ (* 2 u) c r) 1)))) (check-sat) (pop)
