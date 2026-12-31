; MODEL_ONLY: optional finite descendant-admission budget after root closure.
; Not a language policy or a guarantee of external progress.
(set-logic QF_LIA)
(declare-const C Int)
(declare-const h Int)
(declare-const a Int)
(declare-const i Int)
(declare-const k Int)
(declare-const q Int)
(declare-const fuel Int)
(declare-const op Int)
(define-fun valid ((H Int) (A Int) (I Int) (K Int) (Q Int) (F Int)) Bool
 (and (>= H 0) (>= A 0) (>= I 0) (>= K 0) (>= Q 0) (>= F 0)
      (<= (+ H A I K Q) C)))
(define-fun work () Int (+ h a i k q))
; 0 allocate child, 1 launch child, 2 publish, 3 rollback,
; 4 request cancel, 5 complete, 6 complete cancelled, 7 claim, 8 finish,
; 9 denied observation. Root admission is closed throughout.
(define-fun legal () Bool
 (or (and (or (= op 0) (= op 1)) (> h 0) (< work C) (> fuel 0))
     (and (or (= op 2) (= op 3)) (> a 0))
     (and (or (= op 4) (= op 5)) (> i 0))
     (and (= op 6) (> k 0)) (and (= op 7) (> q 0))
     (and (= op 8) (> h 0)) (= op 9)))
(define-fun hn () Int (+ h (ite (= op 7) 1 (ite (= op 8) (- 1) 0))))
(define-fun an () Int (+ a (ite (= op 0) 1 (ite (or (= op 2) (= op 3)) (- 1) 0))))
(define-fun inext () Int (+ i (ite (or (= op 1) (= op 2)) 1 (ite (or (= op 4) (= op 5)) (- 1) 0))))
(define-fun kn () Int (+ k (ite (= op 4) 1 (ite (= op 6) (- 1) 0))))
(define-fun qn () Int (+ q (ite (or (= op 5) (= op 6)) 1 (ite (= op 7) (- 1) 0))))
(define-fun fn () Int (ite (or (= op 0) (= op 1)) (- fuel 1) fuel))
(define-fun rank ((H Int) (A Int) (I Int) (K Int) (Q Int) (F Int)) Int
 (+ H (* 5 A) (* 4 I) (* 3 K) (* 2 Q) (* 6 F)))
(define-fun old () Int (rank h a i k q fuel))
(define-fun new () Int (rank hn an inext kn qn fn))
(assert (and (> C 0) (valid h a i k q fuel) legal))
(push) (assert (not (valid hn an inext kn qn fn))) (check-sat) (pop)
(push) (assert (< op 9)) (assert (>= new old)) (check-sat) (pop)
(push) (assert (or (< old 0) (> old (+ (* 5 C) (* 6 fuel))))) (check-sat) (pop)
(push) (assert (> fn fuel)) (check-sat) (pop)
(push) (assert (= fuel 0)) (assert (or (= op 0) (= op 1))) (check-sat) (pop)
(push) (assert (= work 0)) (assert (< op 9)) (check-sat) (pop)
(push) (assert (= op 9)) (assert (distinct new old)) (check-sat) (pop)
(push) (assert (= op 0)) (assert (distinct new (- old 1))) (check-sat) (pop)
; Witnesses: productive child with rising slot debt, rollback, cancellation,
; finished ledger with unused fuel, and exhausted fuel with live handler.
(push) (assert (= op 0)) (assert (> (+ hn an inext kn qn) work)) (check-sat) (pop)
(push) (assert (= op 3)) (check-sat) (pop)
(push) (assert (= op 4)) (check-sat) (pop)
(push) (assert (= work 0)) (assert (> fuel 0)) (check-sat) (pop)
(push) (assert (= fuel 0)) (assert (> h 0)) (check-sat) (pop)
; Defective rule: not charging child allocation breaks strict descent.
(push) (assert (= op 0)) (assert (>= (rank hn an inext kn qn fuel) old)) (check-sat) (pop)
