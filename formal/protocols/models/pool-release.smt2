; MODEL_ONLY: fixed pool, closed admission, backing reference release.
; Logical debt is independent of backing storage after leases return.
(set-logic QF_LIA)
(declare-const C Int)
(declare-const free Int)
(declare-const live Int)
(declare-const debt Int)
(declare-const closed Bool)
(declare-const backed Bool)
(declare-const op Int)
; 0 acquire, 1 return, 2 close, 3 release backing, 4 settle debt, 5 stutter.
(define-fun inv ((f Int) (l Int) (d Int) (c Bool) (b Bool)) Bool
 (and (>= f 0) (>= l 0) (>= d 0) (= (+ f l) C)
      (or b (and c (= l 0)))))
(define-fun legal () Bool
 (or (and (= op 0) (not closed) (> free 0))
     (and (= op 1) (> live 0)) (= op 2)
     (and (= op 3) closed (= live 0))
     (and (= op 4) (> debt 0)) (= op 5)))
(define-fun fn () Int (+ free (ite (= op 0) (- 1) (ite (= op 1) 1 0))))
(define-fun ln () Int (+ live (ite (= op 0) 1 (ite (= op 1) (- 1) 0))))
(define-fun dn () Int (ite (= op 4) (- debt 1) debt))
(define-fun cn () Bool (or closed (= op 2)))
(define-fun bn () Bool (and backed (distinct op 3)))
(assert (and (> C 0) (inv free live debt closed backed) legal))
; Eight invariants, including stable absence of backing and no debt refund.
(push) (assert (not (inv fn ln dn cn bn))) (check-sat) (pop)
(push) (assert closed) (assert (not cn)) (check-sat) (pop)
(push) (assert closed) (assert (> ln live)) (check-sat) (pop)
(push) (assert (not backed)) (assert bn) (check-sat) (pop)
(push) (assert (= op 3)) (assert (or bn (distinct dn debt) (distinct fn free) (distinct ln live))) (check-sat) (pop)
(push) (assert (= op 3)) (assert (or (not closed) (> live 0))) (check-sat) (pop)
(push) (assert closed) (assert (= live 0)) (assert (distinct ln 0)) (check-sat) (pop)
(push) (assert (not bn)) (assert (> ln 0)) (check-sat) (pop)
; Witnesses: legal release with stranded debt, idempotent release,
; open/active guards necessary, and physical return before logical settlement.
(push) (assert (= op 3)) (assert backed) (assert (> debt 0)) (check-sat) (pop)
(push) (assert (= op 3)) (assert (not backed)) (check-sat) (pop)
(push) (assert (not closed)) (assert (= live 0)) (assert backed) (check-sat) (pop)
(push) (assert closed) (assert (> live 0)) (check-sat) (pop)
(push) (assert (= op 1)) (assert (= live 1)) (assert (> debt 0)) (assert (= ln 0)) (check-sat) (pop)
