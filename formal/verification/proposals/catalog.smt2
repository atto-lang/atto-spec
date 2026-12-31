; Independent reference predicate and implementation model, unbounded integers.
(set-logic QF_LIA)
(declare-const a Int)
(declare-const b Int)
(declare-const sa Int)
(declare-const sb Int)
(declare-const y Int)
(declare-const rev Int)
(define-fun valid ((x Int)) Bool
 (and (= rev 3) (or (and (= y 2014) (or (= x 7) (= x 9))) (and (= y 2015) (= x 8)))))
(define-fun lookup ((x Int)) Int
 (ite (= x 7) 2014 (ite (= x 8) 2015 (ite (= x 9) 2014 0))))
(define-fun eligible ((x Int)) Int
 (ite (and (= rev 3) (> (lookup x) 0) (= (lookup x) y)) x 0))
(define-fun l () Int (eligible a))
(define-fun r () Int (eligible b))
(define-fun pick () Int (ite (= l 0) r (ite (= r 0) l (ite (> sb sa) r l))))
(push 1)
(assert (and (distinct pick 0) (not (valid pick))))
(check-sat) ; unsat: invalid release
(pop 1)
(push 1)
(assert (and (= pick 0) (or (valid a) (valid b))))
(check-sat) ; unsat: unnecessary abstention
(pop 1)
(push 1)
(assert (distinct pick (ite (and (valid a) (or (not (valid b)) (>= sa sb))) a (ite (valid b) b 0))))
(check-sat) ; unsat: wrong winner
(pop 1)
(push 1)
(assert (and (valid b) (> sa sb) (= a 8) (not (valid a))))
(check-sat) ; sat: score-only ranking violates eligibility
(pop 1)
(push 1)
(assert (and (distinct rev 3) (= a 7) (= (lookup a) y) (not (valid a))))
(check-sat) ; sat: omitting revision allows stale records
(pop 1)
