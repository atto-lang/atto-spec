; MODEL_ONLY: arbitrary finite resource count and bounded outstanding destructors.
; P counts starts awaiting acknowledgement; D counts completed destruction.
; Start and acknowledgement require independent valid resource/receipt identity.
; Serialized transitions only; no physical concurrency, fairness or compiler claim.
(set-logic QF_LIA)
(declare-const N Int)
(declare-const C Int)
(declare-const q Int)
(declare-const A Int)
(declare-const D Int)
(declare-const P Int)
(declare-const op Int) ; init, abort, start, ack, finish, publish, cancel
(declare-const valid-start Bool)
(declare-const valid-ack Bool)
(define-fun inv ((s Int) (a Int) (d Int) (p Int)) Bool
  (and (<= 0 N) (<= 1 C) (<= 0 s) (<= s 3)
       (<= 0 d) (<= 0 p) (<= p C) (<= (+ d p) a) (<= a N)
       (=> (= s 0) (and (= d 0) (= p 0)))
       (=> (= s 2) (and (= a d) (= p 0)))
       (=> (= s 3) (and (= a N) (= d 0) (= p 0)))))
(define-fun init () Bool (and (= q 0) (= op 0) (< A N)))
(define-fun abort () Bool (and (= q 0) (or (= op 1) (= op 6))))
(define-fun start () Bool (and (= q 1) (= op 2) valid-start (< (+ D P) A) (< P C)))
(define-fun ack () Bool (and (= q 1) (= op 3) valid-ack (> P 0)))
(define-fun finish () Bool (and (= q 1) (= op 4) (= A D) (= P 0)))
(define-fun publish () Bool (and (= q 0) (= op 5) (= A N)))
(define-fun qn () Int (ite abort 1 (ite finish 2 (ite publish 3 q))))
(define-fun an () Int (+ A (ite init 1 0)))
(define-fun dn () Int (+ D (ite ack 1 0)))
(define-fun pn () Int (+ P (ite start 1 0) (ite ack (- 1) 0)))
(define-fun rank ((s Int) (a Int) (d Int) (p Int)) Int
  (ite (= s 1) (- (+ (* 2 (- a d)) 1) p) 0))
(define-fun changed () Bool (or (distinct qn q) (distinct an A) (distinct dn D) (distinct pn P)))
(assert (inv q A D P))
; Twelve safety obligations, followed by four satisfiability controls.
(push) (assert (not (inv 0 0 0 0))) (check-sat) (pop)
(push) (assert (not (inv qn an dn pn))) (check-sat) (pop)
(push) (assert (and (= op 2) (not valid-start) changed)) (check-sat) (pop)
(push) (assert (and (= op 3) (not valid-ack) changed)) (check-sat) (pop)
(push) (assert (and (= P C) start)) (check-sat) (pop)
(push) (assert (and (= (+ D P) A) start)) (check-sat) (pop)
(push) (assert (and (= q 1) (= op 6) changed)) (check-sat) (pop)
(push) (assert (and (= qn 2) (or (distinct an dn) (distinct pn 0)))) (check-sat) (pop)
(push) (assert (and (= qn 3) (or (distinct an N) (distinct dn 0) (distinct pn 0)))) (check-sat) (pop)
(push) (assert (and (or start ack finish) (distinct (rank qn an dn pn) (- (rank q A D P) 1)))) (check-sat) (pop)
(push) (assert (and (= q 1) (or (< (rank q A D P) 1) (> (rank q A D P) (+ (* 2 N) 1))))) (check-sat) (pop)
(push) (assert (and (or (= q 2) (= q 3)) changed)) (check-sat) (pop)
; Multiple outstanding operations are genuinely reachable in the abstraction.
(push) (assert (and (> C 1) (> P 1) ack)) (check-sat) (pop)
(push) (assert (and (> C 1) (= P 1) start)) (check-sat) (pop)
(push) (assert (and (= q 1) (> P 0) (= op 6) (not changed))) (check-sat) (pop)
; Weakened finish guard violates the invariant with pending debt.
(push) (assert (and (= q 1) (> P 0) (not (inv 2 A D P)))) (check-sat) (pop)
