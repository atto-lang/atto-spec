; MODEL_ONLY: sealed registry, arbitrary finite admitted workers.
; Worker/callback fatal outcomes retain the physical lease and logical debt.
; Trusted successful settlement and independent exact physical receipt returns.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const a Int)
(declare-const b Int)
(declare-const c Int)
(declare-const s Int)
(declare-const f Int)
(declare-const r Int)
(declare-const d Int)
(declare-const op Int)
; ready, running, callback-ready, settling, fatal, returned.
(define-fun good ((a Int) (b Int) (c Int) (s Int) (f Int) (r Int) (d Int)) Bool
 (and (>= n 0) (>= a 0) (>= b 0) (>= c 0) (>= s 0) (>= f 0) (>= r 0) (>= d 0)
      (= (+ a b c s f r) n)))
; start, worker success/recoverable exception, enter callback,
; callback success/recoverable exception, fatal worker, fatal callback, driver return.
(define-fun enabled () Bool
 (or (and (= op 0) (> a 0)) (and (= op 1) (> b 0))
     (and (= op 2) (> c 0)) (and (= op 3) (> s 0))
     (and (= op 4) (> b 0)) (and (= op 5) (> s 0))
     (and (= op 6) (> d 0))))
(define-fun na () Int (- a (ite (= op 0) 1 0)))
(define-fun nb () Int (+ b (ite (= op 0) 1 0) (ite (or (= op 1) (= op 4)) (- 1) 0)))
(define-fun nc () Int (+ c (ite (= op 1) 1 0) (ite (= op 2) (- 1) 0)))
(define-fun ns () Int (+ s (ite (= op 2) 1 0) (ite (or (= op 3) (= op 5)) (- 1) 0)))
(define-fun nf () Int (+ f (ite (or (= op 4) (= op 5)) 1 0)))
(define-fun nr () Int (+ r (ite (= op 3) 1 0)))
(define-fun nd () Int (- d (ite (= op 6) 1 0)))
(define-fun rank ((a Int) (b Int) (c Int) (s Int) (f Int) (d Int)) Int
 (+ (* 5 a) (* 4 b) (* 3 c) (* 2 s) f d))
(define-fun retire ((r Int) (d Int)) Bool (and (= r n) (= d 0)))
(assert (good a b c s f r d))
; Base and preservation.
(push) (assert (not (good n 0 0 0 0 0 d))) (check-sat) (pop)
(push) (assert enabled) (assert (not (good na nb nc ns nf nr nd))) (check-sat) (pop)
; Only clean/recoverable callback return refunds; fatal preserves both debts.
(push) (assert enabled) (assert (distinct (- nr r) (ite (= op 3) 1 0))) (check-sat) (pop)
(push) (assert enabled) (assert (or (= op 4) (= op 5))) (assert (or (distinct nr r) (distinct nf (+ f 1)))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 6)) (assert (or (distinct nr r) (distinct nf f))) (check-sat) (pop)
(push) (assert enabled) (assert (> f 0)) (assert (or (< nf f) (retire nr nd))) (check-sat) (pop)
; Rank and conditional clean progress.
(push) (assert enabled) (assert (>= (rank na nb nc ns nf nd) (rank a b c s f d))) (check-sat) (pop)
(push) (assert (or (< (rank a b c s f d) 0) (> (rank a b c s f d) (+ (* 5 n) d)))) (check-sat) (pop)
(push) (assert (distinct (retire r d) (= (rank a b c s f d) 0))) (check-sat) (pop)
(push) (assert (= f 0)) (assert (not (retire r d))) (assert (= (+ a b c s d) 0)) (check-sat) (pop)
; Feasibility of fatal callback and final clean callback.
(push) (assert enabled) (assert (= op 5)) (assert (not (retire nr nd))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 3)) (assert (retire nr nd)) (check-sat) (pop)
; Weakened gates ignore fatal debt or refund at callback entry.
(push) (assert (> f 0)) (assert (= (+ a b c s d) 0)) (assert (not (retire r d))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert (= (+ a b s f d) 0)) (assert (= c 1)) (assert (retire (+ nr 1) nd)) (assert (not (retire nr nd))) (check-sat) (pop)
