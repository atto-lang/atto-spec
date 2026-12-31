; MODEL_ONLY: actor retirement ledger stage counts, not physical I/O proof.
; Closing bars root admission but a live handler can launch descendants.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const f Int)
(declare-const h Int)
(declare-const a Int)
(declare-const i Int)
(declare-const c Int)
(declare-const q Int)
(declare-const closing Bool)
(declare-const op Int)
(define-fun inv ((F Int) (H Int) (A Int) (I Int) (C Int) (Q Int)) Bool
  (and (>= F 0) (>= H 0) (>= A 0) (>= I 0) (>= C 0) (>= Q 0)
       (= (+ F H A I C Q) cap)))
; 0 root, 1 allocate, 2 publish, 3 rollback, 4 direct I/O,
; 5 cancel intent, 6 complete I/O, 7 complete cancelled I/O,
; 8 callback start, 9 handler finish, 10 close, 11 denied/stutter.
(define-fun legal () Bool
  (or (and (= op 0) (not closing) (> f 0))
      (and (or (= op 1) (= op 4)) (> h 0) (> f 0))
      (and (or (= op 2) (= op 3)) (> a 0))
      (and (or (= op 5) (= op 6)) (> i 0))
      (and (= op 7) (> c 0)) (and (= op 8) (> q 0))
      (and (= op 9) (> h 0)) (= op 10) (= op 11)))
(define-fun fn () Int (+ f (ite (or (= op 0) (= op 1) (= op 4)) (- 1) (ite (or (= op 3) (= op 9)) 1 0))))
(define-fun hn () Int (+ h (ite (or (= op 0) (= op 8)) 1 (ite (= op 9) (- 1) 0))))
(define-fun an () Int (+ a (ite (= op 1) 1 (ite (or (= op 2) (= op 3)) (- 1) 0))))
(define-fun inext () Int (+ i (ite (or (= op 2) (= op 4)) 1 (ite (or (= op 5) (= op 6)) (- 1) 0))))
(define-fun cn () Int (+ c (ite (= op 5) 1 (ite (= op 7) (- 1) 0))))
(define-fun qn () Int (+ q (ite (or (= op 6) (= op 7)) 1 (ite (= op 8) (- 1) 0))))
(define-fun closedn () Bool (or closing (= op 10)))
(assert (and (> cap 0) (inv f h a i c q) legal))
; Conservation and no root after closing.
(push) (assert (not (inv fn hn an inext cn qn))) (check-sat) (pop)
(push) (assert closing) (assert (= op 0)) (check-sat) (pop)
; Cancel intent preserves occupied slots and moves exactly one credit.
(push) (assert (= op 5)) (assert (or (distinct fn f) (distinct cn (+ c 1)) (distinct inext (- i 1)))) (check-sat) (pop)
; Closing is sticky; a closed empty ledger cannot regain debt.
(push) (assert closing) (assert (not closedn)) (check-sat) (pop)
(push) (assert closing) (assert (= f cap)) (assert (distinct fn cap)) (check-sat) (pop)
; Retirement requires all stages empty (byte debt is a separate guard).
(push) (assert (= f cap)) (assert (> (+ h a i c q) 0)) (check-sat) (pop)
; Allocation rollback returns one credit; publication retains it.
(push) (assert (= op 3)) (assert (distinct fn (+ f 1))) (check-sat) (pop)
(push) (assert (= op 2)) (assert (distinct fn f)) (check-sat) (pop)
; Witnesses for live descendants after close, cancellation and rollback.
(push) (assert closing) (assert (= op 1)) (assert (< fn f)) (check-sat) (pop)
(push) (assert closing) (assert (= op 4)) (assert (< fn f)) (check-sat) (pop)
(push) (assert (= op 5)) (check-sat) (pop)
(push) (assert (= op 3)) (check-sat) (pop)
(push) (assert closing) (assert (= f cap)) (check-sat) (pop)
; Counterexample to ignoring allocating and cancelled I/O in zero check.
(push) (assert closing) (assert (= (+ h i c q) 0)) (assert (> a 0)) (check-sat) (pop)
(push) (assert closing) (assert (= (+ h a i q) 0)) (assert (> c 0)) (check-sat) (pop)
