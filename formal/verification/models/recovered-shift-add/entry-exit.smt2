; Entry and termination obligations for the checked shift/add reference.
; Abstract bit-vector model, not proof of compiler lowering.
(set-logic QF_BV)
(set-option :timeout 10000)
(declare-const a (_ BitVec 64))
(declare-const b (_ BitVec 64))
(define-fun z () (_ BitVec 64) #x0000000000000000)
(define-fun one () (_ BitVec 64) #x0000000000000001)
(define-fun min () (_ BitVec 64) #x8000000000000000)
(define-fun max () (_ BitVec 64) #x7fffffffffffffff)
(define-fun mag ((v (_ BitVec 64))) (_ BitVec 64) (ite (bvslt v z) (bvneg v) v))
(define-fun wide-mag ((v (_ BitVec 64))) (_ BitVec 65) (ite (bvslt v z) (bvneg ((_ sign_extend 1) v)) ((_ sign_extend 1) v)))
(define-fun x () (_ BitVec 64) (mag a))
(define-fun y () (_ BitVec 64) (mag b))
(define-fun neg () Bool (xor (bvslt a z) (bvslt b z)))
(define-fun L () (_ BitVec 64) (ite neg min max))
; Exact magnitude (including INT64_MIN), bound, zero iff input zero.
(push) (assert (distinct ((_ zero_extend 1) x) (wide-mag a))) (check-sat) (pop)
(push) (assert (bvugt x min)) (check-sat) (pop)
(push) (assert (distinct (= x z) (= a z))) (check-sat) (pop)
; Initial guard rejects only a positive 2^63 magnitude with nonzero second operand.
(push) (assert (and (distinct y z) (bvugt x L) (or neg (distinct x min)))) (check-sat) (pop)
; One unsigned shift exactly decomposes y into twice the quotient plus low bit.
(push) (assert (distinct ((_ zero_extend 1) y) (bvadd (bvshl ((_ zero_extend 1) (bvlshr y one)) (_ bv1 65)) ((_ zero_extend 1) (bvand y one))))) (check-sat) (pop)
; 63 shifts leave at most one bit for all admitted input magnitudes.
(push) (assert (bvugt (bvlshr y (_ bv63 64)) one)) (check-sat) (pop)
; Consuming that bit clears the remaining multiplier after at most 64 iterations.
(push) (assert (distinct (bvlshr (bvlshr y (_ bv63 64)) one) z)) (check-sat) (pop)
; Controls: worst-case loop bound reachable, initial reject reachable, zero shortcut reachable.
(push) (assert (and (= b min) (= (bvlshr y (_ bv63 64)) one))) (check-sat) (pop)
(push) (assert (and (= a min) (= b (bvneg one)) (distinct y z) (bvugt x L))) (check-sat) (pop)
(push) (assert (and (= a min) (= b z) (= y z))) (check-sat) (pop)
