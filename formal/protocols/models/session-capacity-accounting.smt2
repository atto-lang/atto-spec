; Abstract per-generation capacity and issuance accounting; no runtime refinement claim.
; Assumes graph legality and exhaustion/identity guards for admitted local operations.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const limit Int)
(declare-const issued Int)
(declare-const owned Int)
(declare-const prepared Int)
(declare-const admitted Int)
(declare-const committed Int)
(declare-const terminal Int)
(declare-const op Int)
(define-fun live () Int (+ owned prepared admitted committed terminal))
(define-fun valid () Bool
  (and (<= 1 cap 256) (<= 1 limit 9223372036854775807)
       (<= 0 issued limit) (<= 0 live cap) (<= live issued)
       (>= owned 0) (>= prepared 0) (>= admitted 0) (>= committed 0) (>= terminal 0)))
; 0 open, 1 prepare, 2 admit, 3 commit, 4 reply nonterminal, 5 reply terminal,
; 6 abort owned, 7 cancel prepared, 8 cancel admitted, 9 cancel committed,
; 10 complete terminal, 11 abort terminal, 12 retire exhausted owner.
(define-fun enabled () Bool
  (or (and (= op 0) (< live cap) (< issued limit))
      (and (or (= op 1) (= op 6) (= op 12)) (> owned 0))
      (and (or (= op 2) (= op 7)) (> prepared 0))
      (and (or (= op 3) (= op 8)) (> admitted 0))
      (and (or (= op 4) (= op 5) (= op 9)) (> committed 0))
      (and (or (= op 10) (= op 11)) (> terminal 0))))
(define-fun ni () Int (+ issued (ite (and enabled (= op 0)) 1 0)))
(define-fun no () Int (+ owned (ite (and enabled (or (= op 0) (= op 4))) 1 0) (ite (and enabled (or (= op 1) (= op 6) (= op 12))) (- 1) 0)))
(define-fun np () Int (+ prepared (ite (and enabled (= op 1)) 1 0) (ite (and enabled (or (= op 2) (= op 7))) (- 1) 0)))
(define-fun na () Int (+ admitted (ite (and enabled (= op 2)) 1 0) (ite (and enabled (or (= op 3) (= op 8))) (- 1) 0)))
(define-fun nc () Int (+ committed (ite (and enabled (= op 3)) 1 0) (ite (and enabled (or (= op 4) (= op 5) (= op 9))) (- 1) 0)))
(define-fun nt () Int (+ terminal (ite (and enabled (= op 5)) 1 0) (ite (and enabled (or (= op 10) (= op 11))) (- 1) 0)))
(define-fun next_live () Int (+ no np na nc nt))
(assert valid)
; Inductive conservation and bounds.
(push) (assert (or (< ni 0) (> ni limit) (< next_live 0) (> next_live cap) (> next_live ni) (< no 0) (< np 0) (< na 0) (< nc 0) (< nt 0))) (check-sat) (pop)
; Denied operations do not debit capacity or issuance.
(push) (assert (not enabled)) (assert (or (distinct ni issued) (distinct no owned) (distinct np prepared) (distinct na admitted) (distinct nc committed) (distinct nt terminal))) (check-sat) (pop)
; Only open increments issuance; internal phases preserve occupied slots.
(push) (assert enabled) (assert (or (and (= op 0) (distinct ni (+ issued 1))) (and (distinct op 0) (distinct ni issued)))) (check-sat) (pop)
(push) (assert enabled) (assert (<= 1 op 5)) (assert (distinct next_live live)) (check-sat) (pop)
; Settlement frees exactly one slot, not an issuance number.
(push) (assert enabled) (assert (<= 6 op 12)) (assert (or (distinct next_live (- live 1)) (distinct ni issued))) (check-sat) (pop)
; Open at full capacity or exhausted issuance is impossible.
(push) (assert (= op 0)) (assert (or (= live cap) (= issued limit))) (assert enabled) (check-sat) (pop)
; Nonvacuity: each operation is possible in some valid state.
(push) (assert (= op 0)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 1)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 2)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 3)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 4)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 5)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 6)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 7)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 8)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 9)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 10)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 11)) (assert enabled) (check-sat) (pop)
(push) (assert (= op 12)) (assert enabled) (check-sat) (pop)
; Defect witnesses: debit a full-capacity denial, lose slot at admission, refund issuance on settlement.
(push) (assert (= op 0)) (assert (= live cap)) (assert (< issued limit)) (assert (distinct (+ issued 1) ni)) (check-sat) (pop)
(push) (assert (= op 2)) (assert enabled) (assert (distinct (- next_live 1) live)) (check-sat) (pop)
(push) (assert (= op 6)) (assert enabled) (assert (distinct (- ni 1) issued)) (check-sat) (pop)
