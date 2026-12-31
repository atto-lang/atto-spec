; MODEL_ONLY: arbitrary finite field count, cardinality abstraction.
; A=initialized count, D=destroyed count. Init/drop events assume a separately
; checked field identity (fresh/live respectively). No per-field proof here.
; Atomic successful nonthrowing destructors; no concurrency or fairness claim.
(set-logic QF_LIA)
(declare-const N Int)
(declare-const p Int) ; 0 building, 1 cleanup, 2 failed, 3 published
(declare-const A Int)
(declare-const D Int)
(declare-const op Int) ; 0 init, 1 abort, 2 drop, 3 finish, 4 publish
(define-fun inv ((q Int) (a Int) (d Int)) Bool
  (and (<= 0 N) (<= 0 q) (<= q 3) (<= 0 d) (<= d a) (<= a N)
       (=> (= q 0) (= d 0))
       (=> (= q 2) (= d a))
       (=> (= q 3) (and (= a N) (= d 0)))))
(define-fun init () Bool (and (= p 0) (= op 0) (< A N)))
(define-fun abort () Bool (and (= p 0) (= op 1)))
(define-fun drop () Bool (and (= p 1) (= op 2) (< D A)))
(define-fun finish () Bool (and (= p 1) (= op 3) (= D A)))
(define-fun publish () Bool (and (= p 0) (= op 4) (= A N)))
(define-fun pn () Int (ite abort 1 (ite finish 2 (ite publish 3 p))))
(define-fun An () Int (+ A (ite init 1 0)))
(define-fun Dn () Int (+ D (ite drop 1 0)))
; Cleanup remaining work includes the final transition to failed.
(define-fun rank ((q Int) (a Int) (d Int)) Int
  (ite (= q 1) (+ (- a d) 1) 0))
(assert (inv p A D))
; 10 UNSAT: base, induction, monotone receipts, cleanup budget, progress,
; exact rank decrement, terminal stutter and three invalid-operation guards.
(push) (assert (not (inv 0 0 0))) (check-sat) (pop)
(push) (assert (not (inv pn An Dn))) (check-sat) (pop)
(push) (assert (or (< An A) (< Dn D))) (check-sat) (pop)
(push) (assert (and (= p 1) (or (< (rank p A D) 1) (> (rank p A D) (+ N 1))))) (check-sat) (pop)
(push) (assert (and (= p 1) (not (or (< D A) (= D A))))) (check-sat) (pop)
(push) (assert (and (or drop finish) (distinct (rank pn An Dn) (- (rank p A D) 1)))) (check-sat) (pop)
(push) (assert (and (or (= p 2) (= p 3)) (or (distinct pn p) (distinct An A) (distinct Dn D)))) (check-sat) (pop)
(push) (assert (and (= p 0) (= op 0) (= A N) (distinct An A))) (check-sat) (pop)
(push) (assert (and (= p 1) (= op 2) (= D A) (distinct Dn D))) (check-sat) (pop)
(push) (assert (and (= p 0) (= op 4) (< A N) (distinct pn p))) (check-sat) (pop)
; 3 SAT: weakened transitions actually violate the successor invariant.
(push) (assert (and (= p 1) (< D A) (not (inv 2 A D)))) (check-sat) (pop)
(push) (assert (and (= p 1) (= D A) (not (inv 1 A (+ D 1))))) (check-sat) (pop)
(push) (assert (and (= p 0) (< A N) (not (inv 3 A D)))) (check-sat) (pop)
; 3 SAT: zero-field publication, partial abort, nonempty cleanup step.
(push) (assert (and (= N 0) publish)) (check-sat) (pop)
(push) (assert (and (> A 0) (< A N) abort)) (check-sat) (pop)
(push) (assert (and (> N 2) drop)) (check-sat) (pop)
