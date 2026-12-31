; MODEL_ONLY: one continuously live accepted completion, FIFO ready and staged.
; r counts ready entries up to and including target if ready; s counts staged
; entries up to and including target if staged. When staged, ready is full.
; Admission appends behind target, no urgent CONTROL, cooperation or cancellation.
(set-logic QF_NIA)
(declare-const C Int)
(declare-const B Int)
(declare-const r Int)
(declare-const s Int)
(declare-const b Int)
(declare-const ordinary Bool)
(define-fun inv ((x Int) (y Int) (z Int)) Bool
 (and (<= 0 x) (<= x C) (<= 0 y) (=> (> y 0) (= x C)) (<= 0 z) (<= z B)))
(define-fun live () Bool (> (+ r s) 0))
(define-fun legal () Bool (or (not ordinary) (< b B)))
(define-fun rn () Int (ite ordinary r (ite (> s 0) r (- r 1))))
(define-fun sn () Int (ite ordinary s (ite (> s 0) (- s 1) 0)))
(define-fun bn () Int (ite ordinary (+ b 1) 0))
(define-fun rank ((x Int) (y Int) (z Int)) Int
 (ite (= (+ x y) 0) 0 (- (* (+ B 1) (+ x y)) z)))
(assert (and (> C 0) (> B 0) (inv r s b) live))
; Domain preservation.
(push) (assert legal) (assert (not (inv rn sn bn))) (check-sat) (pop)
; Positive initial rank.
(push) (assert (<= (rank r s b) 0)) (check-sat) (pop)
; Strict progress for any legal nonurgent dispatch.
(push) (assert legal) (assert (>= (rank rn sn bn) (rank r s b))) (check-sat) (pop)
; Tight bound with fully replenished ordinary CONTROL.
(push) (assert (= ordinary (< b B))) (assert (distinct (rank rn sn bn) (- (rank r s b) 1))) (check-sat) (pop)
; Promotion cannot insert a later entry before the target.
(push) (assert (not ordinary)) (assert (distinct (+ rn sn) (- (+ r s) 1))) (check-sat) (pop)
; Terminal iff actual target selected, not simply staged promotion.
(push) (assert legal) (assert (distinct (= (+ rn sn) 0) (and (not ordinary) (= s 0) (= r 1)))) (check-sat) (pop)
; Ready target stays out of staged queue.
(push) (assert legal) (assert (= s 0)) (assert (> sn 0)) (check-sat) (pop)
; Last staged target becomes ready but not delivered on that turn.
(push) (assert (not ordinary)) (assert (= s 1)) (assert (or (distinct rn C) (distinct sn 0) (<= (rank rn sn bn) 0))) (check-sat) (pop)
; Nonvacuity: ordinary, staged promotion, ready predecessor, target delivery.
(push) (assert legal) (assert ordinary) (check-sat) (pop)
(push) (assert (not ordinary)) (assert (> s 1)) (check-sat) (pop)
(push) (assert (not ordinary)) (assert (= s 1)) (check-sat) (pop)
(push) (assert (not ordinary)) (assert (= s 0)) (assert (> r 1)) (check-sat) (pop)
(push) (assert (not ordinary)) (assert (= s 0)) (assert (= r 1)) (check-sat) (pop)
; Defective late promotion permits callback refill, leaving rank unchanged
; or increased when ordinary burst is reset. Urgent traffic can stutter.
(push) (assert (> s 0)) (assert (not ordinary)) (assert (>= (rank r s 0) (rank r s b))) (check-sat) (pop)
(push) (assert (> s 0)) (assert (not ordinary)) (assert (> (rank r (+ s 1) 0) (rank r s b))) (check-sat) (pop)
(push) (assert (>= (rank r s b) (rank r s b))) (check-sat) (pop)
