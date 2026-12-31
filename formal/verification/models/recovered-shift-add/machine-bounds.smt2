; One-step unsigned machine arithmetic obligations for checked.c. Not compiler refinement.
(set-logic QF_BV)
(set-option :timeout 5000)
(declare-const L (_ BitVec 64))
(declare-const a (_ BitVec 64))
(declare-const x (_ BitVec 64))
(declare-const y (_ BitVec 64))
(define-fun valid () Bool (and (or (= L #x7fffffffffffffff) (= L #x8000000000000000)) (bvule a L) (bvule x L) (distinct x #x0000000000000000)))
(define-fun accum () Bool (bvule x (bvsub L a)))
(define-fun double-ok () Bool (bvule x (bvsub L x)))
(define-fun ext ((v (_ BitVec 64))) (_ BitVec 65) ((_ zero_extend 1) v))
; subtraction is exact under the invariant
(push) (assert (and valid (distinct (ext (bvsub L a)) (bvsub (ext L) (ext a))))) (check-sat) (pop)
; accumulator guard equals widened addition admission
(push) (assert (and valid (distinct accum (bvule (bvadd (ext a) (ext x)) (ext L))))) (check-sat) (pop)
; admitted accumulator is exact and bounded
(push) (assert (and valid accum (or (distinct (ext (bvadd a x)) (bvadd (ext a) (ext x))) (bvugt (bvadd a x) L)))) (check-sat) (pop)
; doubling subtraction exact
(push) (assert (and valid (distinct (ext (bvsub L x)) (bvsub (ext L) (ext x))))) (check-sat) (pop)
; doubling guard equals widened addition admission
(push) (assert (and valid (distinct double-ok (bvule (bvadd (ext x) (ext x)) (ext L))))) (check-sat) (pop)
; admitted doubling is exact and bounded
(push) (assert (and valid double-ok (or (distinct (ext (bvadd x x)) (bvadd (ext x) (ext x))) (bvugt (bvadd x x) L)))) (check-sat) (pop)
; every nonzero multiplier strictly decreases under logical shift
(push) (assert (and (distinct y #x0000000000000000) (bvuge (bvlshr y #x0000000000000001) y))) (check-sat) (pop)
; boundary controls
(push) (assert (and valid (= a #x0000000000000000) (= x L) accum)) (check-sat) (pop)
(push) (assert (and valid (= a #x0000000000000001) (= x L) (not accum))) (check-sat) (pop)
(push) (assert (and valid (= L #x8000000000000000) (= x #x4000000000000000) double-ok)) (check-sat) (pop)
(push) (assert (and valid (= L #x8000000000000000) (= x #x4000000000000001) (not double-ok))) (check-sat) (pop)
