; MODEL_ONLY: arbitrary finite record and charged-byte capacities.
; Aggregate queued/executing debt; atomic transitions, trusted exact message charge.
; Cancellation is intent only. No identity, memory model, scheduler or liveness proof.
(set-logic QF_LIA)
(declare-const rc Int)
(declare-const bc Int)
(declare-const q Int)
(declare-const qb Int)
(declare-const x Int)
(declare-const xb Int)
(declare-const c Int)
(declare-const op Int)
(declare-const closed Bool)
(declare-const ack Bool)
(declare-const discard-authorized Bool)
(assert (and (> rc 0) (>= bc 0)))
(define-fun good ((q Int) (qb Int) (x Int) (xb Int) (closed Bool) (ack Bool)) Bool
 (and (>= q 0) (>= qb 0) (>= x 0) (>= xb 0)
      (<= (+ q x) rc) (<= (+ qb xb) bc)
      (=> (= q 0) (= qb 0)) (=> (= x 0) (= xb 0))
      (=> ack (and closed (= q 0) (= x 0)))))
; Last-message charge must equal the remaining aggregate. Trusted identity is abstracted.
(define-fun from-q () Bool (and (> q 0) (>= c 0) (<= c qb) (=> (= q 1) (= c qb))))
(define-fun from-x () Bool (and (> x 0) (>= c 0) (<= c xb) (=> (= x 1) (= c xb))))
; 0 admit, 1 dispatch, 2 physical queued discard, 3 physical executing return,
; 4 cancellation intent, 5 STOP, 6 final ACK.
(define-fun enabled () Bool
 (and (not ack)
  (or (and (= op 0) (not closed) (>= c 0) (< (+ q x) rc) (<= (+ qb xb c) bc))
      (and (= op 1) (not closed) from-q)
      (and (= op 2) from-q (or closed discard-authorized))
      (and (= op 3) from-x)
      (and (= op 4) (or from-q from-x))
      (and (= op 5) (not closed))
      (and (= op 6) closed (= q 0) (= x 0)))))
(define-fun nq () Int (ite enabled (ite (= op 0) (+ q 1) (ite (or (= op 1) (= op 2)) (- q 1) q)) q))
(define-fun nqb () Int (ite enabled (ite (= op 0) (+ qb c) (ite (or (= op 1) (= op 2)) (- qb c) qb)) qb))
(define-fun nx () Int (ite enabled (ite (= op 1) (+ x 1) (ite (= op 3) (- x 1) x)) x))
(define-fun nxb () Int (ite enabled (ite (= op 1) (+ xb c) (ite (= op 3) (- xb c) xb)) xb))
(define-fun nc () Bool (or closed (and enabled (= op 5))))
(define-fun na () Bool (or ack (and enabled (= op 6))))
(assert (good q qb x xb closed ack))
; Base and arbitrary-capacity inductive step.
(push) (assert (not (good 0 0 0 0 false false))) (check-sat) (pop)
(push) (assert (not (good nq nqb nx nxb nc na))) (check-sat) (pop)
; Admission consumes a record even when charge is zero.
(push) (assert enabled) (assert (= op 0)) (assert (or (distinct (+ nq nx) (+ q x 1)) (distinct (+ nqb nxb) (+ qb xb c)))) (check-sat) (pop)
(push) (assert (= op 0)) (assert (= (+ q x) rc)) (assert enabled) (check-sat) (pop)
; Dispatch and cancel preserve total physical debt; STOP forbids admission and dispatch.
(push) (assert enabled) (assert (or (= op 1) (= op 4) (= op 5))) (assert (or (distinct (+ nq nx) (+ q x)) (distinct (+ nqb nxb) (+ qb xb)))) (check-sat) (pop)
(push) (assert closed) (assert enabled) (assert (or (= op 0) (= op 1))) (check-sat) (pop)
; Only physical return removes one record and its charge.
(push) (assert enabled) (assert (or (= op 2) (= op 3))) (assert (or (distinct (+ nq nx) (- (+ q x) 1)) (distinct (+ nqb nxb) (- (+ qb xb) c)))) (check-sat) (pop)
; Final ACK requires closed and no debt; denied commands are unchanged; terminal is absorbing.
(push) (assert na) (assert (or (not nc) (> (+ nq nx nqb nxb) 0))) (check-sat) (pop)
(push) (assert (not enabled)) (assert (or (distinct nq q) (distinct nqb qb) (distinct nx x) (distinct nxb xb) (distinct nc closed) (distinct na ack))) (check-sat) (pop)
(push) (assert ack) (assert enabled) (check-sat) (pop)
; Nonvacuity: zero charge at zero byte capacity, dispatch, and clean ACK are feasible.
(push) (assert (= bc 0)) (assert (= c 0)) (assert (= op 0)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 1)) (assert (> c 0)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 6)) (assert enabled) (check-sat) (pop)
; Weakened-policy witnesses: ignore record budget, refund at cancel, ACK ignoring executing debt,
; and incorrectly release queued debt without moving it to executing during dispatch.
(push) (assert (not closed)) (assert (= (+ q x) rc)) (assert (= c 0)) (assert (> (+ q x 1) rc)) (check-sat) (pop)
(push) (assert (= op 4)) (assert enabled) (assert (> c 0)) (assert (distinct (- (+ qb xb) c) (+ qb xb))) (check-sat) (pop)
(push) (assert closed) (assert (= q 0)) (assert (> x 0)) (assert (not (good q qb x xb closed true))) (check-sat) (pop)
(push) (assert (= op 1)) (assert enabled) (assert (distinct (+ (- q 1) x) (+ q x))) (check-sat) (pop)
