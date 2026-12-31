; MODEL_ONLY: a monitor, not a scheduler that can force external progress.
; rank/budget are mathematical nonnegative integers. 0=terminal, 1=running,
; 2=budget exhausted. Observations: 0=productive, 1=stutter, 2=invalid.
(set-logic QF_LIA)
(declare-const r Int)
(declare-const b Int)
(declare-const B Int)
(declare-const observed Int)
(declare-const op Int)
(assert (and (>= r 0) (>= B 0) (<= 0 b) (<= b B) (<= 0 op) (<= op 2)))
(define-fun productive () Bool (and (> r 0) (= op 0) (<= 0 observed) (< observed r)))
(define-fun stutter () Bool (and (> r 0) (= op 1) (= observed r) (> b 0)))
(define-fun accepted () Bool (or productive stutter))
(define-fun rn () Int (ite productive observed r))
(define-fun bn () Int (ite productive B (ite stutter (- b 1) b)))
(define-fun complete () Bool (= rn 0))
(define-fun exhausted () Bool (and (> r 0) (= op 1) (= observed r) (= b 0)))
; 1. Accepted observations preserve rank and budget domains.
(push) (assert accepted) (assert (or (< rn 0) (< bn 0) (> bn B))) (check-sat) (pop)
; 2. Rejection never mutates rank or budget.
(push) (assert (not accepted)) (assert (or (distinct rn r) (distinct bn b))) (check-sat) (pop)
; 3. Stutter cannot increase progress rank or replenish its budget.
(push) (assert stutter) (assert (or (distinct rn r) (>= bn b))) (check-sat) (pop)
; 4. Productive observation strictly decreases rank and resets budget.
(push) (assert productive) (assert (or (>= rn r) (distinct bn B))) (check-sat) (pop)
; 5. Budget exhaustion cannot be accepted or called completion.
(push) (assert exhausted) (assert (or accepted complete)) (check-sat) (pop)
; 6. Terminal observations cannot be accepted.
(push) (assert (= r 0)) (assert accepted) (check-sat) (pop)
; 7. A rank increase cannot be accepted as a productive observation.
(push) (assert (>= observed r)) (assert (= op 0)) (assert accepted) (check-sat) (pop)
; Nonvacuity: finish, progress, stutter, exhaustion, invalid.
(push) (assert productive) (assert complete) (check-sat) (pop)
(push) (assert productive) (assert (> rn 0)) (check-sat) (pop)
(push) (assert stutter) (check-sat) (pop)
(push) (assert exhausted) (check-sat) (pop)
(push) (assert (= op 2)) (assert (> r 0)) (assert (not accepted)) (check-sat) (pop)
