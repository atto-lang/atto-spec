; Sequential session-plan frame law for arbitrary integer site identities.
; Trusted source-plan metadata only; no claim of runtime authentication.
(set-logic QF_AUFLIA)
(declare-const phases (Array Int Int))
(declare-const ordinals (Array Int Int))
(declare-const site Int)
(declare-const observer Int)
(declare-const op Int)
(declare-const ticket_site Int)
(declare-const ticket_ordinal Int)
(declare-const terminal Bool)
(declare-const legal Bool)
(define-fun good ((p Int) (n Int)) Bool
  (and (<= 0 p) (<= p 3) (<= 0 n)
       (=> (= p 0) (= n 0)) (=> (= p 2) (> n 0))))
(define-fun phase () Int (select phases site))
(define-fun ordinal () Int (select ordinals site))
; 0 spawn, 1 call, 2 await correlated reply, 3 complete.
(define-fun admitted () Bool
  (or (and (= op 0) (= phase 0))
      (and (= op 1) (= phase 1) legal)
      (and (= op 2) (= phase 2) (= site ticket_site) (= ordinal ticket_ordinal))
      (and (= op 3) (= phase 1) terminal)))
(define-fun next_phase () Int
  (ite admitted (ite (= op 1) 2 (ite (= op 3) 3 1)) phase))
(define-fun next_ordinal () Int
  (ite (and admitted (= op 1)) (+ ordinal 1) ordinal))
(define-fun next_phases () (Array Int Int) (store phases site next_phase))
(define-fun next_ordinals () (Array Int Int) (store ordinals site next_ordinal))
(assert (good phase ordinal))
(assert (good (select phases observer) (select ordinals observer)))
; Pointwise induction at an arbitrary observer, and frame preservation.
(push) (assert (not (good (select next_phases observer) (select next_ordinals observer)))) (check-sat) (pop)
(push) (assert (distinct observer site)) (assert (or (distinct (select next_phases observer) (select phases observer)) (distinct (select next_ordinals observer) (select ordinals observer)))) (check-sat) (pop)
; Denials are exact no-ops.
(push) (assert (not admitted)) (assert (or (distinct next_phases phases) (distinct next_ordinals ordinals))) (check-sat) (pop)
; A foreign or stale ticket cannot grant a successor.
(push) (assert (= op 2)) (assert (or (distinct site ticket_site) (distinct ordinal ticket_ordinal))) (assert admitted) (check-sat) (pop)
; Completion is terminal for this source-local identity; no resurrection.
(push) (assert (= phase 3)) (assert admitted) (check-sat) (pop)
; An accepted call consumes owned phase; await does not increment ordinal.
(push) (assert admitted) (assert (= op 1)) (assert (or (distinct next_phase 2) (distinct next_ordinal (+ ordinal 1)))) (check-sat) (pop)
(push) (assert admitted) (assert (= op 2)) (assert (or (distinct next_phase 1) (distinct next_ordinal ordinal))) (check-sat) (pop)
; Every operation is nonvacuous.
(push) (assert (= op 0)) (assert admitted) (check-sat) (pop)
(push) (assert (= op 1)) (assert admitted) (check-sat) (pop)
(push) (assert (= op 2)) (assert admitted) (check-sat) (pop)
(push) (assert (= op 3)) (assert admitted) (check-sat) (pop)
; Mutant witnesses: ignore site, ignore ordinal, update the wrong site.
(push) (assert (= op 2)) (assert (= phase 2)) (assert (= ordinal ticket_ordinal)) (assert (distinct site ticket_site)) (assert (not admitted)) (check-sat) (pop)
(push) (assert (= op 2)) (assert (= phase 2)) (assert (= site ticket_site)) (assert (distinct ordinal ticket_ordinal)) (assert (not admitted)) (check-sat) (pop)
(push) (assert (= op 1)) (assert admitted) (assert (distinct observer site)) (assert (distinct (select (store phases observer next_phase) observer) (select phases observer))) (check-sat) (pop)
