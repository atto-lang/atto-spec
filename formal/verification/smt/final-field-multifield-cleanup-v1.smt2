; MODEL_ONLY: two final fields, exact set of reachable initialization masks.
; A/B encode successfully acquired cleanup obligations, not physical destructors.
(set-logic QF_LIA)
(declare-const r00 Bool)
(declare-const r10 Bool)
(declare-const r01 Bool)
(declare-const r11 Bool)
(declare-const a Bool)
(declare-const b Bool)
(define-fun live () Bool (or r00 r10 r01 r11))
(define-fun member () Bool (ite a (ite b r11 r10) (ite b r01 r00)))
(define-fun may-a () Bool (or r10 r11))
(define-fun may-b () Bool (or r01 r11))
(define-fun must-a () Bool (and live (not (or r00 r01))))
(define-fun must-b () Bool (and live (not (or r00 r10))))
(define-fun init-a () Bool (and live (not may-a)))
(define-fun init-b () Bool (and live (not may-b)))
(define-fun publish () Bool (and must-a must-b))
(define-fun count ((x Bool) (y Bool)) Int (+ (ite x 1 0) (ite y 1 0)))
; Individual reads and initialization are safe on all feasible masks.
(push) (assert (and member (or (and must-a (not a)) (and must-b (not b))))) (check-sat) (pop)
(push) (assert (and member (or (and init-a a) (and init-b b)))) (check-sat) (pop)
; Successful publication implies both acquired obligations.
(push) (assert (and member publish (not (and a b)))) (check-sat) (pop)
; Exact set transfer for an admitted A initialization preserves B.
(push) (assert (and member init-a (not (ite b r01 r00)))) (check-sat) (pop)
; Exact set transfer for an admitted B initialization preserves A.
(push) (assert (and member init-b (not (ite a r10 r00)))) (check-sat) (pop)
; Rollback uses the actual mask. Abstract phase prevents repeat settlement.
(declare-const failed Bool)
(declare-const abort Bool)
(define-fun settle () Bool (and (not failed) abort))
(define-fun next-failed () Bool (or failed settle))
(define-fun next-a () Bool (and a (not settle)))
(define-fun next-b () Bool (and b (not settle)))
(define-fun freed () Int (ite settle (count a b) 0))
(assert (=> failed (and (not a) (not b))))
(push) (assert (distinct (+ freed (count next-a next-b)) (count a b))) (check-sat) (pop)
(push) (assert (and next-failed (or next-a next-b))) (check-sat) (pop)
(push) (assert (and failed (or settle (> freed 0)))) (check-sat) (pop)
; Mutants: use may-init for publication, must-init for cleanup, or may-init for cleanup.
(push) (assert (and member may-a may-b (not (and a b)))) (check-sat) (pop)
(push) (assert (and member (< (count must-a must-b) (count a b)))) (check-sat) (pop)
(push) (assert (and member (> (count may-a may-b) (count a b)))) (check-sat) (pop)
; Correlation: mutually exclusive acquired fields have the same projections as all masks.
(push) (assert (and (not r00) r10 r01 (not r11) may-a may-b (not must-a) (not must-b) member)) (check-sat) (pop)
; Positive full publication and partial abort.
(push) (assert (and member publish)) (check-sat) (pop)
(push) (assert (and member settle a (not b) (= freed 1))) (check-sat) (pop)
