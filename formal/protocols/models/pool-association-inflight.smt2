; MODEL_ONLY. Arbitrary positive slot capacity, two ledger identities.
; Acquire, charge, bind and release are separate serialized events.
; Charge success and slot return after physical access cessation are trusted.
; No alias, scheduler, weak-memory, allocator or implementation proof.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const u Int)
(declare-const v Int)
(declare-const c Int)
(declare-const d Int)
(declare-const a Int)
(declare-const b Int)
(declare-const x Bool)
(declare-const y Bool)
(declare-const i Bool)
(declare-const j Bool)
(declare-const closed Bool)
(declare-const released Bool)
(declare-const op Int)
(declare-const target Int)
(declare-const drained Bool)
; u/v acquired uncharged; c/d charged unbound; a/b bound live.
; x/y historical successful charge; i/j historical association.
(define-fun total ((u Int) (v Int) (c Int) (d Int) (a Int) (b Int)) Int (+ u v c d a b))
(define-fun good ((u Int) (v Int) (c Int) (d Int) (a Int) (b Int) (x Bool) (y Bool) (i Bool) (j Bool) (cl Bool) (r Bool)) Bool
 (and (>= cap 1) (>= u 0) (>= v 0) (>= c 0) (>= d 0) (>= a 0) (>= b 0)
      (<= (total u v c d a b) cap)
      (=> i x) (=> j y) (=> (> c 0) x) (=> (> d 0) y)
      (=> (and x (not i)) (> c 0)) (=> (and y (not j)) (> d 0))
      (=> (> a 0) i) (=> (> b 0) j)
      (=> r (and cl (= (total u v c d a b) 0)))))
(define-fun valid () Bool (or (= target 1) (= target 2)))
; 0 acquire, 1 charge, 2 deny/rollback, 3 bind, 4 settled slot return,
; 5 close, 6 release storage. 7 combined gate (observation only).
(define-fun enabled () Bool
 (or (and (= op 0) valid (not closed) (< (total u v c d a b) cap))
     (and (or (= op 1) (= op 2)) valid (> (ite (= target 1) u v) 0))
     (and (= op 3) valid (> (ite (= target 1) c d) 0))
     (and (= op 4) valid (> (ite (= target 1) a b) 0))
     (and (= op 5) (not closed))
     (and (= op 6) closed (not released) (= (total u v c d a b) 0))))
(define-fun hit ((o Int) (t Int)) Bool (and enabled (= op o) (= target t)))
(define-fun nu () Int (+ u (ite (hit 0 1) 1 0) (ite (or (hit 1 1) (hit 2 1)) (- 1) 0)))
(define-fun nv () Int (+ v (ite (hit 0 2) 1 0) (ite (or (hit 1 2) (hit 2 2)) (- 1) 0)))
(define-fun nc () Int (+ c (ite (hit 1 1) 1 0) (ite (hit 3 1) (- 1) 0)))
(define-fun nd () Int (+ d (ite (hit 1 2) 1 0) (ite (hit 3 2) (- 1) 0)))
(define-fun na () Int (+ a (ite (hit 3 1) 1 0) (ite (hit 4 1) (- 1) 0)))
(define-fun nb () Int (+ b (ite (hit 3 2) 1 0) (ite (hit 4 2) (- 1) 0)))
(define-fun nx () Bool (or x (hit 1 1)))
(define-fun ny () Bool (or y (hit 1 2)))
(define-fun ni () Bool (or i (hit 3 1)))
(define-fun nj () Bool (or j (hit 3 2)))
(define-fun ncl () Bool (or closed (and enabled (= op 5))))
(define-fun nr () Bool (or released (and enabled (= op 6))))
(define-fun gate () Bool (and (= op 7) released drained valid (ite (= target 1) (and i (not j)) (and j (not i)))))
(assert (good u v c d a b x y i j closed released))
; Initial and inductive invariant.
(push) (assert (not (good 0 0 0 0 0 0 false false false false false false))) (check-sat) (pop)
(push) (assert (not (good nu nv nc nd na nb nx ny ni nj ncl nr))) (check-sat) (pop)
; Release requires every slot free, including in-flight admissions.
(push) (assert nr) (assert (distinct (total nu nv nc nd na nb) 0)) (check-sat) (pop)
; After release, charge/bind history is complete and cannot change.
(push) (assert nr) (assert (or (distinct nx ni) (distinct ny nj))) (check-sat) (pop)
(push) (assert released) (assert (or (distinct nx x) (distinct ny y) (distinct ni i) (distinct nj j) (not nr))) (check-sat) (pop)
; Rollback cannot associate; both historical flags monotone.
(push) (assert enabled) (assert (= op 2)) (assert (or (distinct ni i) (distinct nj j) (distinct nx x) (distinct ny y))) (check-sat) (pop)
(push) (assert (or (and i (not ni)) (and j (not nj)))) (check-sat) (pop)
; Gate must reflect successful charge history, not merely caller selection.
(push) (assert gate) (assert (or (and (= target 1) (or (not x) y)) (and (= target 2) (or (not y) x)))) (check-sat) (pop)
; Witnesses: charge before binding, close during admission, exact gate.
(push) (assert (>= cap 1)) (assert enabled) (assert (hit 1 1)) (assert (not i)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 5)) (assert (> (+ c d) 0)) (check-sat) (pop)
(push) (assert gate) (assert (= target 1)) (check-sat) (pop)
; Weakened release ignoring unbound or uncharged slots, and skipped bind.
(push) (assert closed) (assert (= (+ a b u v) 0)) (assert (> (+ c d) 0)) (assert (not (good u v c d a b x y i j closed true))) (check-sat) (pop)
(push) (assert closed) (assert (= (+ a b c d) 0)) (assert (> (+ u v) 0)) (assert (not (good u v c d a b x y i j closed true))) (check-sat) (pop)
(push) (assert (= c 1)) (assert x) (assert (not i)) (assert (not (good u v 0 d a b x y i j closed released))) (check-sat) (pop)
(push) (assert released) (assert drained) (assert (= target 1)) (assert x) (assert y) (assert (= op 7)) (assert (not gate)) (check-sat) (pop)
