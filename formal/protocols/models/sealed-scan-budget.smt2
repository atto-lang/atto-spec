; MODEL_ONLY: fixed sealed membership, conservative nonincreasing sample rank.
; Status 0=running, 1=complete, 2=exhausted, 3=invalid.
; A failed monitor never authorizes retirement; actual debt is external.
(set-logic QF_NIA)
(declare-const p Int)
(declare-const s Int)
(declare-const actual Int)
(declare-const budget Int)
(declare-const B Int)
(declare-const status Int)
(define-fun domain () Bool (and (>= p 0) (>= B 0) (<= 0 budget) (<= budget B)
    (<= 0 status) (<= status 3) (= (= status 1) (= p 0))))
(define-fun good () Bool (and (<= 0 actual) (<= actual s) (<= s p)))
(define-fun progress () Bool (and (= status 0) good (< s p)))
(define-fun stutter () Bool (and (= status 0) good (= s p)))
(define-fun pn () Int (ite progress s p))
(define-fun bn () Int (ite progress B (ite (and stutter (> budget 0)) (- budget 1) budget)))
(define-fun sn () Int (ite (distinct status 0) status
  (ite progress (ite (= s 0) 1 0) (ite stutter (ite (= budget 0) 2 0) 3))))
(define-fun potential ((r Int) (b Int)) Int (ite (= r 0) 0 (+ (* (+ B 1) (- r 1)) b 1)))
(assert domain)
; 1. Invariant preservation.
(push) (assert (not (and (>= pn 0) (<= 0 bn) (<= bn B) (<= 0 sn) (<= sn 3) (= (= sn 1) (= pn 0))))) (check-sat) (pop)
; 2. Terminal states are sticky with unchanged trusted observation.
(push) (assert (distinct status 0)) (assert (or (distinct pn p) (distinct bn budget) (distinct sn status))) (check-sat) (pop)
; 3. New completion requires a sound zero sample and zero actual debt.
(push) (assert (= status 0)) (assert (= sn 1)) (assert (or (distinct s 0) (distinct actual 0) (not good))) (check-sat) (pop)
; 4. A nonzero sample with exhausted stutter budget cannot complete.
(push) (assert stutter) (assert (= budget 0)) (assert (distinct sn 2)) (check-sat) (pop)
; 5. An invalid observation cannot update trusted state or complete.
(push) (assert (= status 0)) (assert (not good)) (assert (or (distinct pn p) (distinct bn budget) (distinct sn 3))) (check-sat) (pop)
; 6. Every accepted observation that stays running strictly decreases potential.
(push) (assert (= status 0)) (assert (= sn 0)) (assert (>= (potential pn bn) (potential p budget))) (check-sat) (pop)
; 7. Potential is positive while running.
(push) (assert (= status 0)) (assert (<= (potential p budget) 0)) (check-sat) (pop)
; 8. Initial full-budget potential equals (B+1)*p.
(push) (assert (= budget B)) (assert (distinct (potential p budget) (* (+ B 1) p))) (check-sat) (pop)
; Witnesses: sound completion, productive report, conservative overestimate,
; exhausted stutter with actual work outstanding, invalid increase.
(push) (assert (= status 0)) (assert (= sn 1)) (check-sat) (pop)
(push) (assert progress) (assert (> s 0)) (check-sat) (pop)
(push) (assert stutter) (assert (> s actual)) (assert (> budget 0)) (check-sat) (pop)
(push) (assert (= sn 2)) (assert stutter) (assert (> actual 0)) (check-sat) (pop)
(push) (assert (= status 0)) (assert (> s p)) (assert (= sn 3)) (check-sat) (pop)
; Defective rules: exhaustion falsely treated as completion; accepting an
; underestimating zero sample despite nonzero external debt.
(push) (assert stutter) (assert (= budget 0)) (assert (> actual 0)) (check-sat) (pop)
(push) (assert (= status 0)) (assert (= s 0)) (assert (> actual 0)) (assert (not good)) (check-sat) (pop)
