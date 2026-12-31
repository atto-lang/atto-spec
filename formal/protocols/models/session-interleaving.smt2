; Two atomic host-ledger operations. Abstract trusted identity and reply facts.
; Phase: 0 prepared, 1 admitted, 2 committed, 3 retired, 4 successor owned.
; Op: 0 commit, 1 cancel, 2 reply. Receipt: 0 denied, 1 accepted,
; 2 not admitted, 3 outcome unknown, 4 committed cancellation.
(set-logic QF_AUFLIA)
(declare-const slots (Array Int Int))
(declare-const a Int)
(declare-const b Int)
(declare-const x Int)
(declare-const y Int)
(declare-const auth_a Bool)
(declare-const auth_b Bool)
(define-fun valid ((p Int)) Bool (and (<= 0 p) (<= p 4)))
(define-fun receipt ((p Int) (op Int) (auth Bool)) Int
  (ite (not auth) 0
    (ite (= op 0) (ite (= p 1) 1 0)
      (ite (= op 1) (ite (= p 0) 2 (ite (= p 1) 3 (ite (= p 2) 4 0)))
        (ite (and (= op 2) (= p 2)) 1 0)))))
(define-fun phase ((p Int) (op Int) (auth Bool)) Int
  (ite (= (receipt p op auth) 0) p (ite (= op 0) 2 (ite (= op 1) 3 4))))
(define-fun step ((s (Array Int Int)) (i Int) (op Int) (auth Bool)) (Array Int Int)
  (store s i (phase (select s i) op auth)))
(define-fun ab () (Array Int Int) (step (step slots a x auth_a) b y auth_b))
(define-fun ba () (Array Int Int) (step (step slots b y auth_b) a x auth_a))
(assert (and (valid (select slots a)) (valid (select slots b)) (<= 0 x) (<= x 2) (<= 0 y) (<= y 2)))
; Different slots commute, including observed receipts.
(push) (assert (distinct a b)) (assert (distinct ab ba)) (check-sat) (pop)
(push) (assert (distinct a b)) (assert (distinct (receipt (select slots a) x auth_a) (receipt (select (step slots b y auth_b) a) x auth_a))) (check-sat) (pop)
; Same committed slot: reply and cancel have exactly one winner in either order.
(push) (assert (= a b)) (assert (= (select slots a) 2)) (assert (= x 2)) (assert (= y 1)) (assert auth_a) (assert auth_b)
(assert (or (distinct (receipt (select slots a) x auth_a) 1) (distinct (receipt (select (step slots a x auth_a) b) y auth_b) 0) (distinct (select ab a) 4))) (check-sat) (pop)
(push) (assert (= a b)) (assert (= (select slots a) 2)) (assert (= x 2)) (assert (= y 1)) (assert auth_a) (assert auth_b)
(assert (or (distinct (receipt (select slots b) y auth_b) 4) (distinct (receipt (select (step slots b y auth_b) a) x auth_a) 0) (distinct (select ba a) 3))) (check-sat) (pop)
; Same admitted slot: commit first reports committed; cancel first reports unknown.
(push) (assert (= a b)) (assert (= (select slots a) 1)) (assert (= x 0)) (assert (= y 1)) (assert auth_a) (assert auth_b)
(assert (or (distinct (receipt (select (step slots a x auth_a) b) y auth_b) 4) (distinct (select ab a) 3))) (check-sat) (pop)
(push) (assert (= a b)) (assert (= (select slots a) 1)) (assert (= x 0)) (assert (= y 1)) (assert auth_a) (assert auth_b)
(assert (or (distinct (receipt (select slots b) y auth_b) 3) (distinct (receipt (select (step slots b y auth_b) a) x auth_a) 0) (distinct (select ba a) 3))) (check-sat) (pop)
; An unauthenticated operation changes no state.
(push) (assert (not auth_a)) (assert (distinct (step slots a x auth_a) slots)) (check-sat) (pop)
; Nonvacuity: disjoint admitted commits, same committed race, same admitted race.
(push) (assert (distinct a b)) (assert (= x 0)) (assert (= y 0)) (assert auth_a) (assert auth_b) (assert (= (select slots a) 1)) (assert (= (select slots b) 1)) (check-sat) (pop)
(push) (assert (= a b)) (assert (= x 2)) (assert (= y 1)) (assert auth_a) (assert auth_b) (assert (= (select slots a) 2)) (check-sat) (pop)
(push) (assert (= a b)) (assert (= x 0)) (assert (= y 1)) (assert auth_a) (assert auth_b) (assert (= (select slots a) 1)) (check-sat) (pop)
; Counterexample to a mutant which reuses a cached pre-reply cancellation receipt.
(push) (assert (= a b)) (assert (= x 2)) (assert (= y 1)) (assert auth_a) (assert auth_b) (assert (= (select slots a) 2))
(assert (distinct (receipt (select slots b) y auth_b) (receipt (select (step slots a x auth_a) b) y auth_b))) (check-sat) (pop)
; Counterexample to a mutant which skips identity checks.
(push) (assert (not auth_a)) (assert (= x 2)) (assert (= (select slots a) 2))
(assert (distinct (step slots a x true) (step slots a x auth_a))) (check-sat) (pop)
