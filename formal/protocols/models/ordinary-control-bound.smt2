; MODEL_ONLY: target already queued; no urgent CONTROL, cooperation, retire/cancel.
; k counts the target and older DATA; b is consumed ordinary burst; B is fixed.
; A legal non-urgent step either consumes burst or dispatches one DATA.
(set-logic QF_NIA)
(declare-const k Int)
(declare-const b Int)
(declare-const B Int)
(declare-const ordinary Bool)
(assert (and (> k 0) (> B 0) (<= 0 b) (<= b B)))
(define-fun legal () Bool (or (not ordinary) (< b B)))
(define-fun kn () Int (ite ordinary k (- k 1)))
(define-fun bn () Int (ite ordinary (+ b 1) 0))
(define-fun rank ((x Int) (y Int)) Int (ite (= x 0) 0 (- (* (+ B 1) x) y)))
; Domain, positive rank and finite initial bound.
(push) (assert (or (<= (rank k b) 0) (> (rank k b) (* (+ B 1) k)))) (check-sat) (pop)
; Admitted transitions preserve counter bounds.
(push) (assert legal) (assert (or (< kn 0) (< bn 0) (> bn B))) (check-sat) (pop)
; Strict descent for both kinds of actual abstract dispatch.
(push) (assert legal) (assert (>= (rank kn bn) (rank k b))) (check-sat) (pop)
; Ordinary turn decrements rank exactly one.
(push) (assert legal) (assert ordinary) (assert (distinct (rank kn bn) (- (rank k b) 1))) (check-sat) (pop)
; Replenished ordinary traffic selects ordinary until saturated, then DATA.
; Under that worst-case policy every transition decrements rank exactly one.
(push) (assert (= ordinary (< b B))) (assert (distinct (rank kn bn) (- (rank k b) 1))) (check-sat) (pop)
; Terminal target selection is the only transition that makes rank zero.
(push) (assert legal) (assert (distinct (= (rank kn bn) 0) (and (not ordinary) (= k 1)))) (check-sat) (pop)
; Nonvacuity: ordinary, nonterminal DATA, terminal DATA.
(push) (assert legal) (assert ordinary) (check-sat) (pop)
(push) (assert legal) (assert (not ordinary)) (assert (> k 1)) (check-sat) (pop)
(push) (assert legal) (assert (not ordinary)) (assert (= k 1)) (check-sat) (pop)
; Faulty saturated ordinary admission with saturated counter; no strict descent.
(push) (assert (= b B)) (assert (>= (rank k b) (rank k b))) (check-sat) (pop)
; Unrestricted urgent CONTROL leaves k and b unchanged; indefinite stutter possible.
(push) (assert (>= (rank k b) (rank k b))) (check-sat) (pop)
