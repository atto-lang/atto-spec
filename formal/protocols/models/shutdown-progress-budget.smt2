; MODEL_ONLY: bounded-stuttering wrapper for a nonnegative integer shutdown rank.
; Assumptions: ingress closed; each productive transition strictly decreases r;
; at most B nonproductive transitions before the next productive transition.
; Counts modeled transitions, not wall time or actual scheduler fairness.
(set-logic QF_NIA)
(declare-const r Int)
(declare-const b Int)
(declare-const B Int)
(declare-const rn Int)
(declare-const bn Int)
(define-fun valid ((x Int) (y Int)) Bool
  (and (>= x 0) (>= y 0) (<= y B) (>= B 0)))
(define-fun potential ((x Int) (y Int)) Int
  (ite (= x 0) 0 (+ (* (+ B 1) (- x 1)) y 1)))
(define-fun productive () Bool
  (and (> r 0) (>= rn 0) (< rn r) (= bn B)))
(define-fun stutter () Bool
  (and (> r 0) (> b 0) (= rn r) (= bn (- b 1))))
(define-fun legal () Bool (or productive stutter))
(assert (valid r b))
; 1. Potential nonnegative and zero exactly at completion.
(push)
(assert (or (< (potential r b) 0) (not (= (= (potential r b) 0) (= r 0)))))
(check-sat)
(pop)
; 2. Full budget at entry gives at most (B+1)*r effective+stutter steps.
(push)
(assert (> (potential r b) (* (+ B 1) r)))
(check-sat)
(pop)
; 3. All legal successors preserve the domain.
(push)
(assert legal)
(assert (not (valid rn bn)))
(check-sat)
(pop)
; 4. Every legal modeled step strictly reduces the potential.
(push)
(assert legal)
(assert (>= (potential rn bn) (potential r b)))
(check-sat)
(pop)
; 5. Zero budget permits no stutter before terminal completion.
(push)
(assert (= b 0))
(assert stutter)
(check-sat)
(pop)
; 6. Terminal state admits no modeled productive or stutter step.
(push)
(assert (= r 0))
(assert legal)
(check-sat)
(pop)
; 7. Abstract relation has a successor whenever incomplete.
; Construct a unit productive decrease (not an implementation enablement proof).
(push)
(assert (> r 0))
(assert (= rn (- r 1)))
(assert (= bn B))
(assert (not legal))
(check-sat)
(pop)
; Nonvacuity: productive finish, nonfinal progress, legal stutter.
(push)
(assert (= r 1)) (assert productive) (assert (= rn 0))
(check-sat)
(pop)
(push)
(assert (> rn 0)) (assert productive)
(check-sat)
(pop)
(push)
(assert stutter)
(check-sat)
(pop)
; Defective-rule witnesses (not runtime exploit or source mutation tests).
; Stuttering without spending budget defeats descent.
(push)
(assert (> r 0)) (assert (= rn r)) (assert (= bn b))
(assert (>= (potential rn bn) (potential r b)))
(check-sat)
(pop)
; Resetting the budget without progress defeats descent.
(push)
(assert (> r 0)) (assert (< b B)) (assert (= rn r)) (assert (= bn B))
(assert (> (potential rn bn) (potential r b)))
(check-sat)
(pop)
; A nondecreasing rank cannot be labeled productive merely by resetting budget.
(push)
(assert (> r 0)) (assert (= rn r)) (assert (= bn B))
(assert (>= (potential rn bn) (potential r b)))
(check-sat)
(pop)
