; MODEL_ONLY: sequential observation of sealed logical and physical debt.
; Companion to Rust/Cranelift protocol_physical_bridge_v1::try_drain.
; Snapshots 0, 1, 2 are ordered atomic observations of one bridge incarnation.
; Physical failure is sticky. A clean physical observation includes !failed.
; No memory-order, identity implementation, fairness or actor-wide retirement proof.
(set-logic QF_LIA)
(declare-const l0 Int)
(declare-const l1 Int)
(declare-const l2 Int)
(declare-const p0 Int)
(declare-const p1 Int)
(declare-const p2 Int)
(declare-const e0 Int)
(declare-const e1 Int)
(declare-const e2 Int)
(declare-const f0 Bool)
(declare-const f1 Bool)
(declare-const f2 Bool)
(declare-const s0 Bool)
(declare-const s1 Bool)
(declare-const s2 Bool)
(assert (and (>= l0 0) (>= l1 0) (>= l2 0) (>= p0 0) (>= p1 0) (>= p2 0) (> e0 0) (> e1 0) (> e2 0)))
(define-fun same () Bool (= e0 e1 e2))
(define-fun sealed () Bool (and s0 s1 s2))
(define-fun logical-down () Bool (and (<= l1 l0) (<= l2 l1)))
(define-fun physical-down () Bool (and (<= p1 p0) (<= p2 p1)))
(define-fun sticky () Bool (and (=> f0 f1) (=> f1 f2)))
(define-fun assumptions () Bool (and same sealed logical-down physical-down sticky))
(define-fun clean0 () Bool (and (= p0 0) (not f0)))
(define-fun clean1 () Bool (and (= p1 0) (not f1)))
(define-fun clean2 () Bool (and (= p2 0) (not f2)))
(define-fun drained1 () Bool (and s1 (= l1 0) clean1))
(define-fun drained2 () Bool (and s2 (= l2 0) clean2))
; The physical clean observation is the linearization point after a zero logical count.
(push) (assert assumptions) (assert (= l0 0)) (assert clean1) (assert (not drained1)) (check-sat) (pop)
(push) (assert assumptions) (assert (= l0 0)) (assert clean2) (assert (not drained2)) (check-sat) (pop)
; Reverse order is also sound when failure cannot arise after a clean observation.
; Without this extra premise only the count, not the clean status, is monotone.
(push) (assert assumptions) (assert clean0) (assert (= l2 0)) (assert (not f2)) (assert (not drained2)) (check-sat) (pop)
(push) (assert assumptions) (assert (= l0 0)) (assert (> l2 0)) (check-sat) (pop)
(push) (assert assumptions) (assert (= p0 0)) (assert (> p2 0)) (check-sat) (pop)
(push) (assert assumptions) (assert f0) (assert clean2) (check-sat) (pop)
; Witnesses: independently drained domains and a later clean combined observation.
(push) (assert assumptions) (assert (= l0 0)) (assert (> p0 0)) (assert clean1) (assert drained1) (check-sat) (pop)
(push) (assert assumptions) (assert clean0) (assert (> l0 0)) (assert drained2) (check-sat) (pop)
; Weakened assumptions: a logical count can revive after an earlier zero observation.
(push) (assert same) (assert sealed) (assert physical-down) (assert sticky) (assert (= l0 0)) (assert clean1) (assert (> l1 0)) (check-sat) (pop)
; Earlier physical zero cannot certify a later logical zero if physical enrollment reopens.
(push) (assert same) (assert sealed) (assert logical-down) (assert sticky) (assert clean0) (assert (= l2 0)) (assert (> p2 0)) (check-sat) (pop)
; Failure may become sticky after an earlier clean observation even with zero debt.
(push) (assert assumptions) (assert clean0) (assert (= l2 0)) (assert f2) (assert (not drained2)) (check-sat) (pop)
; Mixed incarnations can combine unrelated zero observations; neither is a common receipt.
(push) (assert (distinct e0 e1)) (assert s0) (assert s1) (assert (= l0 0)) (assert clean1) (assert (> p0 0)) (assert (> l1 0)) (check-sat) (pop)
