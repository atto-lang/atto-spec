; MODEL_ONLY: one exact child incarnation and its supervisor reservation.
; Stage 0 absent, 1 pending, 2 ready, 3 redeemed. The child may retire only
; when its pin debt is zero. Supervisor retirement requires no reservation.
; Numeric ID reuse is abstracted by distinct generation identities.
(set-logic QF_LIA)
(declare-const s Int)
(declare-const pins Int)
(declare-const live Bool)
(declare-const parent_live Bool)
(declare-const owner Int)
(declare-const caller Int)
(declare-const op Int)
(define-fun inv ((x Int) (p Int) (l Bool) (parent Bool)) Bool
 (and (<= 0 x) (<= x 3) (>= p 0)
      (= l (= x 1)) (=> (not l) (= p 0))
      (=> (or (= x 1) (= x 2)) parent)))
; Admit, charge, settle pin, retire child, redeem, retire parent, denial.
(define-fun legal () Bool
 (or (and (= op 0) (= s 0) parent_live)
     (and (= op 1) (= s 1)) (and (= op 2) (= s 1) (> pins 0))
     (and (= op 3) (= s 1) (= pins 0))
     (and (= op 4) (= s 2) (= caller owner) parent_live)
     (and (= op 5) parent_live (or (= s 0) (= s 3))) (= op 6)))
(define-fun sn () Int (ite (= op 0) 1 (ite (= op 3) 2 (ite (= op 4) 3 s))))
(define-fun pn () Int (+ pins (ite (= op 1) 1 (ite (= op 2) (- 1) 0))))
(define-fun ln () Bool (= sn 1))
(define-fun parentn () Bool (and parent_live (distinct op 5)))
(assert (and (inv s pins live parent_live) (> owner 0) (> caller 0) legal))
(push) (assert (not (inv sn pn ln parentn))) (check-sat) (pop)
(push) (assert (= op 4)) (assert (or live (> pins 0) (distinct caller owner))) (check-sat) (pop)
(push) (assert (= op 5)) (assert (or (= s 1) (= s 2))) (check-sat) (pop)
(push) (assert (= s 3)) (assert (distinct sn 3)) (check-sat) (pop)
(push) (assert (= op 2)) (assert (distinct sn s)) (check-sat) (pop)
(push) (assert (= sn 2)) (assert (or ln (> pn 0))) (check-sat) (pop)
(push) (assert (= op 6)) (assert (or (distinct sn s) (distinct pn pins) (distinct parentn parent_live))) (check-sat) (pop)
; All seven transition kinds reachable within the abstraction.
(push) (assert (= op 0)) (check-sat) (pop)
(push) (assert (= op 1)) (check-sat) (pop)
(push) (assert (= op 2)) (check-sat) (pop)
(push) (assert (= op 3)) (check-sat) (pop)
(push) (assert (= op 4)) (check-sat) (pop)
(push) (assert (= op 5)) (check-sat) (pop)
(push) (assert (= op 6)) (check-sat) (pop)
; Unsafe weakened rules: premature ready, foreign redemption, parent retirement
; while unread notice remains. Each is possible if the indicated guard is removed.
(push) (assert (= s 1)) (assert (> pins 0)) (assert (not (inv 2 pins false parent_live))) (check-sat) (pop)
(push) (assert (= s 2)) (assert (distinct caller owner)) (check-sat) (pop)
(push) (assert (= s 2)) (assert (not (inv s pins live false))) (check-sat) (pop)
