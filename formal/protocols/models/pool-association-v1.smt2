; MODEL_ONLY: two distinct ledger identities, monotone historical association.
; Successful admissions and clean storage release abstracted as trusted events.
(set-logic QF_LIA)
(declare-const a Bool)
(declare-const b Bool)
(declare-const association Int)
(declare-const released Bool)
(declare-const op Int)
(declare-const target Int)
(declare-const admission Bool)
(declare-const clean Bool)
(declare-const ledger_drained Bool)
; association: 0 unused, 1 only A, 2 only B, 3 mixed.
(define-fun state ((x Bool) (y Bool)) Int (+ (ite x 1 0) (ite y 2 0)))
(define-fun valid () Bool (or (= target 1) (= target 2)))
(define-fun admitted () Bool (and (= op 0) admission valid (not released)))
(define-fun na () Bool (or a (and admitted (= target 1))))
(define-fun nb () Bool (or b (and admitted (= target 2))))
(define-fun ns () Int (ite admitted (ite (= association 0) target (ite (= association target) association 3)) association))
(define-fun nr () Bool (or released (and (= op 1) clean)))
(define-fun gate () Bool (and (= op 2) released valid (= association target) ledger_drained))
(assert (= association (state a b)))
; Initial and inductive historical association.
(push) (assert (distinct (state false false) 0)) (check-sat) (pop)
(push) (assert (distinct ns (state na nb))) (check-sat) (pop)
; Denied admission cannot bind, mixed state never becomes exclusive.
(push) (assert (not admitted)) (assert (distinct ns association)) (check-sat) (pop)
(push) (assert (= association 3)) (assert (distinct ns 3)) (check-sat) (pop)
; Storage release monotone and admission fenced after release.
(push) (assert released) (assert (or (not nr) admitted)) (check-sat) (pop)
; Combined gate authenticates exactly one historical ledger.
(push) (assert gate) (assert (or (and (= target 1) (or (not a) b)) (and (= target 2) (or (not b) a)))) (check-sat) (pop)
(push) (assert gate) (assert (or (not released) (not ledger_drained))) (check-sat) (pop)
(push) (assert gate) (assert (or (= association 0) (= association 3))) (check-sat) (pop)
; Feasible exclusive gate and mixed reuse.
(push) (assert gate) (assert (= target 1)) (check-sat) (pop)
(push) (assert admitted) (assert (= association 1)) (assert (= target 2)) (assert (= ns 3)) (check-sat) (pop)
; Defective caller-only gate accepts foreign, unused, mixed association.
(push) (assert released) (assert ledger_drained) (assert (= association 1)) (assert (= target 2)) (assert (not gate)) (check-sat) (pop)
(push) (assert released) (assert ledger_drained) (assert (= association 0)) (assert valid) (assert (not gate)) (check-sat) (pop)
(push) (assert released) (assert ledger_drained) (assert (= association 3)) (assert valid) (assert (not gate)) (check-sat) (pop)
