; One reusable owner slot, two monotonically increasing identities, arbitrary
; finite reuse budget. Stale callbacks are inert; no physical-memory proof.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const g Int)
(declare-const e Int)
(declare-const q Int)
(declare-const phase Int)
(declare-const credit Int)
(declare-const released Int)
(declare-const cg Int)
(declare-const ce Int)
(declare-const op Int)
; phase 0 free, 1 held, 2 cancelled-held, 3 settled awaiting release.
(define-fun good ((g Int) (e Int) (q Int) (p Int) (c Int) (r Int)) Bool
 (and (>= n 0) (>= g 1) (>= e 0) (>= q 0) (>= r 0) (<= 0 p 3)
      (= c (ite (= p 0) 0 1)) (= (+ q c r) n)))
(define-fun exact () Bool (and (= cg g) (= ce e)))
(define-fun enabled () Bool
 (or (and (= op 0) (= phase 0) (> q 0))
     (and (= op 1) (= phase 1))
     (and (= op 2) (or (= phase 1) (= phase 2)) exact)
     (and (= op 3) (= phase 3) exact)
     (and (= op 4) (= phase 0))))
; 0 admission, 1 cancel, 2 settle, 3 release, 4 generation replacement.
(define-fun ng () Int (+ g (ite (and enabled (= op 4)) 1 0)))
(define-fun ne () Int (+ e (ite (and enabled (= op 0)) 1 0)))
(define-fun nq () Int (- q (ite (and enabled (= op 0)) 1 0)))
(define-fun np () Int (ite enabled (ite (= op 0) 1 (ite (= op 1) 2 (ite (= op 2) 3 (ite (= op 3) 0 phase)))) phase))
(define-fun nc () Int (ite (= np 0) 0 1))
(define-fun nr () Int (+ released (ite (and enabled (= op 3)) 1 0)))
(assert (good g e q phase credit released))
; Base, induction, stale identity stutter, cancellation conservation,
; only exact release refunds credit, strict identity advance on reuse/restart.
(push) (assert (not (good 1 0 n 0 0 0))) (check-sat) (pop)
(push) (assert (not (good ng ne nq np nc nr))) (check-sat) (pop)
(push) (assert (or (= op 2) (= op 3))) (assert (not exact))
(assert (or (not (= ng g)) (not (= ne e)) (not (= nq q)) (not (= np phase)) (not (= nc credit)) (not (= nr released)))) (check-sat) (pop)
(push) (assert (= op 1)) (assert (or (not (= nc credit)) (not (= nr released)))) (check-sat) (pop)
(push) (assert (> nr released)) (assert (not (and (= op 3) exact (= phase 3) (= nc 0)))) (check-sat) (pop)
(push) (assert enabled) (assert (or (and (= op 0) (<= ne e)) (and (= op 4) (<= ng g)))) (check-sat) (pop)
; Nonvacuity witnesses in invariant domain.
(push) (assert (= op 0)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 1)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 2)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 3)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 4)) (assert enabled) (check-sat) (pop)
; Mutants: ignore generation, ignore epoch, release before settlement,
; refund cancellation while retaining the held slot.
(push) (assert (= phase 1)) (assert (< cg g)) (assert (= ce e)) (assert (not exact)) (check-sat) (pop)
(push) (assert (= phase 1)) (assert (= cg g)) (assert (< ce e)) (assert (not exact)) (check-sat) (pop)
(push) (assert (= phase 2)) (assert exact) (assert (not (and (= phase 3) exact))) (check-sat) (pop)
(push) (assert (= phase 1)) (assert (not (good g e q 2 0 (+ released 1)))) (check-sat) (pop)
