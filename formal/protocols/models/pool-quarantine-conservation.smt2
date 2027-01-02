; MODEL_ONLY: selected pool, arbitrary positive capacity, trusted exact returns.
; Rust sticky quarantine: abandonment drops one physical buffer, but retains
; its logical debt and excludes the quarantined slot from future admission.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const f Int)
(declare-const l Int)
(declare-const q Int)
(declare-const h Int)
(declare-const closed Bool)
(declare-const released Bool)
(declare-const op Int)
(define-fun good ((f Int) (l Int) (q Int) (h Int) (c Bool) (r Bool)) Bool
 (and (> cap 0) (>= f 0) (>= l 0) (>= q 0) (>= h 0)
      (ite r (and c (= f 0) (= l 0) (= q 0)) (= (+ f l q) cap))))
; acquire, settle, abandon, close, release, finish handler.
(define-fun enabled () Bool
 (or (and (= op 0) (not closed) (> h 0) (> f 0))
     (and (or (= op 1) (= op 2)) (> l 0))
     (and (= op 3) (not closed))
     (and (= op 4) closed (not released) (= l 0) (= q 0))
     (and (= op 5) (> h 0))))
(define-fun nf () Int (ite (= op 4) 0 (+ f (ite (= op 0) (- 1) 0) (ite (= op 1) 1 0))))
(define-fun nl () Int (+ l (ite (= op 0) 1 0) (ite (or (= op 1) (= op 2)) (- 1) 0)))
(define-fun nq () Int (+ q (ite (= op 2) 1 0)))
(define-fun nh () Int (- h (ite (= op 5) 1 0)))
(define-fun nc () Bool (or closed (= op 3)))
(define-fun nr () Bool (or released (= op 4)))
(define-fun gate ((l Int) (q Int) (h Int) (c Bool) (r Bool)) Bool
 (and c r (= (+ l q h) 0)))
(define-fun rank ((l Int) (q Int) (h Int) (r Bool)) Int (+ (* 2 l) q h (ite r 0 1)))
(assert (good f l q h closed released))
; Preservation and exact logical/physical debits.
(push) (assert enabled) (assert (not (good nf nl nq nh nc nr))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert (or (distinct (+ nl nq) (+ l q)) (distinct nf f))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 1)) (assert (distinct (+ nl nq) (- (+ l q) 1))) (check-sat) (pop)
(push) (assert enabled) (assert (> q 0)) (assert (or (< nq q) nr (gate nl nq nh nc nr))) (check-sat) (pop)
; Sealing prevents new admission; release is irreversible.
(push) (assert closed) (assert enabled) (assert (= op 0)) (check-sat) (pop)
(push) (assert released) (assert enabled) (assert (or (not nr) (distinct nf 0) (distinct nl 0) (distinct nq 0))) (check-sat) (pop)
; Post-seal progress rank; zero iff clean retirement gate.
(push) (assert closed) (assert enabled) (assert (>= (rank nl nq nh nr) (rank l q h released))) (check-sat) (pop)
(push) (assert closed) (assert (distinct (gate l q h closed released) (= (rank l q h released) 0))) (check-sat) (pop)
; Feasibility: clean release, quarantine blocks even after all workers return.
(push) (assert enabled) (assert (= op 4)) (assert (= h 0)) (assert (gate nl nq nh nc nr)) (check-sat) (pop)
(push) (assert closed) (assert (= l 0)) (assert (= h 0)) (assert (> q 0)) (assert (not enabled)) (assert (not (gate l q h closed released))) (check-sat) (pop)
; Weakened-rule witnesses: refund quarantined slot; release with quarantine.
(push) (assert (= op 2)) (assert enabled) (assert (not (good (+ nf 1) nl nq nh nc nr))) (check-sat) (pop)
(push) (assert closed) (assert (= l 0)) (assert (> q 0)) (assert (not (good 0 l q h closed true))) (check-sat) (pop)
