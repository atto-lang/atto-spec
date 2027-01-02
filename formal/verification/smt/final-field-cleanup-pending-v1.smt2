; MODEL_ONLY: split destructor start/completion, finite cardinality, one pending debt.
; Receipt identity is abstract: the caller must independently establish freshness.
; No destructor fairness, compiler lowering, failure of a destructor, or concurrency claim.
(set-logic QF_LIA)
(declare-const N Int)
(declare-const p Int) ; 0 constructing, 1 cleanup, 2 failed, 3 published
(declare-const A Int)
(declare-const D Int)
(declare-const pending Bool)
(declare-const receipt Int)
(declare-const next-id Int)
(declare-const ack Int)
(declare-const op Int) ; 0 init, 1 abort, 2 start drop, 3 ack, 4 finish, 5 publish, 6 cancel
(define-fun inv ((q Int) (a Int) (d Int) (b Bool) (r Int) (n Int)) Bool
  (and (<= 0 N) (<= 0 q) (<= q 3) (<= 0 d) (<= d a) (<= a N)
       (<= 1 n) (=> b (and (= q 1) (< d a) (< 0 r) (< r n)))
       (=> (not b) (= r 0))
       (=> (= q 0) (= d 0)) (=> (= q 2) (= a d))
       (=> (= q 3) (and (= a N) (= d 0)))))
(define-fun init () Bool (and (= p 0) (= op 0) (< A N)))
(define-fun abort () Bool (and (= p 0) (or (= op 1) (= op 6))))
(define-fun start () Bool (and (= p 1) (= op 2) (not pending) (< D A)))
(define-fun complete () Bool (and (= p 1) (= op 3) pending (= ack receipt)))
(define-fun finish () Bool (and (= p 1) (= op 4) (not pending) (= A D)))
(define-fun publish () Bool (and (= p 0) (= op 5) (= A N)))
(define-fun pn () Int (ite abort 1 (ite finish 2 (ite publish 3 p))))
(define-fun an () Int (+ A (ite init 1 0)))
(define-fun dn () Int (+ D (ite complete 1 0)))
(define-fun bn () Bool (or start (and pending (not complete))))
(define-fun rn () Int (ite start next-id (ite complete 0 receipt)))
(define-fun nn () Int (+ next-id (ite start 1 0)))
(define-fun rank ((q Int) (a Int) (d Int) (b Bool)) Int
  (ite (= q 1) (- (+ (* 2 (- a d)) 1) (ite b 1 0)) 0))
(assert (inv p A D pending receipt next-id))
; 10 UNSAT: base, preservation, no duplicate start, wrong ack is stutter,
; cancel preserves debt, finish/publish safety, rank decreases, bound, terminal stutter.
(push) (assert (not (inv 0 0 0 false 0 1))) (check-sat) (pop)
(push) (assert (not (inv pn an dn bn rn nn))) (check-sat) (pop)
(push) (assert (and pending start)) (check-sat) (pop)
(push) (assert (and (= op 3) (distinct ack receipt)
  (or (distinct pn p) (distinct an A) (distinct dn D) (distinct bn pending) (distinct rn receipt) (distinct nn next-id)))) (check-sat) (pop)
(push) (assert (and (= p 1) (= op 6)
  (or (distinct pn p) (distinct an A) (distinct dn D) (distinct bn pending) (distinct rn receipt) (distinct nn next-id)))) (check-sat) (pop)
(push) (assert (and (= pn 2) (or bn (distinct an dn)))) (check-sat) (pop)
(push) (assert (and (= pn 3) (or bn (distinct an N) (distinct dn 0)))) (check-sat) (pop)
(push) (assert (and (or start complete finish) (distinct (rank pn an dn bn) (- (rank p A D pending) 1)))) (check-sat) (pop)
(push) (assert (and (= p 1) (or (< (rank p A D pending) 1) (> (rank p A D pending) (+ (* 2 N) 1))))) (check-sat) (pop)
(push) (assert (and (or (= p 2) (= p 3))
  (or (distinct pn p) (distinct an A) (distinct dn D) (distinct bn pending) (distinct rn receipt) (distinct nn next-id)))) (check-sat) (pop)
; 4 SAT: real start, matching completion, cancellation with debt, premature finish mutation.
(push) (assert (and (> N 2) start)) (check-sat) (pop)
(push) (assert complete) (check-sat) (pop)
(push) (assert (and (= p 1) (= op 6) pending bn)) (check-sat) (pop)
(push) (assert (and (= p 1) pending (not (inv 2 A D pending receipt next-id)))) (check-sat) (pop)
