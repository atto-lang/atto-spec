; MODEL_ONLY: arbitrary finite registered pools, one abstract lease per pool.
; Post-seal registration/admission forbidden. Exact physical returns trusted.
; Independent external debt settles separately; no fairness or memory model claim.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const external Int)
(declare-const o Int)
(declare-const b Int)
(declare-const c Int)
(declare-const d Int)
(declare-const r Int)
(declare-const op Int)
; open idle, open busy, closed busy, drained, released.
(define-fun good ((o Int) (b Int) (c Int) (d Int) (r Int) (e Int)) Bool
 (and (>= n 0) (>= o 0) (>= b 0) (>= c 0) (>= d 0) (>= r 0) (>= e 0)
      (= (+ o b c d r) n)))
; close idle, close busy, return open lease, return closed lease, release, external settlement.
(define-fun enabled () Bool
 (or (and (= op 0) (> o 0)) (and (= op 1) (> b 0))
     (and (= op 2) (> b 0)) (and (= op 3) (> c 0))
     (and (= op 4) (> d 0)) (and (= op 5) (> external 0))))
(define-fun no () Int (+ o (ite (= op 0) (- 1) 0) (ite (= op 2) 1 0)))
(define-fun nb () Int (- b (ite (or (= op 1) (= op 2)) 1 0)))
(define-fun nc () Int (+ c (ite (= op 1) 1 0) (ite (= op 3) (- 1) 0)))
(define-fun nd () Int (+ d (ite (or (= op 0) (= op 3)) 1 0) (ite (= op 4) (- 1) 0)))
(define-fun nr () Int (+ r (ite (= op 4) 1 0)))
(define-fun ne () Int (- external (ite (= op 5) 1 0)))
(define-fun rank ((o Int) (b Int) (c Int) (d Int) (e Int)) Int
 (+ (* 2 o) (* 3 b) (* 2 c) d e))
(define-fun retire () Bool (and (= r n) (= external 0)))
(assert (good o b c d r external))
; Induction and independent debt conservation.
(push) (assert enabled) (assert (not (good no nb nc nd nr ne))) (check-sat) (pop)
(push) (assert enabled) (assert (distinct (- external ne) (ite (= op 5) 1 0))) (check-sat) (pop)
(push) (assert enabled) (assert (distinct (- nr r) (ite (= op 4) 1 0))) (check-sat) (pop)
; Strict descent, nonnegative bounded rank, terminal equivalence, progress.
(push) (assert enabled) (assert (>= (rank no nb nc nd ne) (rank o b c d external))) (check-sat) (pop)
(push) (assert (or (< (rank o b c d external) 0) (> (rank o b c d external) (+ (* 3 n) external)))) (check-sat) (pop)
(push) (assert (distinct retire (= (rank o b c d external) 0))) (check-sat) (pop)
(push) (assert (not retire)) (assert (not (or (> o 0) (> b 0) (> c 0) (> d 0) (> external 0)))) (check-sat) (pop)
; Positive witnesses: busy pool close, release with peer debt, independent external settlement.
(push) (assert enabled) (assert (= op 1)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 4)) (assert (< nr n)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 5)) (assert (< r n)) (check-sat) (pop)
; Weakened gate controls: all pool storage released but external debt remains;
; external debt empty but one pool still busy; releasing one pool not enough.
(push) (assert (= r n)) (assert (> external 0)) (assert (not retire)) (check-sat) (pop)
(push) (assert (= external 0)) (assert (> (+ b c) 0)) (assert (not retire)) (check-sat) (pop)
(push) (assert (> r 0)) (assert (< r n)) (assert (not retire)) (check-sat) (pop)
