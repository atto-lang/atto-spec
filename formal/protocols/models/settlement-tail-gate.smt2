; MODEL_ONLY: sealed registry, arbitrary finite initially admitted workers.
; Single shared tail gate serializes physical return, logical refund and observation.
; Abstract exact worker returns; no source refinement or weak-memory claim.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const l Int)
(declare-const d Int)
(declare-const p Int)
(declare-const op Int)
; p=0 unlocked, 1 acquired, 2 physical returned, 3 logical refunded.
(define-fun good ((l Int) (d Int) (p Int)) Bool
 (and (>= n 0) (<= 0 l n) (<= 0 d n) (<= 0 p 3)
      (= d (+ l (ite (= p 2) 1 0)))
      (=> (= p 1) (> l 0)) (=> (= p 3) (< d n))))
(define-fun enabled () Bool
 (or (and (= op 0) (= p 0) (> l 0))
     (and (= op 1) (= p 1))
     (and (= op 2) (= p 2))
     (and (= op 3) (= p 3))))
(define-fun nl () Int (- l (ite (= op 1) 1 0)))
(define-fun nd () Int (- d (ite (= op 2) 1 0)))
(define-fun np () Int (ite (= op 3) 0 (+ p 1)))
(define-fun rank ((d Int) (p Int)) Int
 (+ (* 4 d) (ite (= p 3) 1 (- p))))
(define-fun retire ((l Int) (d Int) (p Int)) Bool
 (and (= p 0) (= l 0) (= d 0)))
(assert (good l d p))
; Base and induction.
(push) (assert (not (good n n 0))) (check-sat) (pop)
(push) (assert enabled) (assert (not (good nl nd np))) (check-sat) (pop)
; Unlocked observations see matching physical and logical debt.
(push) (assert (= p 0)) (assert (distinct l d)) (check-sat) (pop)
; Refund only after exact physical return; release only after refund.
(push) (assert enabled) (assert (= op 2)) (assert (distinct d (+ l 1))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 3)) (assert (distinct l d)) (check-sat) (pop)
; Gate excludes retirement during a tail, even after the last refund.
(push) (assert (> p 0)) (assert (retire l d p)) (check-sat) (pop)
; Effective transition bound and terminal equivalence.
(push) (assert enabled) (assert (>= (rank nd np) (rank d p))) (check-sat) (pop)
(push) (assert (or (< (rank d p) 0) (> (rank d p) (* 4 n)))) (check-sat) (pop)
(push) (assert (distinct (retire l d p) (= (rank d p) 0))) (check-sat) (pop)
; Positive tail and clean terminal witnesses.
(push) (assert enabled) (assert (= op 1)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 3)) (assert (retire nl nd np)) (check-sat) (pop)
; Weakened observer exposes mismatch; ignoring gate permits early publication.
(push) (assert (= p 2)) (assert (distinct l d)) (check-sat) (pop)
(push) (assert (= p 3)) (assert (= (+ l d) 0)) (assert (not (retire l d p))) (check-sat) (pop)
