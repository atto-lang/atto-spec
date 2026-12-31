; Arbitrary finite pre-held external owners for one actor; aggregate count model.
; No allocation/restart/identity, scheduler, fairness or runtime refinement claim.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const h Int)
(declare-const s Int)
(declare-const u Int)
(declare-const x Int)
(declare-const rel Int)
(declare-const c Int)
(declare-const t Int)
(declare-const m Int)
(declare-const op Int)
(define-fun good ((h Int) (s Int) (u Int) (x Int) (rel Int) (c Int) (t Int) (m Int)) Bool
 (and (>= n 0) (>= h 0) (>= s 0) (>= u 0) (>= x 0)
      (= (+ h s u x) n) (= rel (- n h)) (<= 0 m t c 1)
      (=> (= c 1) (= s 0)) (=> (= t 1) (= h 0))))
; settle one owner, resume a settled completion, cancel, finish, retire, CONTROL.
(define-fun enabled ((op Int)) Bool
 (or (and (= op 0) (> h 0))
     (and (= op 1) (= c 0) (> s 0))
     (and (= op 2) (= c 0))
     (and (= op 3) (= c 0) (= (+ h s) 0))
     (and (= op 4) (= c 1) (= t 0) (= h 0))
     (and (= op 5) (= t 1) (= m 0))))
(define-fun nh () Int (- h (ite (= op 0) 1 0)))
(define-fun ns () Int (ite (= op 2) 0 (+ s (ite (and (= op 0) (= c 0)) 1 0) (ite (= op 1) (- 1) 0))))
(define-fun nu () Int (+ u (ite (= op 1) 1 0)))
(define-fun nx () Int (+ x (ite (= op 2) s 0) (ite (and (= op 0) (= c 1)) 1 0)))
(define-fun nl () Int (+ rel (ite (= op 0) 1 0)))
(define-fun nc () Int (ite (or (= op 2) (= op 3)) 1 c))
(define-fun nt () Int (ite (= op 4) 1 t))
(define-fun nm () Int (ite (= op 5) 1 m))
(define-fun rank ((h Int) (s Int) (c Int) (t Int) (m Int)) Int
 (+ (* 2 h) s (- 1 c) (- 1 t) (- 1 m)))
(assert (good h s u x rel c t m))
; Base, inductive safety, rank bounded and strictly descending, progress in
; abstract enabled-transition domain, and conservation at the transition boundary.
(push) (assert (not (good n 0 0 0 0 0 0 0))) (check-sat) (pop)
(push) (assert (enabled op)) (assert (not (good nh ns nu nx nl nc nt nm))) (check-sat) (pop)
(push) (assert (or (< (rank h s c t m) 0) (> (rank h s c t m) (+ (* 2 n) 3)))) (check-sat) (pop)
(push) (assert (enabled op)) (assert (>= (rank nh ns nc nt nm) (rank h s c t m))) (check-sat) (pop)
(push) (assert (= m 0)) (assert (not (or (enabled 0) (enabled 1) (enabled 2) (enabled 3) (enabled 4) (enabled 5)))) (check-sat) (pop)
(push) (assert (enabled op)) (assert (or (not (= (- h nh) (ite (= op 0) 1 0))) (not (= (- nl rel) (ite (= op 0) 1 0))) (and (= c 1) (> nu u)))) (check-sat) (pop)
; Nonvacuity: enabled domain witnesses, not concrete runtime reachability.
(push) (assert (enabled 0)) (check-sat) (pop)
(push) (assert (enabled 1)) (check-sat) (pop)
(push) (assert (enabled 2)) (check-sat) (pop)
(push) (assert (enabled 3)) (check-sat) (pop)
(push) (assert (enabled 4)) (check-sat) (pop)
(push) (assert (enabled 5)) (check-sat) (pop)
; Counterexamples: early physical retirement, early CONTROL, refund on cancel
; (violates transition conservation even when the post-state is internally valid),
; and late resume of discarded completion (violates closed-turn guard).
(push) (assert (= c 1)) (assert (> h 0)) (assert (not (good h s u x rel c 1 m))) (check-sat) (pop)
(push) (assert (= t 0)) (assert (not (good h s u x rel c t 1))) (check-sat) (pop)
(push) (assert (enabled 2)) (assert (> h 0)) (assert (good 0 0 u (+ x s h) n 1 t m)) (assert (not (= (- n rel) 0))) (check-sat) (pop)
(push) (assert (= c 1)) (assert (> x 0)) (assert (good h s (+ u 1) (- x 1) rel c t m)) (assert (> (+ u 1) u)) (check-sat) (pop)
