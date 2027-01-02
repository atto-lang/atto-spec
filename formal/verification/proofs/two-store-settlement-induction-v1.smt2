; Certified settlement, single fixed transaction with two independent resources.
; Arbitrary serial interleavings, repeated messages and crash stutters.
; A durable decision is immutable. Each effect and its local dedupe bit are
; atomic. A resource may attest only its durable effect. Publication is a
; durable idempotent outbox flag. No assumption about arrival order.
; This model assumes certificate validity, stable storage and unique tx IDs.
; Neither availability nor an implementation refinement is claimed.
; Expected: unsat unsat unsat unsat sat sat sat sat
(set-logic QF_LIA)
(declare-const initialLeft Int)
(declare-const initialRight Int)
(declare-const amount Int)
(assert (and (> amount 0) (>= initialLeft amount) (>= initialRight 0)))
(declare-const committed Bool)
(declare-const left Int)
(declare-const right Int)
(declare-const debit Bool)
(declare-const credit Bool)
(declare-const ackD Bool)
(declare-const ackC Bool)
(declare-const published Bool)
(define-fun valid ((l Int) (r Int) (d Bool) (c Bool) (ad Bool) (ac Bool) (p Bool)) Bool
 (and (=> (or d c) committed)
      (= l (- initialLeft (ite d amount 0)))
      (= r (+ initialRight (ite c amount 0)))
      (>= l 0) (>= r 0)
      (=> ad d) (=> ac c) (=> p (and ad ac))
      ; Compensate for either order of independent effects until settlement.
      (= (+ l r (ite d amount 0) (- (ite c amount 0))) (+ initialLeft initialRight))
      (=> p (= (+ l r) (+ initialLeft initialRight)))))
(push)
(assert (not (valid initialLeft initialRight false false false false false)))
(check-sat)
(pop)
(assert (valid left right debit credit ackD ackC published))
; 0 crash or no-op, 1 debit, 2 credit, 3/4 receipt, 5 publish.
(declare-const event Int)
(assert (and (>= event 0) (<= event 5)))
(define-fun doD () Bool (and committed (= event 1) (not debit)))
(define-fun doC () Bool (and committed (= event 2) (not credit)))
(define-fun l2 () Int (- left (ite doD amount 0)))
(define-fun r2 () Int (+ right (ite doC amount 0)))
(define-fun d2 () Bool (or debit doD))
(define-fun c2 () Bool (or credit doC))
(define-fun ad2 () Bool (or ackD (and (= event 3) debit)))
(define-fun ac2 () Bool (or ackC (and (= event 4) credit)))
(define-fun p2 () Bool (or published (and (= event 5) ackD ackC)))
(push)
(assert (not (valid l2 r2 d2 c2 ad2 ac2 p2)))
(check-sat)
(pop)
(push)
(assert (or (and debit (= event 1)) (and credit (= event 2)) (= event 0)))
(assert (or (distinct left l2) (distinct right r2) (distinct debit d2)
            (distinct credit c2) (distinct ackD ad2) (distinct ackC ac2)
            (distinct published p2)))
(check-sat)
(pop)
; Every productive transition strictly reduces the remaining work.
; Fair eventual execution of enabled work is an external assumption.
(define-fun remaining ((d Bool) (c Bool) (ad Bool) (ac Bool) (p Bool)) Int
 (+ (ite d 0 1) (ite c 0 1) (ite ad 0 1) (ite ac 0 1) (ite p 0 1)))
(push)
(assert (or (distinct debit d2) (distinct credit c2) (distinct ackD ad2)
            (distinct ackC ac2) (distinct published p2)))
(assert (>= (remaining d2 c2 ad2 ac2 p2) (remaining debit credit ackD ackC published)))
(check-sat)
(pop)
; Reachable positive control and counterexamples to overstrong or weakened rules.
(push)
(assert (and committed debit credit ackD ackC (not published) p2))
(check-sat)
(pop)
(push)
; Raw aggregate may diverge before the matching credit arrives.
(assert (and committed debit (not credit) (distinct (+ left right) (+ initialLeft initialRight))))
(check-sat)
(pop)
(push)
; Mutant: permit publishing on a single receipt.
(assert (and (= event 5) ackD (not credit)))
(assert (not (valid left right debit credit ackD ackC true)))
(check-sat)
(pop)
(push)
; Mutant: repeat a durable debit after losing its ACK.
(assert (and (= event 1) debit (not ackD) (>= left amount)))
(assert (not (valid (- left amount) right debit credit ackD ackC published)))
(check-sat)
(pop)
