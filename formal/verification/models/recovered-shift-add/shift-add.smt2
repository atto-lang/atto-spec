; One-step mathematical induction, not a proof of compiled code.
(set-logic QF_NIA)
(set-option :timeout 5000)
(declare-const L Int)
(declare-const a Int)
(declare-const x Int)
(declare-const y Int)
(declare-const h Int)
(declare-const b Int)
(define-fun valid () Bool (and (or (= L 9223372036854775807) (= L 9223372036854775808)) (<= 0 a L) (<= 1 x L) (> y 0) (<= 0 h) (<= 0 b 1) (= y (+ (* 2 h) b))))
(define-fun total () Int (+ a (* x y)))
(define-fun next () Int (+ a (* x b)))
; preserve total after consuming low bit and doubling addend
(push) (assert (and valid (distinct total (+ next (* (* 2 x) h))))) (check-sat) (pop)
; first rejection sound
(push) (assert (and valid (= b 1) (> x (- L a)) (<= total L))) (check-sat) (pop)
; doubling rejection sound when future bits remain
(push) (assert (and valid (> h 0) (> x (- L x)) (<= total L))) (check-sat) (pop)
; admitted accumulation stays bounded
(push) (assert (and valid (or (= b 0) (<= x (- L a))) (or (< next 0) (> next L)))) (check-sat) (pop)
; admitted doubling stays bounded
(push) (assert (and valid (<= x (- L x)) (> h 0) (or (< (* 2 x) 1) (> (* 2 x) L)))) (check-sat) (pop)
; strictly decreasing remaining multiplier
(push) (assert (and valid (>= h y))) (check-sat) (pop)
; termination yields exact product (remaining multiplier zero)
(push) (assert (and valid (= h 0) (distinct next total))) (check-sat) (pop)
; exact upper bound admitted; one-over-bound reject; double guard rejects
(push) (assert (and valid (= a 0) (= x L) (= y 1) (= total L))) (check-sat) (pop)
(push) (assert (and valid (= a 1) (= x L) (= y 1) (> x (- L a)))) (check-sat) (pop)
(push) (assert (and valid (= a 0) (= x L) (= y 2) (> x (- L x)))) (check-sat) (pop)
