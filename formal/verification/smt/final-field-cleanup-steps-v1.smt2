; MODEL_ONLY: two independent final fields and explicit exceptional cleanup.
; Destructors are atomic, successful, nonthrowing; no destructor order claim.
(set-logic QF_LIA)
(declare-const phase Int) ; 0 building, 1 cleanup, 2 failed, 3 published
(declare-const a Bool)
(declare-const b Bool)
(declare-const da Bool)
(declare-const db Bool)
(declare-const op Int) ; 0 init A, 1 init B, 2 fail, 3 drop A, 4 drop B, 5 finish, 6 publish
(define-fun inv ((p Int) (x Bool) (y Bool) (dx Bool) (dy Bool)) Bool
  (and (<= 0 p) (<= p 3) (=> dx x) (=> dy y)
       (=> (= p 0) (and (not dx) (not dy)))
       (=> (= p 2) (and (= x dx) (= y dy)))
       (=> (= p 3) (and x y (not dx) (not dy)))))
(define-fun ia () Bool (and (= phase 0) (= op 0) (not a)))
(define-fun ib () Bool (and (= phase 0) (= op 1) (not b)))
(define-fun fail () Bool (and (= phase 0) (= op 2)))
(define-fun drop-a () Bool (and (= phase 1) (= op 3) a (not da)))
(define-fun drop-b () Bool (and (= phase 1) (= op 4) b (not db)))
(define-fun finish () Bool (and (= phase 1) (= op 5) (= a da) (= b db)))
(define-fun publish () Bool (and (= phase 0) (= op 6) a b))
(define-fun pn () Int (ite fail 1 (ite finish 2 (ite publish 3 phase))))
(define-fun an () Bool (or a ia))
(define-fun bn () Bool (or b ib))
(define-fun dan () Bool (or da drop-a))
(define-fun dbn () Bool (or db drop-b))
(assert (inv phase a b da db))
; Base and inductive preservation, including rejected operations.
(push) (assert (not (inv 0 false false false false))) (check-sat) (pop)
(push) (assert (not (inv pn an bn dan dbn))) (check-sat) (pop)
; No duplicate initialization or destruction; no destruction of uninitialized fields.
(push) (assert (or (and ia a) (and ib b))) (check-sat) (pop)
(push) (assert (or (and drop-a (or (not a) da)) (and drop-b (or (not b) db)))) (check-sat) (pop)
; Failed exit settles all initialized resources; published exit has both live fields.
(push) (assert (and (= pn 2) (or (distinct an dan) (distinct bn dbn)))) (check-sat) (pop)
(push) (assert (and (= pn 3) (not (and an bn (not dan) (not dbn))))) (check-sat) (pop)
; Cleanup rank strictly decreases on an admitted drop.
(define-fun rank ((x Bool) (y Bool) (dx Bool) (dy Bool)) Int
  (+ (ite (and x (not dx)) 1 0) (ite (and y (not dy)) 1 0)))
(push) (assert (and (or drop-a drop-b) (>= (rank an bn dan dbn) (rank a b da db)))) (check-sat) (pop)
; Terminal states stutter for every operation.
(push) (assert (and (or (= phase 2) (= phase 3)) (or (distinct pn phase) (distinct an a) (distinct bn b) (distinct dan da) (distinct dbn db)))) (check-sat) (pop)
; Mutations: early finish, duplicate drop, early publication.
(push) (assert (and (= phase 1) (= op 5) (not (= a da)))) (check-sat) (pop)
(push) (assert (and (= phase 1) (= op 3) a da)) (check-sat) (pop)
(push) (assert (and (= phase 0) (= op 6) a (not b))) (check-sat) (pop)
; Nonvacuity: either field may initialize first, partial failure, cleanup completion.
(push) (assert (and (= phase 0) (not a) (not b) ia)) (check-sat) (pop)
(push) (assert (and (= phase 0) (not a) b fail)) (check-sat) (pop)
(push) (assert (and (= phase 1) a da (not b) (not db) finish)) (check-sat) (pop)
