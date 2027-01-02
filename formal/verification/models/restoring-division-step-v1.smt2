; MODEL_ONLY: mathematical integer lemmas for signed i64 restoring division.
; A prefix is represented by q*d+r, 0<=r<d. No machine-code refinement.
(set-logic QF_NIA)
(set-option :timeout 10000)
(define-fun half () Int 9223372036854775808)
(define-fun umax () Int 18446744073709551615)
(declare-const d Int)
(declare-const q Int)
(declare-const r Int)
(declare-const bit Int)
(define-fun t () Int (+ (* 2 r) bit))
(define-fun carry () Int (ite (>= t d) 1 0))
(define-fun qn () Int (+ (* 2 q) carry))
(define-fun rn () Int (- t (* carry d)))
(assert (and (<= 1 d) (<= d half) (<= 0 q) (<= 0 r) (< r d)
             (<= 0 bit) (<= bit 1)))
; 1. The shifted remainder fits unsigned 64 bits.
(push) (assert (or (< t 0) (> t umax))) (check-sat) (pop)
; 2. Restoring subtraction preserves the canonical remainder interval.
(push) (assert (or (< rn 0) (>= rn d))) (check-sat) (pop)
; 3. Prefix decomposition is preserved by the next input bit.
(push) (assert (distinct (+ (* qn d) rn) (+ (* 2 (+ (* q d) r)) bit))) (check-sat) (pop)
; 4. If the next prefix is at most 2^63, so is the quotient magnitude.
(push) (assert (<= (+ (* 2 (+ (* q d) r)) bit) half))
(assert (> qn half)) (check-sat) (pop)
; 5. For positive signed output, overflow is exactly magnitude 2^63.
(push) (assert (<= (+ (* 2 (+ (* q d) r)) bit) half))
(assert (> qn (- half 1))) (assert (distinct qn half)) (check-sat) (pop)
; 6. A quotient of magnitude 2^63 forces divisor magnitude 1 and zero remainder.
(push) (assert (<= (+ (* 2 (+ (* q d) r)) bit) half))
(assert (= qn half)) (assert (or (distinct d 1) (distinct rn 0))) (check-sat) (pop)
; 7. Equality must take the subtraction branch (strict > mutant fails).
(push) (assert (= t d)) (assert (>= (ite (> t d) (- t d) t) d)) (check-sat) (pop)
; 8. Both restoring branches are reachable.
(push) (assert (= carry 0)) (check-sat) (pop)
(push) (assert (= carry 1)) (check-sat) (pop)
; 9. Positive overflow boundary is reachable at final prefix 2^63.
(push) (assert (= (+ (* 2 (+ (* q d) r)) bit) half)) (assert (= qn half)) (check-sat) (pop)
; 10. At the final prefix, restore signs for actual signed i64 operands.
(declare-const a Int)
(declare-const b Int)
(define-fun mag ((v Int)) Int (ite (< v 0) (- v) v))
(define-fun negative () Bool (distinct (< a 0) (< b 0)))
(define-fun signed-overflow () Bool (and (not negative) (> qn (- half 1))))
(assert (and (<= (- half) a) (< a half) (<= (- half) b) (< b half)
             (distinct b 0) (= d (mag b))
             (= (+ (* 2 (+ (* q d) r)) bit) (mag a))))
(push) (assert (distinct signed-overflow (and (= a (- half)) (= b (- 1))))) (check-sat) (pop)
; 11. The negative result is representable, including INT64_MIN.
(push) (assert negative) (assert (or (< (- qn) (- half)) (> (- qn) 0))) (check-sat) (pop)
; 12. Non-overflow positive result is representable.
(push) (assert (not negative)) (assert (not signed-overflow))
(assert (or (< qn 0) (>= qn half))) (check-sat) (pop)
; 13. MIN / 1 and MIN / -1 are both feasible, with distinct status.
(push) (assert (= a (- half))) (assert (= b 1)) (assert (not signed-overflow)) (check-sat) (pop)
(push) (assert (= a (- half))) (assert (= b (- 1))) (assert signed-overflow) (check-sat) (pop)
