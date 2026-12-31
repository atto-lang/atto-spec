; MODEL_ONLY: serialized two-actor tenant shutdown, arbitrary finite pin cap.
; Authenticated exact owner settlement is an abstract input, not a ticket proof.
; No actual transport, weak memory, scheduler, or implementation refinement.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const a Int)
(declare-const b Int)
(declare-const total Int)
(declare-const aliveA Bool)
(declare-const aliveB Bool)
(declare-const phase Int)
(declare-const op Int)
(declare-const target Int)
(declare-const exact Bool)
; phase 0 running, 1 quiescing, 2 stopped. op 0 pin, 1 settle,
; 2 begin shutdown, 3 retire actor, 4 complete shutdown.
(define-fun inv ((p Int) (q Int) (t Int) (la Bool) (lb Bool) (s Int)) Bool
 (and (>= cap 0) (<= 0 p) (<= 0 q) (= t (+ p q)) (<= t cap)
      (=> (not la) (= p 0)) (=> (not lb) (= q 0)) (<= 0 s 2)
      (=> (= s 2) (and (not la) (not lb) (= t 0)))))
(define-fun valid () Bool (or (= target 0) (= target 1)))
(define-fun selected () Int (ite (= target 0) a b))
(define-fun alive () Bool (ite (= target 0) aliveA aliveB))
(define-fun pin () Bool (and (= op 0) (= phase 0) valid alive (< total cap)))
(define-fun settle () Bool (and (= op 1) valid alive exact (> selected 0)))
(define-fun close () Bool (and (= op 2) (= phase 0)))
(define-fun retire () Bool (and (= op 3) valid alive (= selected 0)))
(define-fun stop () Bool (and (= op 4) (= phase 1) (not aliveA) (not aliveB) (= total 0)))
(define-fun delta () Int (ite pin 1 (ite settle (- 1) 0)))
(define-fun na () Int (+ a (ite (= target 0) delta 0)))
(define-fun nb () Int (+ b (ite (= target 1) delta 0)))
(define-fun nt () Int (+ total delta))
(define-fun nla () Bool (and aliveA (not (and retire (= target 0)))))
(define-fun nlb () Bool (and aliveB (not (and retire (= target 1)))))
(define-fun ns () Int (ite close 1 (ite stop 2 phase)))
(assert (inv a b total aliveA aliveB phase))
; Initial state and inductive preservation.
(push) (assert (not (inv 0 0 0 true true 0))) (check-sat) (pop)
(push) (assert (not (inv na nb nt nla nlb ns))) (check-sat) (pop)
; Phase monotonic, no new pins during quiescence, and closure preserves debt.
(push) (assert (< ns phase)) (check-sat) (pop)
(push) (assert (>= phase 1)) (assert pin) (check-sat) (pop)
(push) (assert close) (assert (or (distinct na a) (distinct nb b) (distinct nt total))) (check-sat) (pop)
; Authenticated settlement releases exactly one selected credit, no peer effect.
(push) (assert settle) (assert (or (distinct (- total nt) 1) (and (= target 0) (distinct nb b)) (and (= target 1) (distinct na a)))) (check-sat) (pop)
(push) (assert (= op 1)) (assert (not exact)) (assert (or (distinct nt total) (distinct na a) (distinct nb b))) (check-sat) (pop)
; Retirement of a still indebted actor and early tenant stop are impossible.
(push) (assert retire) (assert (> selected 0)) (check-sat) (pop)
(push) (assert stop) (assert (or aliveA aliveB (> total 0))) (check-sat) (pop)
; Stopped tenant is absorbing under all modeled operations.
(push) (assert (= phase 2)) (assert (or (distinct ns phase) (distinct nt total) (distinct nla aliveA) (distinct nlb aliveB))) (check-sat) (pop)
; Nonvacuity and independent debt witnesses.
(push) (assert pin) (assert (= target 0)) (check-sat) (pop)
(push) (assert settle) (assert (= phase 1)) (assert (= target 0)) (assert (> a 1)) (check-sat) (pop)
(push) (assert retire) (assert (= target 0)) (assert (> b 0)) (check-sat) (pop)
(push) (assert stop) (check-sat) (pop)
; Defective variants: close refunds, foreign release, peer refund,
; ignore selected debt at actor retire, and stop with live actor but zero pins.
(push) (assert close) (assert (> total 0)) (assert (not (inv a b 0 aliveA aliveB 1))) (check-sat) (pop)
(push) (assert (= op 1)) (assert valid) (assert alive) (assert (not exact)) (assert (> selected 0)) (assert (distinct (- total 1) nt)) (check-sat) (pop)
(push) (assert settle) (assert (= target 0)) (assert (> b 0)) (assert (not (inv na (- b 1) nt nla nlb ns))) (check-sat) (pop)
(push) (assert aliveA) (assert (> a 0)) (assert (not (inv a b total false aliveB phase))) (check-sat) (pop)
(push) (assert (= phase 1)) (assert (= total 0)) (assert aliveA) (assert (not (inv a b total aliveA aliveB 2))) (check-sat) (pop)
