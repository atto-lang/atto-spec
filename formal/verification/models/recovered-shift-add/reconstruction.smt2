; Bit-vector proof of signed result reconstruction from an already admitted magnitude.
; This does not prove the compiler or multiplication admission itself.
(set-logic QF_BV)
(set-option :timeout 10000)
(declare-const p (_ BitVec 64))
(declare-const neg Bool)
(define-fun zero () (_ BitVec 64) #x0000000000000000)
(define-fun min () (_ BitVec 64) #x8000000000000000)
(define-fun max () (_ BitVec 64) #x7fffffffffffffff)
(define-fun admitted () Bool (bvule p (ite neg min max)))
(define-fun result () (_ BitVec 64) (ite (and neg (= p min)) min (ite neg (bvneg p) p)))
(define-fun expected () (_ BitVec 65) (ite neg (bvneg ((_ zero_extend 1) p)) ((_ zero_extend 1) p)))
; exact signed reconstruction in widened domain
(push) (assert (and admitted (distinct ((_ sign_extend 1) result) expected))) (check-sat) (pop)
; non-special path has representable signed cast before negation
(push) (assert (and admitted (not (and neg (= p min))) (bvugt p max))) (check-sat) (pop)
; positive and negative signs agree except zero
(push) (assert (and admitted (distinct p zero) (distinct neg (bvslt result zero)))) (check-sat) (pop)
; reconstruct unsigned absolute magnitude from result
(push) (assert (and admitted (distinct p (ite (bvslt result zero) (bvneg result) result)))) (check-sat) (pop)
; zero canonicalization
(push) (assert (and admitted (= p zero) (distinct result zero))) (check-sat) (pop)
; negative minimum, positive maximum and negative zero reachable
(push) (assert (and admitted neg (= p min) (= result min))) (check-sat) (pop)
(push) (assert (and admitted (not neg) (= p max) (= result max))) (check-sat) (pop)
(push) (assert (and admitted neg (= p zero) (= result zero))) (check-sat) (pop)
; adjacent overflow is rejected
(push) (assert (and (not neg) (= p min) (not admitted))) (check-sat) (pop)
