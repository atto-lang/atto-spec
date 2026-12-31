; MODEL_ONLY: one prepared but unpublished worker, no successful OS spawn.
; Abstract independent peer physical debt e, with a sticky peer failure.
; Exact trusted nonstart, serialized steps, no scheduler or memory refinement.
(set-logic QF_LIA)
(declare-const p Int)
(declare-const e Int)
(declare-const sealed Bool)
(declare-const failed Bool)
(declare-const op Int)
; p=0 prepared/live, 1 logical settled/live, 2 cancelled,
; 3 physical acknowledged, 4 quarantined.
(define-fun good ((p Int) (e Int) (f Bool)) Bool
 (and (<= 0 p 4) (>= e 0) (=> (= p 4) f)
      (=> f (or (> e 0) (= p 4)))))
; logical rollback, mark cancel, acknowledge nonstart, quarantine,
; peer failure, peer return, seal.
(define-fun enabled () Bool
 (or (and (= op 0) (= p 0))
     (and (= op 1) (= p 1) (not failed))
     (and (= op 2) (= p 2) (not failed))
     (and (= op 3) (or (= p 1) (= p 2)) failed)
     (and (= op 4) (> e 0) (not failed))
     (and (= op 5) (> e 0) (not failed))
     (and (= op 6) (not sealed))))
(define-fun np () Int
 (ite (= op 0) 1 (ite (= op 1) 2 (ite (= op 2) 3 (ite (= op 3) 4 p)))))
(define-fun ne () Int (- e (ite (= op 5) 1 0)))
(define-fun nf () Bool (or failed (= op 4)))
(define-fun ns () Bool (or sealed (= op 6)))
(define-fun logical ((p Int)) Int (ite (= p 0) 1 0))
(define-fun physical ((p Int)) Int (ite (= p 3) 0 1))
(define-fun drain ((p Int) (e Int) (f Bool) (s Bool)) Bool
 (and s (not f) (= (+ (logical p) (physical p) e) 0)))
(define-fun rank ((p Int) (e Int) (f Bool) (s Bool)) Int
 (+ (ite (= p 0) 4 (ite (= p 1) 3 (ite (= p 2) 2 (ite (= p 4) 1 0))))
    (ite f e (* 2 e)) (ite s 0 1)))
(assert (good p e failed))
; Base and induction.
(push) (assert (not (good 0 e false))) (check-sat) (pop)
(push) (assert enabled) (assert (not (good np ne nf))) (check-sat) (pop)
; Logical rollback and cancellation do not refund the physical slot.
(push) (assert enabled) (assert (or (= op 0) (= op 1)))
 (assert (distinct (physical p) (physical np))) (check-sat) (pop)
; Only exact nonstart acknowledgment refunds the selected slot.
(push) (assert enabled)
 (assert (distinct (- (physical p) (physical np)) (ite (= op 2) 1 0))) (check-sat) (pop)
; Quarantine and peer failure prevent later acknowledgment, even after seal.
(push) (assert failed) (assert enabled)
 (assert (or (not nf) (= op 1) (= op 2) (= op 5))) (check-sat) (pop)
(push) (assert (= p 4)) (assert enabled) (assert (distinct np 4)) (check-sat) (pop)
(push) (assert failed) (assert enabled) (assert (drain np ne nf ns)) (check-sat) (pop)
; Independent peer return cannot refund selected debt; seal irreversible.
(push) (assert enabled) (assert (= op 5)) (assert (distinct np p)) (check-sat) (pop)
(push) (assert sealed) (assert enabled) (assert (not ns)) (check-sat) (pop)
; Strict productive rank and clean drain equivalence.
(push) (assert enabled) (assert (>= (rank np ne nf ns) (rank p e failed sealed))) (check-sat) (pop)
(push) (assert (or (< (rank p e failed sealed) 0) (> (rank p e failed sealed) (+ 5 (* 2 e))))) (check-sat) (pop)
(push) (assert (distinct (drain p e failed sealed) (= (rank p e failed sealed) 0))) (check-sat) (pop)
; Clean states have an enabled next event unless already drained.
(push) (assert (not failed)) (assert (not (drain p e failed sealed)))
 (assert (not (or (not sealed) (> e 0) (= p 0) (= p 1) (= p 2)))) (check-sat) (pop)
; Feasibility: clean nonstart acknowledgment and failed rollback quarantine.
(push) (assert enabled) (assert (= op 2)) (assert (drain np ne nf ns)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 3)) (assert (= np 4)) (check-sat) (pop)
; Weakened observers ignore physical debt, seal, or sticky failure.
(push) (assert (= p 1)) (assert (= e 0)) (assert sealed) (assert (not (drain p e failed sealed))) (check-sat) (pop)
(push) (assert (= p 3)) (assert (= e 0)) (assert (not sealed)) (assert (not (drain p e failed sealed))) (check-sat) (pop)
(push) (assert failed) (assert (= p 2)) (assert (= op 2)) (assert (not enabled)) (check-sat) (pop)
