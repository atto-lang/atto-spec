; Abstract sequentialization of two atomic operations on one capacity counter.
; Distinct settlement authorities assumed; no scheduler/refinement claim.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const limit Int)
(declare-const live Int)
(declare-const issued Int)
(define-fun valid ((l Int) (i Int)) Bool (and (<= 1 cap 256) (<= 1 limit 9223372036854775807) (<= 0 l cap) (<= l i limit)))
(define-fun open-ok ((l Int) (i Int)) Bool (and (< l cap) (< i limit)))
(define-fun ol ((l Int) (i Int)) Int (+ l (ite (open-ok l i) 1 0)))
(define-fun oi ((l Int) (i Int)) Int (+ i (ite (open-ok l i) 1 0)))
(assert (valid live issued))
; Two opens cannot overbook, including last identity or slot.
(push) (assert (not (valid (ol (ol live issued) (oi live issued)) (oi (ol live issued) (oi live issued))))) (check-sat) (pop)
(push) (assert (open-ok live issued)) (assert (or (= (+ live 1) cap) (= (+ issued 1) limit))) (assert (open-ok (ol live issued) (oi live issued))) (check-sat) (pop)
; If a full ledger settles before opening, exactly one slot is reclaimed,
; but a prior denied open does not spend an identity.
(push) (assert (= live cap)) (assert (< issued limit)) (assert (not (open-ok (- live 1) issued))) (check-sat) (pop)
(push) (assert (= live cap)) (assert (distinct (oi live issued) issued)) (check-sat) (pop)
; Settlement followed by open preserves bounds when a live slot exists.
(push) (assert (> live 0)) (assert (not (valid (ol (- live 1) issued) (oi (- live 1) issued)))) (check-sat) (pop)
; Open followed by independent settlement preserves bounds.
(push) (assert (> live 0)) (assert (not (valid (- (ol live issued) 1) (oi live issued)))) (check-sat) (pop)
; At spare capacity, opening and settling commute for aggregate counts.
(push) (assert (> live 0)) (assert (< live cap)) (assert (or (distinct (ol (- live 1) issued) (- (ol live issued) 1)) (distinct (oi (- live 1) issued) (oi live issued)))) (check-sat) (pop)
; At full capacity with spare issuance, order changes open receipt.
(push) (assert (= live cap)) (assert (< issued limit)) (assert (= (open-ok live issued) (open-ok (- live 1) issued))) (check-sat) (pop)
; Nonvacuity for last slot, last ID, both opens and both orders.
(push) (assert (open-ok live issued)) (assert (= (+ live 1) cap)) (check-sat) (pop)
(push) (assert (open-ok live issued)) (assert (= (+ issued 1) limit)) (check-sat) (pop)
(push) (assert (open-ok (ol live issued) (oi live issued))) (check-sat) (pop)
(push) (assert (= live cap)) (assert (< issued limit)) (check-sat) (pop)
; Defect witnesses: stale capacity snapshot or debit on denial.
(push) (assert (open-ok live issued)) (assert (= (+ live 1) cap)) (assert (> (+ live 2) cap)) (check-sat) (pop)
(push) (assert (= live cap)) (assert (< issued limit)) (assert (distinct (+ issued 1) (oi live issued))) (check-sat) (pop)
