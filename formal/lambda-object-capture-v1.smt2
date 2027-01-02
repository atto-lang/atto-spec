; What a lambda does with one object from outside: who owns it at every step.
; Companion of closure-lifecycle.smt2, which models the environment itself.
; Rules: decisions/2027-01-01-objects-in-lambdas.md
; The checks are inductive, so they hold for any number of calls.
; Not modelled: threads, real destructors, or any compiler.
(set-logic QF_LIA)
(declare-const lent Bool)                       ; the function only borrows the object
(declare-const o Int) (declare-const o2 Int)    ; owner: 0 outside, 1 lambda, 2 dropped, 3 given away
(declare-const u Bool) (declare-const u2 Bool)  ; the function may use the old name
(declare-const e Int) (declare-const e2 Int)    ; lambda: 0 none, 1 being built, 2 usable, 3 ending, 4 gone
(declare-const c Int) (declare-const c2 Int)    ; calls in progress, 0 or 1
(declare-const r Bool) (declare-const r2 Bool)  ; the function has returned
(declare-const d Int) (declare-const d2 Int)    ; how often the object was dropped

(define-fun inv ((o Int) (u Bool) (e Int) (c Int) (r Bool) (d Int)) Bool
 (and (<= 0 o) (<= o 2) (<= 0 e) (<= e 4) (<= 0 c) (<= c 1)
      (= d (ite (= o 2) 1 0))
      (=> u (and (= o 0) (not r)))
      (=> (and (= o 0) (not lent)) u)           ; an owned object always has somebody to drop it
      (=> (= o 1) (and (not lent) (<= 1 e) (<= e 3)))
      (=> (= e 2) (= o 1))
      (=> (= c 1) (and (= o 1) (or (= e 2) (= e 3))))))
(define-fun start () Bool (and (= e 0) (not r) (= e2 1) (= o2 o) (= u2 u) (= c2 c) (= r2 r) (= d2 d)))
(define-fun capture () Bool (and (= e 1) (= o 0) u (not lent) (= o2 1) (not u2) (= e2 e) (= c2 c) (= r2 r) (= d2 d)))
(define-fun publish () Bool (and (= e 1) (= o 1) (= e2 2) (= o2 o) (= u2 u) (= c2 c) (= r2 r) (= d2 d)))
(define-fun call () Bool (and (= e 2) (= c 0) (= c2 1) (= o2 o) (= u2 u) (= e2 e) (= r2 r) (= d2 d)))
(define-fun finish-call () Bool (and (= c 1) (= c2 0) (= o2 o) (= u2 u) (= e2 e) (= r2 r) (= d2 d)))
; The lambda is dropped or replaced, or a panic stops its creation.
(define-fun end-lambda () Bool (and (or (= e 1) (= e 2)) (= e2 3) (= o2 o) (= u2 u) (= c2 c) (= r2 r) (= d2 d)))
(define-fun drop-kept () Bool (and (= e 3) (= c 0) (= o 1) (= o2 2) (= d2 (+ d 1)) (= u2 u) (= e2 e) (= c2 c) (= r2 r)))
(define-fun reclaim () Bool (and (= e 3) (= c 0) (not (= o 1)) (= e2 4) (= o2 o) (= u2 u) (= c2 c) (= r2 r) (= d2 d)))
; Leaving the function drops the object only if the function still owns it.
(define-fun leave () Bool
 (and (not r) r2 (not u2) (= e2 e) (= c2 c)
      (ite (and u (not lent)) (and (= o2 2) (= d2 (+ d 1))) (and (= o2 o) (= d2 d)))))
(define-fun owner-drop () Bool (and lent r (= o 0) (= o2 2) (= d2 (+ d 1)) (= u2 u) (= e2 e) (= c2 c) (= r2 r)))
(define-fun step () Bool
 (or start capture publish call finish-call end-lambda drop-kept reclaim leave owner-drop))

(echo "first-state-is-valid UNSAT")
(push) (assert (and (= o 0) u (= e 0) (= c 0) (not r) (= d 0))) (assert (not (inv o u e c r d))) (check-sat) (pop)
(assert (inv o u e c r d))
(echo "every-step-keeps-the-invariant UNSAT")
(push) (assert step) (assert (not (inv o2 u2 e2 c2 r2 d2))) (check-sat) (pop)
(echo "old-name-usable-after-capture UNSAT")
(push) (assert capture) (assert u2) (check-sat) (pop)
(echo "call-without-its-object UNSAT")
(push) (assert step) (assert (= c2 1)) (assert (not (= o2 1))) (check-sat) (pop)
(echo "object-dropped-twice UNSAT")
(push) (assert step) (assert (> d2 1)) (check-sat) (pop)
(echo "object-dropped-during-a-call UNSAT")
(push) (assert step) (assert (= c 1)) (assert (> d2 d)) (check-sat) (pop)
(echo "lambda-gone-but-object-leaked UNSAT")
(push) (assert step) (assert (= e2 4)) (assert (= o2 1)) (check-sat) (pop)
(echo "lent-object-kept UNSAT")
(push) (assert step) (assert lent) (assert (= o2 1)) (check-sat) (pop)
; The rules still allow what they should.
(echo "call-after-the-function-returned SAT")
(push) (assert call) (assert r) (check-sat) (pop)
(echo "capture-possible SAT")
(push) (assert capture) (check-sat) (pop)
; Each rule is needed: without it, a call finds no object.
(echo "without-rule-2-the-function-drops-a-kept-object SAT")
(push) (assert (and (= e 2) (= o 1) (= c 1) (not r) (not lent)))
 (assert (and (= o2 2) (= d2 (+ d 1)) (= c2 c) (= e2 e) r2 (not u2)))
 (assert (and (= c2 1) (not (= o2 1)))) (check-sat) (pop)
(echo "without-rule-3-the-body-gives-the-object-away SAT")
(push) (assert (and (= e 2) (= o 1) (= c 1)))
 (assert (and (= o2 3) (= c2 0) (= e2 e) (= d2 d)))
 (assert (and (= e2 2) (not (= o2 1)))) (check-sat) (pop)
