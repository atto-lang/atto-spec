; MODEL_ONLY: pointwise inductive lemmas for a finite worklist traversal.
; S = discovered, P = processed; R = actual root-reachable set.
; x is a selected discovered/unprocessed node with an admitted label.
; y,z range over arbitrary nodes; E(z,y) is the directed edge predicate.
; These lemmas compose with least-reachable-set and finite-set induction.
; No typed-IR extraction or executable Rust refinement claim.
(set-logic QF_UFLIA)
(declare-sort Node 0)
(declare-const x Node)
(declare-const y Node)
(declare-const z Node)
(declare-fun S (Node) Bool)
(declare-fun P (Node) Bool)
(declare-fun R (Node) Bool)
(declare-fun Root (Node) Bool)
(declare-fun Good (Node) Bool)
(declare-fun E (Node Node) Bool)
(define-fun Sp ((v Node)) Bool (or (S v) (E x v)))
(define-fun Pp ((v Node)) Bool (or (P v) (= v x)))
; Base: discovered = roots, processed = empty, roots are reachable.
(push) (assert (=> (Root y) (R y)))
(assert (and (Root y) (not (R y)))) (check-sat) (pop)
; A successful pop and the local instances of the inductive hypotheses.
(assert (S x)) (assert (not (P x))) (assert (Good x))
(assert (=> (S x) (R x)))
(assert (=> (S y) (R y)))
(assert (=> (and (R x) (E x y)) (R y)))
(assert (=> (P y) (S y)))
(assert (=> (Root y) (S y)))
(assert (=> (P y) (Good y)))
(assert (=> (and (P z) (E z y)) (S y)))
; Discovered soundness; processed subset; roots retained; processed labels good.
(push) (assert (and (Sp y) (not (R y)))) (check-sat) (pop)
(push) (assert (and (Pp y) (not (Sp y)))) (check-sat) (pop)
(push) (assert (and (Root y) (not (Sp y)))) (check-sat) (pop)
(push) (assert (and (Pp y) (not (Good y)))) (check-sat) (pop)
; Every outgoing edge of a processed node is discovered, including the new pop.
(push) (assert (and (Pp z) (E z y) (not (Sp y)))) (check-sat) (pop)
; Discover/processed sets grow; selected node cannot be processed twice.
(push) (assert (and (S y) (not (Sp y)))) (check-sat) (pop)
(push) (assert (and (P y) (not (Pp y)))) (check-sat) (pop)
(push) (assert (not (Pp x))) (check-sat) (pop)
; At empty worklist, S=P. Every discovered node has an admitted label,
; and S is edge-closed (least-closure induction then gives R subset S).
(push) (assert (= (S y) (P y)))
(assert (and (S y) (not (Good y)))) (check-sat) (pop)
(push) (assert (= (S z) (P z)))
(assert (and (S z) (E z y) (not (S y)))) (check-sat) (pop)
; Finite cardinality rank; processing one fresh node consumes one unit.
(declare-const N Int) (declare-const k Int)
(push) (assert (and (<= 0 k) (< k N)))
(assert (or (< (- N (+ k 1)) 0) (distinct (- N (+ k 1)) (- (- N k) 1))))
(check-sat) (pop)
; SAT controls: real discovery, cycle to an already discovered node,
; reachable offending node not yet processed, unreachable offending node.
(push) (assert (and (distinct x y) (E x y) (not (S y)) (Sp y))) (check-sat) (pop)
(push) (assert (and (E x x) (Sp x) (Pp x))) (check-sat) (pop)
(push) (assert (and (distinct x y) (R y) (S y) (not (P y)) (not (Good y)))) (check-sat) (pop)
(push) (assert (and (distinct x y) (not (R y)) (not (Good y)))) (check-sat) (pop)
