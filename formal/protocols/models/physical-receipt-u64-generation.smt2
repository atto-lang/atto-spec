; MODEL_ONLY: one selected physical receipt slot, unsigned 64-bit generation.
; Exact trusted observer and serialized transitions; peer failure is sticky.
(set-logic QF_BV)
(declare-const g (_ BitVec 64))
(declare-const ticket (_ BitVec 64))
(declare-const foreign Bool)
(declare-const phase (_ BitVec 2))
(declare-const op (_ BitVec 3))
(declare-const sealed Bool)
(declare-const failed Bool)
(define-fun free () (_ BitVec 2) #b00)
(define-fun live () (_ BitVec 2) #b01)
(define-fun cancelled () (_ BitVec 2) #b10)
(define-fun quarantine () (_ BitVec 2) #b11)
(define-fun maxg () (_ BitVec 64) #xffffffffffffffff)
(define-fun good ((g (_ BitVec 64)) (p (_ BitVec 2)) (f Bool)) Bool
 (and (=> (= g #x0000000000000000) (= p free)) (=> (= p quarantine) f)))
(define-fun exact () Bool (and (not foreign) (= ticket g)))
(define-fun pending () Bool (or (= phase live) (= phase cancelled)))
; Issue, cancel, settle, quarantine, seal, peer failure.
(define-fun enabled () Bool
 (or (and (= op #b000) (not sealed) (not failed) (= phase free) (distinct g maxg))
     (and (= op #b001) (not failed) exact (= phase live))
     (and (= op #b010) (not failed) exact pending)
     (and (= op #b011) exact pending)
     (and (= op #b100) (not sealed))
     (and (= op #b101) (not failed))))
(define-fun ng () (_ BitVec 64) (ite (= op #b000) (bvadd g #x0000000000000001) g))
(define-fun np () (_ BitVec 2)
 (ite (= op #b000) live (ite (= op #b001) cancelled (ite (= op #b010) free (ite (= op #b011) quarantine phase)))))
(define-fun ns () Bool (or sealed (= op #b100)))
(define-fun nf () Bool (or failed (= op #b011) (= op #b101)))
(assert (good g phase failed))
; Base, induction, no wrap, monotonic generation.
(push) (assert (not (good #x0000000000000000 free false))) (check-sat) (pop)
(push) (assert enabled) (assert (not (good ng np nf))) (check-sat) (pop)
(push) (assert enabled) (assert (= op #b000)) (assert (not (bvugt ng g))) (check-sat) (pop)
(push) (assert enabled) (assert (bvult ng g)) (check-sat) (pop)
; Stale and foreign authority cannot change a pending slot.
(push) (assert enabled) (assert (or foreign (distinct ticket g))) (assert (or (= op #b001) (= op #b010) (= op #b011))) (check-sat) (pop)
(push) (assert enabled) (assert (bvult ticket g)) (assert (not (bvult ticket ng))) (check-sat) (pop)
; Exhaustion, sealing, sticky failure and quarantine.
(push) (assert (= g maxg)) (assert enabled) (assert (= op #b000)) (check-sat) (pop)
(push) (assert sealed) (assert enabled) (assert (or (not ns) (= op #b000))) (check-sat) (pop)
(push) (assert failed) (assert enabled) (assert (or (not nf) (= op #b000) (= op #b001) (= op #b010))) (check-sat) (pop)
(push) (assert (= phase quarantine)) (assert enabled) (assert (distinct np quarantine)) (check-sat) (pop)
; Feasibility: final generation can settle; exhaustion is free, not debt.
(push) (assert enabled) (assert (= op #b000)) (assert (= ng maxg)) (check-sat) (pop)
(push) (assert enabled) (assert (= op #b010)) (assert (= g maxg)) (assert sealed) (assert (= np free)) (check-sat) (pop)
; Weakened rules: wrapping issue; stale refund; foreign refund; refund after peer failure.
(push) (assert (= g maxg)) (assert (= phase free)) (assert (= op #b000)) (assert (bvult ng g)) (check-sat) (pop)
(push) (assert pending) (assert (bvult ticket g)) (assert (= op #b010)) (assert (= np free)) (assert (not enabled)) (check-sat) (pop)
(push) (assert pending) (assert foreign) (assert (= ticket g)) (assert (= op #b010)) (assert (not enabled)) (check-sat) (pop)
(push) (assert failed) (assert pending) (assert exact) (assert (= op #b010)) (assert (not enabled)) (check-sat) (pop)
