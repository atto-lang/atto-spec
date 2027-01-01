; Abstract unbounded integer obligations, not a runtime refinement proof.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const b Int)
(declare-const h Int)
; Use lexicographic (remaining retry budget, remaining acquisitions).
(assert (and (> n 0) (>= b 0) (>= h 0) (<= h n)))
; Acquisition preserves nonnegative phase and strictly lowers it.
(push)
(assert (< h n))
(assert (not (and (>= (- n (+ h 1)) 0) (< (- n (+ h 1)) (- n h)))))
(check-sat)
(pop)
; Retry lowers budget, even though the phase is reset.
(push)
(assert (> b 0))
(assert (not (and (>= (- b 1) 0) (< (- b 1) b))))
(check-sat)
(pop)
; Exhaustion cannot legitimately retry.
(push)
(assert (= b 0))
(assert (> b 0))
(check-sat)
(pop)
; Negative control: resetting the budget admits a non-decreasing retry.
(push)
(assert (> b 0))
(assert (> h 0))
(assert (< h n))
(assert (not (or (< b b) (and (= b b) (< n (- n h))))))
(check-sat)
(pop)
; Three-resource strictly increasing cycle is impossible (any finite cycle
; is excluded by transitivity and irreflexivity, independently of this check).
(declare-const r0 Int)
(declare-const r1 Int)
(declare-const r2 Int)
(push)
(assert (and (< r0 r1) (< r1 r2) (< r2 r0)))
(check-sat)
(pop)
; Negative control: weakening strict order admits equal-rank circular wait.
(push)
(assert (and (<= r0 r1) (<= r1 r2) (<= r2 r0)))
(check-sat)
(pop)
