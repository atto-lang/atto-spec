; MODEL_ONLY: arbitrary finite physical receipt capacity after registry seal.
; Other = remaining abstract productive pool/ledger debt; no new admission.
; Trusted exact driver returns, serialized transitions; identity and source
; refinement, actual physical completion, memory order and fairness excluded.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const f Int)
(declare-const l Int)
(declare-const c Int)
(declare-const q Int)
(declare-const other Int)
(declare-const op Int)
(define-fun good ((f Int) (l Int) (c Int) (q Int) (o Int)) Bool
 (and (>= cap 0) (>= f 0) (>= l 0) (>= c 0) (>= q 0) (>= o 0)
      (= (+ f l c q) cap)))
; cancel live, settle live, settle cancelled, quarantine live,
; quarantine cancelled, independent productive pool/ledger step.
(define-fun enabled () Bool
 (or (and (= q 0) (> l 0) (or (= op 0) (= op 1)))
     (and (= q 0) (> c 0) (= op 2))
     (and (> l 0) (= op 3)) (and (> c 0) (= op 4))
     (and (> other 0) (= op 5))))
(define-fun nf () Int (+ f (ite (or (= op 1) (= op 2)) 1 0)))
(define-fun nl () Int (- l (ite (or (= op 0) (= op 1) (= op 3)) 1 0)))
(define-fun nc () Int (+ c (ite (= op 0) 1 0) (ite (or (= op 2) (= op 4)) (- 1) 0)))
(define-fun nq () Int (+ q (ite (or (= op 3) (= op 4)) 1 0)))
(define-fun no () Int (- other (ite (= op 5) 1 0)))
(define-fun retire ((l Int) (c Int) (q Int) (o Int)) Bool (= (+ l c q o) 0))
(define-fun rank ((l Int) (c Int) (q Int) (o Int)) Int (+ (* 3 l) (* 2 c) q o))
(assert (good f l c q other))
; Base and induction.
(push) (assert (not (good cap 0 0 0 0))) (check-sat) (pop)
(push) (assert enabled) (assert (not (good nf nl nc nq no))) (check-sat) (pop)
; Cancellation preserves debt; settlement exact; other progress independent.
(push) (assert enabled) (assert (= op 0)) (assert (or (distinct nf f) (distinct (+ nl nc nq) (+ l c q)))) (check-sat) (pop)
(push) (assert enabled) (assert (or (= op 1) (= op 2))) (assert (distinct (+ nl nc nq) (- (+ l c q) 1))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 5)) (assert (or (distinct nf f) (distinct nl l) (distinct nc c) (distinct nq q))) (check-sat) (pop)
; Sticky failure prevents settlement and retirement, even after other debt ends.
(push) (assert (> q 0)) (assert enabled) (assert (or (= op 0) (= op 1) (= op 2))) (check-sat) (pop)
(push) (assert (> q 0)) (assert enabled) (assert (or (< nq q) (retire nl nc nq no))) (check-sat) (pop)
; Rank and conditional clean progress (no fairness/time guarantee).
(push) (assert enabled) (assert (>= (rank nl nc nq no) (rank l c q other))) (check-sat) (pop)
(push) (assert (or (< (rank l c q other) 0) (> (rank l c q other) (+ (* 3 cap) other)))) (check-sat) (pop)
(push) (assert (distinct (retire l c q other) (= (rank l c q other) 0))) (check-sat) (pop)
(push) (assert (= q 0)) (assert (not (retire l c q other))) (assert (not (or (> l 0) (> c 0) (> other 0)))) (check-sat) (pop)
; Feasibility and weakened-gate witnesses.
(push) (assert enabled) (assert (= op 2)) (assert (retire nl nc nq no)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 4)) (assert (= other 0)) (assert (not (retire nl nc nq no))) (check-sat) (pop)
(push) (assert (= other 0)) (assert (> l 0)) (assert (not (retire l c q other))) (check-sat) (pop)
(push) (assert (= (+ l c q) 0)) (assert (> other 0)) (assert (not (retire l c q other))) (check-sat) (pop)
(push) (assert (= (+ l c other) 0)) (assert (> q 0)) (assert (not (retire l c q other))) (check-sat) (pop)
