; MODEL_ONLY: arbitrary finite fixed pool membership after admission seal.
; One selected pool plus aggregate peer projection; physical returns trusted.
; Abandonment releases the physical slot but retains logical debt forever.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const p Int)
(declare-const cap Int)
(declare-const l Int)
(declare-const q Int)
(declare-const po Int)
(declare-const pc Int)
(declare-const pr Int)
(declare-const pl Int)
(declare-const pq Int)
(declare-const e Int)
(declare-const op Int)
; Selected pool phase: 0 open, 1 closed, 2 released.
; Peer pool counts and peer physical/logical debts remain fixed in a step.
(define-fun good ((s Int) (a Int) (b Int) (ext Int)) Bool
 (and (>= n 1) (<= 0 s 2) (>= cap 1) (<= 0 a cap) (>= b 0) (>= ext 0)
      (>= po 0) (>= pc 0) (>= pr 0) (= (+ po pc pr) (- n 1))
      (>= pl 0) (>= pq 0) (=> (= (+ po pc) 0) (= pl 0))
      (=> (= s 2) (= a 0))))
; close, settle exact lease, abandon exact lease, release drained storage, settle external.
(define-fun enabled () Bool
 (or (and (= op 0) (= p 0))
     (and (or (= op 1) (= op 2)) (> l 0))
     (and (= op 3) (= p 1) (= l 0))
     (and (= op 4) (> e 0))))
(define-fun np () Int (ite (= op 0) 1 (ite (= op 3) 2 p)))
(define-fun nl () Int (- l (ite (or (= op 1) (= op 2)) 1 0)))
(define-fun nq () Int (+ q (ite (= op 2) 1 0)))
(define-fun ne () Int (- e (ite (= op 4) 1 0)))
(define-fun rank ((s Int) (a Int) (b Int) (ext Int)) Int
 (+ (- 2 s) (* 2 po) pc (* 2 (+ a pl)) b pq ext))
(define-fun retire ((s Int) (a Int) (b Int) (ext Int)) Bool
 (and (= s 2) (= pr (- n 1)) (= (+ a pl b pq ext) 0)))
(assert (good p l q e))
; Induction, exact physical debit, abandonment conservation, independent external debt.
(push) (assert enabled) (assert (not (good np nl nq ne))) (check-sat) (pop)
(push) (assert enabled) (assert (distinct (- l nl) (ite (or (= op 1) (= op 2)) 1 0))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert (distinct (+ nl nq) (+ l q))) (check-sat) (pop)
(push) (assert enabled) (assert (distinct (- e ne) (ite (= op 4) 1 0))) (check-sat) (pop)
; Positive rank, strict progress even on abandonment, bounded initial rank.
(push) (assert enabled) (assert (>= (rank np nl nq ne) (rank p l q e))) (check-sat) (pop)
(push) (assert (or (< (rank p l q e) 0) (> (rank p l q e) (+ (* 2 n) (* 2 (+ l pl)) q pq e)))) (check-sat) (pop)
(push) (assert (distinct (retire p l q e) (= (rank p l q e) 0))) (check-sat) (pop)
; Abandoned debt is monotone and blocks even when all physical slots are returned.
(push) (assert enabled) (assert (> (+ q pq) 0)) (assert (retire np nl nq ne)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 3)) (assert (> l 0)) (check-sat) (pop)
; Enabled clean settlement; abandoned storage may release but never retire.
(push) (assert enabled) (assert (= op 1)) (assert (> l 1)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 3)) (assert (> q 0)) (assert (not (retire np nl nq ne))) (check-sat) (pop)
; Defective release ignoring leases, ignoring peer storage, ignoring abandoned debt.
(push) (assert (= p 1)) (assert (> l 0)) (assert (not (good 2 l q e))) (check-sat) (pop)
(push) (assert (= p 2)) (assert (= (+ l pl q pq e) 0)) (assert (< pr (- n 1))) (assert (not (retire p l q e))) (check-sat) (pop)
(push) (assert (= p 2)) (assert (= pr (- n 1))) (assert (= (+ l pl e) 0)) (assert (> (+ q pq) 0)) (assert (not (retire p l q e))) (check-sat) (pop)
