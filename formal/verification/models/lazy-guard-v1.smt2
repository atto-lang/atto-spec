; Abstract two-operand lazy guard evaluation. Results: false=0,true=1,error=2.
; Each operand represents an already evaluated subtree, with a symbolic trace.
; No claim about parser/checker/emitter refinement or actual effects.
(set-logic QF_LIA)
(declare-const conjunction Bool)
(declare-const l Int)
(declare-const r Int)
(assert (and (<= 0 l) (<= l 2) (<= 0 r) (<= r 2)))
(define-fun source-right () Bool (and (not (= l 2)) (ite conjunction (= l 1) (= l 0))))
(define-fun source-result () Int (ite source-right r l))
; Lower and -> if left then right else false; or -> if left then true else right.
(define-fun target-right () Bool (ite (= l 2) false (ite (= l 1) conjunction (not conjunction))))
(define-fun target-result () Int (ite (= l 2) 2 (ite conjunction (ite (= l 1) r 0) (ite (= l 1) 1 r))))
; Result equivalence and operand visitation sequence (left once, optional right once).
(push) (assert (not (= source-result target-result))) (check-sat) (pop)
(push) (assert (not (= source-right target-right))) (check-sat) (pop)
; Error preservation and short circuit.
(push) (assert (and (= l 2) (or target-right (not (= target-result 2))))) (check-sat) (pop)
(push) (assert (and conjunction (= l 0) (or target-right (not (= target-result 0))))) (check-sat) (pop)
(push) (assert (and (not conjunction) (= l 1) (or target-right (not (= target-result 1))))) (check-sat) (pop)
(push) (assert (and source-right (= r 2) (not (= target-result 2)))) (check-sat) (pop)
; Mutations: eager evaluation, swallowed left error, swapped branch selection.
(push) (assert (not source-right)) (check-sat) (pop)
(push) (assert (and (= l 2) (not (= source-result 0)))) (check-sat) (pop)
(push) (assert (and (not (= l 2)) (not (= source-right (not target-right))))) (check-sat) (pop)
; Nonvacuity: both left and right visited and right returns true.
(push) (assert (and source-right (= target-result 1))) (check-sat) (pop)
