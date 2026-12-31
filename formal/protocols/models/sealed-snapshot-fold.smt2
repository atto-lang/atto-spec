; MODEL_ONLY: fixed membership, sealed independent nonincreasing ranks.
; Each component is sampled before the common end of a scan. Fold step
; extends the nonnegative prefix sum. No simultaneous snapshot is claimed.
(set-logic QF_LIA)
(declare-const oldPrefix Int)
(declare-const newPrefix Int)
(declare-const currentPrefix Int)
(declare-const oldSample Int)
(declare-const newSample Int)
(declare-const current Int)
(define-fun ok ((o Int) (n Int) (c Int)) Bool (and (>= c 0) (<= c n) (<= n o)))
(define-fun oldTotal () Int (+ oldPrefix oldSample))
(define-fun newTotal () Int (+ newPrefix newSample))
(define-fun currentTotal () Int (+ currentPrefix current))
; Empty fold base independently checked.
(push) (assert (not (ok 0 0 0))) (check-sat) (pop)
(assert (ok oldPrefix newPrefix currentPrefix))
(assert (ok oldSample newSample current))
; Arbitrary fold extension preserves monotone upper bound.
(push) (assert (not (ok oldTotal newTotal currentTotal))) (check-sat) (pop)
; Zero sampled aggregate implies zero actual aggregate at scan end.
(push) (assert (= newTotal 0)) (assert (distinct currentTotal 0)) (check-sat) (pop)
; No negative component can hide outstanding debt.
(push) (assert (= newTotal 0)) (assert (or (> newPrefix 0) (> newSample 0))) (check-sat) (pop)
; Strictly decreasing component makes whole scan strictly decrease.
(push) (assert (< newSample oldSample)) (assert (>= newTotal oldTotal)) (check-sat) (pop)
; A productive reduction in the prefix cannot be masked by the new sample.
(push) (assert (< newPrefix oldPrefix)) (assert (>= newTotal oldTotal)) (check-sat) (pop)
; The sum can conservatively overestimate remaining work.
(push) (assert (> newTotal currentTotal)) (check-sat) (pop)
; All-zero and strict progress are feasible.
(push) (assert (= oldTotal 0)) (check-sat) (pop)
(push) (assert (< newTotal oldTotal)) (assert (> newTotal 0)) (check-sat) (pop)
; Positive old observation can become zero at the next scan.
(push) (assert (> oldTotal 0)) (assert (= newTotal 0)) (check-sat) (pop)
; Weakening: an unsealed component can accept new work after a zero sample.
(push) (assert (= newTotal 0)) (assert (> (+ currentPrefix 1) 0)) (check-sat) (pop)
; Weakening: adding a previously unsampled live pump invalidates zero certificate.
(push) (assert (= newTotal 0)) (assert (> (+ currentTotal 1) 0)) (check-sat) (pop)
