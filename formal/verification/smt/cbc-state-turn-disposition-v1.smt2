; Abstract synchronous guest turn and terminal ticket disposition.
; The trusted host must establish physical unwind; no hostile Wasm auth proof.
(set-logic QF_LIA)
; phase 0 running, 1 normal return unwound, 2 trap unwound, 3 completed, 4 aborted.
(declare-const p Int)
(declare-const issued Int)
(declare-const live Int)
(declare-const left Int)
(declare-const revoked Int)
(declare-const op Int)
(define-fun inv ((q Int) (i Int) (a Int) (l Int) (r Int)) Bool
 (and (<= 0 q 4) (<= 0 i 64) (>= a 0) (>= l 0) (>= r 0)
  (= i (+ a l r)) (=> (< q 4) (= r 0)) (=> (>= q 3) (= a 0))))
; 0 enter, 1 leave, 2 normal unwind, 3 trap unwind, 4 settle.
(define-fun enter () Bool (and (= p 0) (= op 0) (< issued 64)))
(define-fun leave () Bool (and (= p 0) (= op 1) (> live 0)))
(define-fun normal () Bool (and (= p 0) (= op 2)))
(define-fun trap () Bool (and (= p 0) (= op 3)))
(define-fun settle () Bool (and (or (= p 1) (= p 2)) (= op 4)))
(define-fun abort () Bool (and settle (or (= p 2) (> live 0))))
(define-fun enabled () Bool (or enter leave normal trap settle))
(define-fun np () Int (ite normal 1 (ite trap 2 (ite settle (ite abort 4 3) p))))
(define-fun ni () Int (+ issued (ite enter 1 0)))
(define-fun na () Int (ite abort 0 (+ live (ite enter 1 0) (ite leave (- 1) 0))))
(define-fun nl () Int (+ left (ite leave 1 0)))
(define-fun nr () Int (+ revoked (ite abort live 0)))
(assert (inv p issued live left revoked))
; Inductive conservation and terminal discharge.
(push 1) (assert (not (inv np ni na nl nr))) (check-sat) (pop 1)
; Rejected transition is atomic.
(push 1) (assert (not enabled)) (assert (or (distinct np p) (distinct ni issued) (distinct na live) (distinct nl left) (distinct nr revoked))) (check-sat) (pop 1)
; No revocation before physical unwind.
(push 1) (assert (= p 0)) (assert (distinct nr revoked)) (check-sat) (pop 1)
; A trap cannot settle as success.
(push 1) (assert (= p 2)) (assert settle) (assert (distinct np 4)) (check-sat) (pop 1)
; Normal return with outstanding tickets must abort and account for them.
(push 1) (assert (= p 1)) (assert (> live 0)) (assert settle) (assert (or (distinct np 4) (distinct nr (+ revoked live)) (distinct na 0))) (check-sat) (pop 1)
; Clean normal return succeeds without revocation.
(push 1) (assert (= p 1)) (assert (= live 0)) (assert settle) (assert (or (distinct np 3) (distinct nr revoked))) (check-sat) (pop 1)
; No new ticket after unwind, and terminals are sticky.
(push 1) (assert (> p 0)) (assert enter) (check-sat) (pop 1)
(push 1) (assert (>= p 3)) (assert enabled) (check-sat) (pop 1)
; Nonvacuity: clean success, leaking normal return, trap with live tickets.
(push 1) (assert (= p 1)) (assert (= live 0)) (assert settle) (check-sat) (pop 1)
(push 1) (assert (= p 1)) (assert (> live 0)) (assert settle) (check-sat) (pop 1)
(push 1) (assert (= p 2)) (assert (> live 0)) (assert settle) (check-sat) (pop 1)
; Defective policies: mark leaked return complete, omit revocation accounting.
(push 1) (assert (= p 1)) (assert (> live 0)) (assert settle) (assert (not (inv 3 issued live left revoked))) (check-sat) (pop 1)
(push 1) (assert (= p 2)) (assert (> live 0)) (assert settle) (assert (not (inv 4 issued 0 left revoked))) (check-sat) (pop 1)
