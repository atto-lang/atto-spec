; Ordered partial-construction rollback, arbitrary finite capacity <= 256.
; Each successful cleanup step retires the last live slot. No destructor implementation,
; scheduler fairness, mid-destructor failure or physical memory correspondence claim.
(set-logic QF_LIA)
; phase: 0 building, 1 published, 2 rolling back, 3 disposing, 4 aborted, 5 disposed.
; n is the initialized prefix length, live is its remaining live prefix length.
(declare-const cap Int)
(declare-const p Int)
(declare-const n Int)
(declare-const live Int)
(declare-const freed Int)
(declare-const op Int)
(declare-const slot Int)
(define-fun inv ((q Int) (k Int) (l Int) (f Int)) Bool
 (and (<= 0 q 5) (<= 0 l k cap) (= (+ l f) k) (>= f 0)
  (=> (= q 0) (= l k))
  (=> (= q 1) (and (= k cap) (= l k)))
  (=> (or (= q 3) (= q 5)) (= k cap))
  (=> (>= q 4) (= l 0))))
; 0 allocate, 1 publish, 2 abort, 3 start dispose, 4 release tail, 5 finish cleanup.
(define-fun alloc () Bool (and (= op 0) (= p 0) (< n cap) (= slot n)))
(define-fun publish () Bool (and (= op 1) (= p 0) (= n cap)))
(define-fun abort () Bool (and (= op 2) (= p 0)))
(define-fun dispose () Bool (and (= op 3) (= p 1)))
(define-fun cleanup () Bool (or (= p 2) (= p 3)))
(define-fun release () Bool (and (= op 4) cleanup (> live 0) (= slot (- live 1))))
(define-fun finish () Bool (and (= op 5) cleanup (= live 0)))
(define-fun enabled () Bool (or alloc publish abort dispose release finish))
(define-fun np () Int (ite publish 1 (ite abort 2 (ite dispose 3 (ite finish (ite (= p 2) 4 5) p)))))
(define-fun nn () Int (+ n (ite alloc 1 0)))
(define-fun nl () Int (+ live (ite alloc 1 0) (ite release (- 1) 0)))
(define-fun nf () Int (+ freed (ite release 1 0)))
; Rank counts remaining releases plus finalization.
(define-fun rank ((q Int) (l Int)) Int (ite (or (= q 2) (= q 3)) (+ l 1) 0))
(assert (and (<= 1 cap 256) (inv p n live freed)))
; Inductive conservation and phase safety.
(push 1) (assert (not (inv np nn nl nf))) (check-sat) (pop 1)
; Invalid request changes no state.
(push 1) (assert (not enabled)) (assert (or (distinct np p) (distinct nn n) (distinct nl live) (distinct nf freed))) (check-sat) (pop 1)
; No publication of partial construction.
(push 1) (assert (= p 0)) (assert (< n cap)) (assert (= np 1)) (check-sat) (pop 1)
; No premature finalization.
(push 1) (assert cleanup) (assert (> live 0)) (assert (>= np 4)) (check-sat) (pop 1)
; Wrong-order or duplicate release rejected (live slots are indices [0,live)).
(push 1) (assert release) (assert (distinct slot (- live 1))) (check-sat) (pop 1)
; All enabled cleanup actions strictly decrease the natural rank.
(push 1) (assert cleanup) (assert enabled) (assert (>= (rank np nl) (rank p live))) (check-sat) (pop 1)
; No terminal resurrection.
(push 1) (assert (>= p 4)) (assert enabled) (check-sat) (pop 1)
; Nonvacuity: partial abort, valid release, empty finish, full disposal.
(push 1) (assert abort) (assert (< n cap)) (assert (> n 0)) (check-sat) (pop 1)
(push 1) (assert release) (assert (> live 1)) (check-sat) (pop 1)
(push 1) (assert finish) (assert (= p 2)) (check-sat) (pop 1)
(push 1) (assert dispose) (check-sat) (pop 1)
; Defective early finish violates invariant.
(push 1) (assert cleanup) (assert (> live 0)) (assert (not (inv (ite (= p 2) 4 5) n live freed))) (check-sat) (pop 1)
; Defective release without accounting violates conservation.
(push 1) (assert release) (assert (not (inv p n (- live 1) freed))) (check-sat) (pop 1)
; Wrong-order release witness: a non-tail live slot would be retired by a naive policy.
(push 1) (assert cleanup) (assert (= op 4)) (assert (<= 0 slot)) (assert (< slot (- live 1))) (assert (not enabled)) (check-sat) (pop 1)
