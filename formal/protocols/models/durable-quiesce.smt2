; MODEL_ONLY: quiescing durable queue counts and charged bytes.
; A claimed entry can settle only via trusted finish; FIFO and ticket identity
; are assumed by the selected transition. No physical persistence claim.
(set-logic QF_LIA)
(declare-const u Int)
(declare-const r Int)
(declare-const ub Int)
(declare-const rb Int)
(declare-const amount Int)
(declare-const op Int)
(define-fun valid ((n Int) (b Int)) Bool
 (and (>= n 0) (>= b n) (= (= n 0) (= b 0))))
; op 0 cancel unclaimed, 1 finish claimed, 2 denied/stutter.
; Selected record has positive charge and leaves a valid remainder.
(define-fun legal () Bool
 (or (and (= op 0) (> u 0) (> amount 0) (valid (- u 1) (- ub amount)))
     (and (= op 1) (> r 0) (> amount 0) (valid (- r 1) (- rb amount)))
     (= op 2)))
(define-fun un () Int (ite (= op 0) (- u 1) u))
(define-fun rn () Int (ite (= op 1) (- r 1) r))
(define-fun ubn () Int (ite (= op 0) (- ub amount) ub))
(define-fun rbn () Int (ite (= op 1) (- rb amount) rb))
(assert (and (valid u ub) (valid r rb) legal))
; Stage and byte conservation; no debt increase after quiescing.
(push) (assert (not (and (valid un ubn) (valid rn rbn)))) (check-sat) (pop)
(push) (assert (> (+ un rn) (+ u r))) (check-sat) (pop)
(push) (assert (> (+ ubn rbn) (+ ub rb))) (check-sat) (pop)
; Only finish releases claimed debt.
(push) (assert (distinct op 1)) (assert (or (distinct rn r) (distinct rbn rb))) (check-sat) (pop)
; Each productive operation releases exactly one entry and its charge.
(push) (assert (< op 2)) (assert (distinct (+ un rn) (- (+ u r) 1))) (check-sat) (pop)
(push) (assert (< op 2)) (assert (distinct (+ ubn rbn) (- (+ ub rb) amount))) (check-sat) (pop)
; Empty implies zero bytes; denied operations preserve both counts and bytes.
(push) (assert (= (+ un rn) 0)) (assert (distinct (+ ubn rbn) 0)) (check-sat) (pop)
(push) (assert (= op 2)) (assert (or (distinct un u) (distinct rn r) (distinct ubn ub) (distinct rbn rb))) (check-sat) (pop)
; Closed empty cannot acquire new work under these transitions.
(push) (assert (= (+ u r) 0)) (assert (distinct (+ un rn) 0)) (check-sat) (pop)
; Witnesses for cancellation, finish and outstanding claimed debt after cancel.
(push) (assert (= op 0)) (check-sat) (pop)
(push) (assert (= op 1)) (check-sat) (pop)
(push) (assert (= op 0)) (assert (> rn 0)) (check-sat) (pop)
(push) (assert (= op 1)) (assert (= (+ un rn) 0)) (check-sat) (pop)
; Negative controls: ignoring claimed entries permits false zero, and
; incorrectly refunding bytes on a denied operation violates conservation.
(push) (assert (= u 0)) (assert (> r 0)) (check-sat) (pop)
(push) (assert (= op 2)) (assert (> rb 0)) (assert (distinct (- rb 1) rbn)) (check-sat) (pop)
