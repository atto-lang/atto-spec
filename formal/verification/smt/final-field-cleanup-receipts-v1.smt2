; MODEL_ONLY: pending cleanup identity with nonreused monotone receipt IDs.
; A field is absent(0), live(1), pending(2), or destroyed(3).
; Serialized logical events, one construction lifecycle, no counter wrap.
; No physical concurrency, destructor failure, capacity or compiler proof.
(set-logic AUFLIA)
(declare-const N Int)
(declare-const s (Array Int Int))
(declare-const r (Array Int Int))
(declare-const next Int)
(declare-const i Int)
(declare-const j Int)
(declare-const ack Int)
(declare-const op Int) ; 0 start, 1 acknowledge, 2 cancel
(define-fun inside ((k Int)) Bool (and (<= 0 k) (< k N)))
(define-fun inv ((a (Array Int Int)) (b (Array Int Int)) (n Int)) Bool
  (and (<= 0 N) (<= 1 n)
    (forall ((k Int)) (=> (inside k)
      (and (<= 0 (select a k)) (<= (select a k) 3)
        (=> (= (select a k) 2) (and (< 0 (select b k)) (< (select b k) n)))
        (=> (distinct (select a k) 2) (= (select b k) 0)))))
    (forall ((k Int) (l Int)) (=> (and (inside k) (inside l) (distinct k l)
      (= (select a k) 2) (= (select a l) 2)) (distinct (select b k) (select b l))))))
(define-fun start () Bool (and (= op 0) (inside i) (= (select s i) 1)))
(define-fun complete () Bool (and (= op 1) (inside i) (= (select s i) 2) (= ack (select r i))))
(define-fun sn () (Array Int Int) (ite start (store s i 2) (ite complete (store s i 3) s)))
(define-fun rn () (Array Int Int) (ite start (store r i next) (ite complete (store r i 0) r)))
(define-fun nn () Int (+ next (ite start 1 0)))
(define-fun changed () Bool (or (distinct sn s) (distinct rn r) (distinct nn next)))
(assert (inv s r next))
; 10 safety obligations: preservation, nonreuse, identity and frame rules.
(push) (assert (not (inv sn rn nn))) (check-sat) (pop)
(push) (assert (and start (inside j) (= (select s j) 2) (= (select r j) next))) (check-sat) (pop)
(push) (assert (and (= op 1) (inside i) (distinct ack (select r i)) changed)) (check-sat) (pop)
(push) (assert (and (= op 1) (inside i) (distinct (select s i) 2) changed)) (check-sat) (pop)
(push) (assert (and (not (inside i)) changed)) (check-sat) (pop)
(push) (assert (and (= op 2) changed)) (check-sat) (pop)
(push) (assert (and (distinct i j) (or (distinct (select sn j) (select s j)) (distinct (select rn j) (select r j))))) (check-sat) (pop)
(push) (assert (and complete (or (distinct (select sn i) 3) (distinct (select rn i) 0)))) (check-sat) (pop)
(push) (assert (and (= op 0) (inside i) (= (select s i) 3) changed)) (check-sat) (pop)
(push) (assert (< nn next)) (check-sat) (pop)
; 4 satisfiable controls: two independent pending receipts, new start,
; matching completion and a cancellation stutter with pending debt.
; Bound only the existential controls. The safety checks above retain arbitrary N.
(assert (and (= N 2) (= i 0) (= j 1) (= next 3)))
(push) (assert (and (inside i) (inside j) (distinct i j) (= (select s i) 2) (= (select s j) 2))) (check-sat) (pop)
(push) (assert start) (check-sat) (pop)
(push) (assert complete) (check-sat) (pop)
(push) (assert (and (= op 2) (inside i) (= (select s i) 2) (not changed))) (check-sat) (pop)
