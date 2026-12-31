; Abstract composition of generation fencing and occupied-slot accounting.
; Internal operations and legal settlements are abstracted, not runtime refinement.
(set-logic QF_LIA)
(declare-const limit Int)
(declare-const cap Int)
(declare-const g Int)
(declare-const issued Int)
(declare-const live Int)
(declare-const retired Bool)
(declare-const op Int)
(define-fun valid ((g Int) (i Int) (l Int) (r Bool)) Bool
  (and (<= 1 limit 9223372036854775807) (<= 1 cap 256)
       (<= 1 g limit) (<= 0 i limit) (<= 0 l cap) (<= l i)
       (=> r (and (= g limit) (= l 0)))))
; 0 open, 1 settle, 2 internal, 3 restart (retire at generation limit).
(define-fun enabled () Bool
  (and (not retired)
       (or (and (= op 0) (< live cap) (< issued limit))
           (and (or (= op 1) (= op 2)) (> live 0)) (= op 3))))
(define-fun reset () Bool (and enabled (= op 3) (< g limit)))
(define-fun retire () Bool (and enabled (= op 3) (= g limit)))
(define-fun ng () Int (ite reset (+ g 1) g))
(define-fun ni () Int (ite reset 0 (+ issued (ite (and enabled (= op 0)) 1 0))))
(define-fun nl () Int (ite (or reset retire) 0 (+ live (ite (and enabled (= op 0)) 1 0) (ite (and enabled (= op 1)) (- 1) 0))))
(define-fun nr () Bool (or retired retire))
(assert (valid g issued live retired))
; Initial and inductive validity.
(push) (assert (not (valid 1 0 0 false))) (check-sat) (pop)
(push) (assert (not (valid ng ni nl nr))) (check-sat) (pop)
; Denial is exact no-op; no activity after retirement.
(push) (assert (not enabled)) (assert (or (distinct g ng) (distinct issued ni) (distinct live nl) (distinct retired nr))) (check-sat) (pop)
(push) (assert retired) (assert enabled) (check-sat) (pop)
; Incarnation change clears all slots and the issuance frontier.
(push) (assert reset) (assert (or (distinct ng (+ g 1)) (distinct ni 0) (distinct nl 0) nr)) (check-sat) (pop)
; Retirement clears slots but never advances or resets counters.
(push) (assert retire) (assert (or (distinct ng g) (distinct ni issued) (distinct nl 0) (not nr))) (check-sat) (pop)
; Session minting strictly advances lexicographic generation/session frontier.
(push) (assert (and enabled (= op 0))) (assert (not (and (= ng g) (= ni (+ issued 1)) (= nl (+ live 1))))) (check-sat) (pop)
(push) (assert (or reset (and enabled (= op 0)))) (assert (not (or (> ng g) (and (= ng g) (> ni issued))))) (check-sat) (pop)
; No other operation can decrease frontier lexicographically.
(push) (assert (or (< ng g) (and (= ng g) (< ni issued)))) (check-sat) (pop)
; Nonvacuity for open, settlement, internal, restart, retirement, denied full.
(push) (assert enabled) (assert (= op 0)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 1)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (check-sat) (pop)
(push) (assert reset) (check-sat) (pop)
(push) (assert retire) (check-sat) (pop)
(push) (assert (= op 0)) (assert (= live cap)) (assert (not enabled)) (check-sat) (pop)
; Mutant witnesses: reset without clearing slots, refund ID on settlement,
; advance generation at exhaustion, fail to preserve retirement.
(push) (assert reset) (assert (> live 0)) (assert (not (valid ng 0 live false))) (check-sat) (pop)
(push) (assert (and enabled (= op 1))) (assert (< (- issued 1) issued)) (check-sat) (pop)
(push) (assert retire) (assert (not (valid (+ g 1) issued 0 true))) (check-sat) (pop)
(push) (assert retire) (assert (not retired)) (assert (distinct nr false)) (check-sat) (pop)
