; MODEL_ONLY: pool leases and ledger credits are distinct resources.
; Pending lease precedes admission; returned lease precedes ledger refund.
; Abandoned admitted work may strand a credit; it is not successful settlement.
(set-logic QF_LIA)
(declare-const C Int)
(declare-const L Int)
(declare-const f Int)
(declare-const p Int)
(declare-const b Int)
(declare-const r Int)
(declare-const s Int)
(declare-const op Int)
(define-fun inv ((F Int) (P Int) (B Int) (R Int) (S Int)) Bool
 (and (>= F 0) (>= P 0) (>= B 0) (>= R 0) (>= S 0)
 (= (+ F P B) C) (<= (+ B R S) L)))
; 0 acquire, 1 admit, 2 rollback, 3 physical return, 4 refund,
; 5 abandon after stopped access, 6 denied/stutter.
(define-fun legal () Bool (or (and (= op 0) (> f 0))
 (and (= op 1) (> p 0) (< (+ b r s) L))
 (and (= op 2) (> p 0)) (and (or (= op 3) (= op 5)) (> b 0))
 (and (= op 4) (> r 0)) (= op 6)))
(define-fun fn () Int (+ f (ite (= op 0) (- 1) (ite (or (= op 2) (= op 3) (= op 5)) 1 0))))
(define-fun pn () Int (+ p (ite (= op 0) 1 (ite (or (= op 1) (= op 2)) (- 1) 0))))
(define-fun bn () Int (+ b (ite (= op 1) 1 (ite (or (= op 3) (= op 5)) (- 1) 0))))
(define-fun rn () Int (+ r (ite (= op 3) 1 (ite (= op 4) (- 1) 0))))
(define-fun sn () Int (+ s (ite (= op 5) 1 0)))
(define-fun debt () Int (+ b r s))
(define-fun debtn () Int (+ bn rn sn))
(assert (and (> C 0) (> L 0) (inv f p b r s) legal))
; Preservation, rollback, return before refund, stranded debt.
(push) (assert (not (inv fn pn bn rn sn))) (check-sat) (pop)
(push) (assert (= op 2)) (assert (distinct debtn debt)) (check-sat) (pop)
(push) (assert (= op 3)) (assert (or (distinct debtn debt) (distinct fn (+ f 1)))) (check-sat) (pop)
(push) (assert (= op 4)) (assert (or (distinct debtn (- debt 1)) (distinct fn f))) (check-sat) (pop)
(push) (assert (= op 5)) (assert (or (distinct debtn debt) (distinct sn (+ s 1)))) (check-sat) (pop)
(push) (assert (< sn s)) (check-sat) (pop)
(push) (assert (= debtn 0)) (assert (> (+ bn rn sn) 0)) (check-sat) (pop)
(push) (assert (= op 6)) (assert (or (distinct fn f) (distinct pn p) (distinct bn b) (distinct rn r) (distinct sn s))) (check-sat) (pop)
; Witnesses: uncharged leases, reusable storage with refund or stranded debt,
; reuse during outstanding prior refund, rollback, true zero.
(push) (assert (= debt 0)) (assert (> p 0)) (check-sat) (pop)
(push) (assert (= f C)) (assert (> r 0)) (check-sat) (pop)
(push) (assert (= f C)) (assert (> s 0)) (check-sat) (pop)
(push) (assert (= op 0)) (assert (> r 0)) (check-sat) (pop)
(push) (assert (= op 2)) (check-sat) (pop)
(push) (assert (= f C)) (assert (= debt 0)) (check-sat) (pop)
; Counterexample: refunding before physical return violates the lease-credit relation.
(push) (assert (= op 3)) (assert (not (inv f p (- b 1) r s))) (check-sat) (pop)
