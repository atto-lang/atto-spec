; Aggregate single-incarnation lifecycle rank; no fairness or scheduler claim.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const u Int)
(declare-const q Int)
(declare-const r Int)
(declare-const c Int)
(declare-const x Int)
(declare-const a Int)
(declare-const live Int)
(declare-const open Int)
(declare-const op Int)
(define-fun good ((u Int) (q Int) (r Int) (c Int) (x Int) (a Int) (l Int) (o Int)) Bool
  (and (>= n 1) (>= u 0) (>= q 0) (>= r 0) (>= c 0) (>= x 0) (>= a 0)
       (= (+ u q r c x a) n) (<= 0 o l 1) (=> (= l 0) (= (+ q r) 0))))
; 0 submit, 1 start, 2 finish, 3 cancel queued, 4 cancel running,
; 5 acknowledge, 6 close, 7 terminate.
(define-fun enabled ((k Int)) Bool
  (or (and (= k 0) (= live 1) (= open 1) (> u 0))
      (and (= k 1) (= live 1) (> q 0))
      (and (= k 2) (= live 1) (> r 0))
      (and (= k 3) (> q 0)) (and (= k 4) (> r 0))
      (and (= k 5) (> c 0)) (and (= k 6) (= open 1))
      (and (= k 7) (= live 1))))
(define-fun enabled_any () Bool (or (enabled 0) (enabled 1) (enabled 2) (enabled 3)
                                     (enabled 4) (enabled 5) (enabled 6) (enabled 7)))
(define-fun nu () Int (- u (ite (= op 0) 1 0)))
(define-fun nq () Int (ite (= op 7) 0 (+ q (ite (= op 0) 1 0) (ite (or (= op 1) (= op 3)) (- 1) 0))))
(define-fun nr () Int (ite (= op 7) 0 (+ r (ite (= op 1) 1 0) (ite (or (= op 2) (= op 4)) (- 1) 0))))
(define-fun nc () Int (+ c (ite (= op 2) 1 0) (ite (= op 5) (- 1) 0)))
(define-fun nx () Int (+ x (ite (or (= op 3) (= op 4)) 1 0) (ite (= op 7) (+ q r) 0)))
(define-fun na () Int (+ a (ite (= op 5) 1 0)))
(define-fun nl () Int (ite (= op 7) 0 live))
(define-fun no () Int (ite (or (= op 6) (= op 7)) 0 open))
(define-fun rank ((u Int) (q Int) (r Int) (c Int) (l Int) (o Int)) Int
  (+ (* 4 u) (* 3 q) (* 2 r) c l o))
(define-fun before () Int (rank u q r c live open))
(define-fun after () Int (rank nu nq nr nc nl no))
(assert (good u q r c x a live open))
; Initial state and rank bound.
(push) (assert (not (good n 0 0 0 0 0 1 1))) (check-sat) (pop)
(push) (assert (not (= (rank n 0 0 0 1 1) (+ (* 4 n) 2)))) (check-sat) (pop)
; Inductive preservation, finite rank, strict descent.
(push) (assert (enabled op)) (assert (not (good nu nq nr nc nx na nl no))) (check-sat) (pop)
(push) (assert (or (< before 0) (> before (+ (* 4 n) 2)))) (check-sat) (pop)
(push) (assert (enabled op)) (assert (>= after before)) (check-sat) (pop)
; A sink has no live actor or unsettled ticket, but unused tickets may remain.
(push) (assert (distinct (not enabled_any) (and (= live 0) (= open 0) (= q 0) (= r 0) (= c 0)))) (check-sat) (pop)
(push) (assert (enabled op)) (assert (or (> nl live) (> no open) (< nx x) (< na a))) (check-sat) (pop)
; Nonvacuity of each enabled action.
(push) (assert (enabled 0)) (check-sat) (pop)
(push) (assert (enabled 1)) (check-sat) (pop)
(push) (assert (enabled 2)) (check-sat) (pop)
(push) (assert (enabled 3)) (check-sat) (pop)
(push) (assert (enabled 4)) (check-sat) (pop)
(push) (assert (enabled 5)) (check-sat) (pop)
(push) (assert (enabled 6)) (check-sat) (pop)
(push) (assert (enabled 7)) (check-sat) (pop)
; Mutants: acknowledge an already acknowledged ticket without a state change;
; terminate without removing the queued/running work.
(push) (assert (> a 0)) (assert (= before (rank u q r c live open))) (check-sat) (pop)
(push) (assert (= live 1)) (assert (> (+ q r) 0))
(assert (not (good u q r c x a 0 0))) (check-sat) (pop)
