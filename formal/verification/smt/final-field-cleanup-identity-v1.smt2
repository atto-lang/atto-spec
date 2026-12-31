; MODEL_ONLY: arbitrary finite field identity, atomic successful destructors.
; Status per field: 0 absent, 1 live, 2 destroyed. No order or fairness claim.
; This array model does not prove correspondence to compiler IR or the count model.
(set-logic AUFLIA)
(declare-const N Int)
(declare-const p Int) ; 0 building, 1 cleanup, 2 failed, 3 published
(declare-const s (Array Int Int))
(declare-const i Int)
(declare-const j Int)
(declare-const op Int) ; 0 init, 1 abort, 2 drop, 3 finish, 4 publish
(define-fun within ((k Int)) Bool (and (<= 0 k) (< k N)))
(define-fun all-live ((a (Array Int Int))) Bool
  (forall ((k Int)) (=> (within k) (= (select a k) 1))))
(define-fun no-live ((a (Array Int Int))) Bool
  (forall ((k Int)) (=> (within k) (not (= (select a k) 1)))))
(define-fun inv ((q Int) (a (Array Int Int))) Bool
  (and (<= 0 N) (<= 0 q) (<= q 3)
       (forall ((k Int)) (=> (within k)
         (and (<= 0 (select a k)) (<= (select a k) 2)
              (=> (= q 0) (not (= (select a k) 2)))
              (=> (= q 2) (not (= (select a k) 1)))
              (=> (= q 3) (= (select a k) 1)))))))
(define-fun init () Bool (and (= p 0) (= op 0) (within i) (= (select s i) 0)))
(define-fun abort () Bool (and (= p 0) (= op 1)))
(define-fun drop () Bool (and (= p 1) (= op 2) (within i) (= (select s i) 1)))
(define-fun finish () Bool (and (= p 1) (= op 3) (no-live s)))
(define-fun publish () Bool (and (= p 0) (= op 4) (all-live s)))
(define-fun pn () Int (ite abort 1 (ite finish 2 (ite publish 3 p))))
(define-fun sn () (Array Int Int) (ite init (store s i 1) (ite drop (store s i 2) s)))
(assert (inv p s))
; 10 UNSAT: initial invariant, induction, monotonic status, frame, invalid
; index, duplicate init/drop, terminal stutter, successful and failed exits.
(push) (assert (not (inv 0 ((as const (Array Int Int)) 0)))) (check-sat) (pop)
(push) (assert (not (inv pn sn))) (check-sat) (pop)
(push) (assert (and (within j) (< (select sn j) (select s j)))) (check-sat) (pop)
(push) (assert (and (distinct j i) (distinct (select sn j) (select s j)))) (check-sat) (pop)
(push) (assert (and (not (within i)) (distinct sn s))) (check-sat) (pop)
(push) (assert (and (= p 0) (= op 0) (within i) (distinct (select s i) 0) (distinct sn s))) (check-sat) (pop)
(push) (assert (and (= p 1) (= op 2) (within i) (distinct (select s i) 1) (distinct sn s))) (check-sat) (pop)
(push) (assert (and (or (= p 2) (= p 3)) (or (distinct pn p) (distinct sn s)))) (check-sat) (pop)
(push) (assert (and (= pn 3) (within j) (distinct (select sn j) 1))) (check-sat) (pop)
(push) (assert (and (= pn 2) (within j) (= (select sn j) 1))) (check-sat) (pop)
; Three SAT weakened guards that violate a successor invariant or frame rule.
(push) (assert (and (= p 0) (= op 4) (within j) (= (select s j) 0) (not (inv 3 s)))) (check-sat) (pop)
(push) (assert (and (= p 1) (= op 3) (within j) (= (select s j) 1) (not (inv 2 s)))) (check-sat) (pop)
(push) (assert (and (= p 1) (= op 2) (within i) (= (select s i) 1) (within j) (distinct i j) (= (select s j) 1) (distinct (select (store (store s i 2) j 2) j) (select s j)))) (check-sat) (pop)
; Three SAT positive controls including zero-field publication and N>2.
(push) (assert (and (= N 0) publish)) (check-sat) (pop)
(push) (assert (and (> N 2) init)) (check-sat) (pop)
(push) (assert (and (> N 2) drop)) (check-sat) (pop)
