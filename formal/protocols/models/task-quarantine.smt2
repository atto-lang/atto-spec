; MODEL_ONLY: one admitted task after STOP, trusted turn-return receipts.
; Stages: ready, running, suspending, suspended, cleanup ready, cleaning,
; quarantined, done, retired. No new capture admission after STOP.
(set-logic QF_LIA)
(declare-const s Int)
(declare-const d Int)
(declare-const op Int)
(define-fun inv ((x Int) (n Int)) Bool
 (and (<= 0 x) (<= x 8) (<= 0 n) (<= n 64)
      (=> (or (= x 0) (>= x 7)) (= n 0))
      (=> (and (>= x 4) (<= x 6)) (> n 0))))
; return suspend, return running, cancel quiescent, claim, ack, quarantine, retire, deny
(define-fun legal () Bool
 (or (and (= op 0) (= s 2)) (and (= op 1) (= s 1))
     (and (= op 2) (or (= s 0) (= s 3))) (and (= op 3) (= s 4))
     (and (or (= op 4) (= op 5)) (= s 5)) (and (= op 6) (= s 7)) (= op 7)))
(define-fun dn () Int (ite (= op 4) (- d 1) d))
(define-fun sn () Int
 (ite (= op 0) 3 (ite (or (= op 1) (= op 2) (= op 4)) (ite (= dn 0) 7 4)
 (ite (= op 3) 5 (ite (= op 5) 6 (ite (= op 6) 8 s))))))
(define-fun rank ((x Int) (n Int)) Int
 (ite (= x 8) 0 (+ 1 (* 2 n) (ite (= x 2) 3 (ite (<= x 3) 2 (ite (= x 4) 1 0))))))
(assert (and (inv s d) legal))
(push) (assert (not (inv sn dn))) (check-sat) (pop)
(push) (assert (> dn d)) (check-sat) (pop)
(push) (assert (distinct op 4)) (assert (distinct dn d)) (check-sat) (pop)
(push) (assert (= s 6)) (assert (or (distinct sn 6) (distinct dn d))) (check-sat) (pop)
(push) (assert (= sn 8)) (assert (> dn 0)) (check-sat) (pop)
(push) (assert (distinct (= (rank s d) 0) (= s 8))) (check-sat) (pop)
(push) (assert (> (rank sn dn) (rank s d))) (check-sat) (pop)
(push) (assert (< op 7)) (assert (distinct op 5)) (assert (>= (rank sn dn) (rank s d))) (check-sat) (pop)
; Witnesses for all productive transitions, including quarantine.
(push) (assert (= op 0)) (check-sat) (pop)
(push) (assert (= op 1)) (check-sat) (pop)
(push) (assert (= op 2)) (check-sat) (pop)
(push) (assert (= op 3)) (check-sat) (pop)
(push) (assert (= op 4)) (check-sat) (pop)
(push) (assert (= op 5)) (check-sat) (pop)
(push) (assert (= op 6)) (check-sat) (pop)
; Defective rule: treating quarantine or done as retirement loses debt or record.
(push) (assert (= s 6)) (assert (not (inv 8 d))) (check-sat) (pop)
(push) (assert (= s 7)) (assert (> (rank s d) 0)) (check-sat) (pop)
