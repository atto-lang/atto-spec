; MODEL_ONLY: one aggregate byte budget, one independent slot budget.
; Unsigned 64-bit arithmetic; Java's signed nonnegative long is a subset.
; Release requires an exact live obligation and its recorded extent.
; No memory-model, scheduler, identity, allocator or OS-refinement claim.
(set-logic QF_BV)
(declare-const limit (_ BitVec 64))
(declare-const used (_ BitVec 64))
(declare-const extent (_ BitVec 64))
(declare-const capacity (_ BitVec 64))
(declare-const occupied (_ BitVec 64))
(declare-const exact Bool)
(declare-const closed Bool)
(define-fun zero () (_ BitVec 64) (_ bv0 64))
(define-fun one () (_ BitVec 64) (_ bv1 64))
(define-fun admit () Bool (and (bvult occupied capacity) (bvule extent (bvsub limit used))))
(define-fun release () Bool (and exact (bvugt occupied zero) (bvule extent used)))
(define-fun au () (_ BitVec 64) (ite admit (bvadd used extent) used))
(define-fun ao () (_ BitVec 64) (ite admit (bvadd occupied one) occupied))
(define-fun ru () (_ BitVec 64) (ite release (bvsub used extent) used))
(define-fun ro () (_ BitVec 64) (ite release (bvsub occupied one) occupied))
(define-fun retire () Bool (and closed (= occupied zero) (= used zero)))
(assert (bvugt capacity zero))
(assert (bvule occupied capacity))
(assert (bvule used limit))
; Admission is overflow-free and within both independent bounds.
(push) (assert (or (bvugt au limit) (bvugt ao capacity))) (check-sat) (pop)
(push) (assert admit) (assert (or (bvult au used) (bvule ao occupied))) (check-sat) (pop)
; Denials are state preserving.
(push) (assert (not admit)) (assert (or (distinct au used) (distinct ao occupied))) (check-sat) (pop)
; Exact release does not underflow and preserves both limits.
(push) (assert release) (assert (or (bvugt ru used) (bvuge ro occupied))) (check-sat) (pop)
(push) (assert (or (bvugt ru limit) (bvugt ro capacity))) (check-sat) (pop)
(push) (assert (not exact)) (assert (or (distinct ru used) (distinct ro occupied))) (check-sat) (pop)
; Zero-extent admission still consumes an independent record.
(push) (assert admit) (assert (= extent zero)) (assert (or (distinct au used) (distinct ao (bvadd occupied one)))) (check-sat) (pop)
; Retirement excludes outstanding records even when their extent is zero.
(push) (assert retire) (assert (or (bvugt occupied zero) (bvugt used zero))) (check-sat) (pop)
; Positive admission/release at boundaries and zero-extent admission witness.
(push) (assert admit) (assert (= limit #xffffffffffffffff)) (assert (= au limit)) (check-sat) (pop)
(push) (assert release) (assert (= ru zero)) (assert (= ro zero)) (check-sat) (pop)
(push) (assert admit) (assert (= extent zero)) (assert (= limit zero)) (assert (= au zero)) (assert (bvugt ao occupied)) (check-sat) (pop)
; Weakened guards: wrapping add, byte-only admission, foreign refund,
; and byte-only retirement can all authorize an invalid transition.
(push) (assert (bvult occupied capacity)) (assert (bvule (bvadd used extent) limit)) (assert (bvugt extent (bvsub limit used))) (check-sat) (pop)
(push) (assert (= occupied capacity)) (assert (= extent zero)) (assert (not admit)) (check-sat) (pop)
(push) (assert (not exact)) (assert (bvugt occupied zero)) (assert (bvugt extent zero)) (assert (bvule extent used)) (assert (distinct (bvsub used extent) ru)) (check-sat) (pop)
(push) (assert closed) (assert (= used zero)) (assert (bvugt occupied zero)) (assert (not retire)) (check-sat) (pop)
