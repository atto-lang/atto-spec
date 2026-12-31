; MODEL_ONLY: one serialized registry slot, opaque owner equality, u64 serial.
; Actual driver quiescence and lock linearization are external assumptions.
(set-logic QF_BV)
(declare-const serial (_ BitVec 64))
(declare-const receipt (_ BitVec 64))
(declare-const phase (_ BitVec 2)) ; 0 free, 1 live, 2 cancelled, 3 quarantine
(declare-const closed Bool)
(declare-const failed Bool)
(declare-const owner_ok Bool)
(define-fun max64 () (_ BitVec 64) #xffffffffffffffff)
(define-fun eligible () Bool (and (= phase #b00) (not closed) (not failed) (distinct serial max64)))
(define-fun fresh () (_ BitVec 64) (bvadd serial (_ bv1 64)))
(define-fun authenticated () Bool (and owner_ok (= serial receipt)))
(define-fun pending () Bool (or (= phase #b01) (= phase #b10)))
(define-fun settle () Bool (and (not failed) authenticated pending))
(define-fun cancel () Bool (and (not failed) authenticated (= phase #b01)))
(define-fun quarantine () Bool (and authenticated pending))
; Allocation increases serial, never wraps and never reissues an older receipt.
(push)(assert eligible)(assert (not (bvugt fresh serial)))(check-sat)(pop)
(push)(assert eligible)(assert (bvule receipt serial))(assert (= receipt fresh))(check-sat)(pop)
; Foreign/stale/duplicate and quarantined settlement are denied.
(push)(assert settle)(assert (not owner_ok))(check-sat)(pop)
(push)(assert settle)(assert (distinct receipt serial))(check-sat)(pop)
(push)(assert settle)(assert (= phase #b00))(check-sat)(pop)
(push)(assert settle)(assert (= phase #b11))(check-sat)(pop)
; Cancellation is not settlement and failure blocks ordinary progress.
(push)(assert cancel)(assert (distinct phase #b01))(check-sat)(pop)
(push)(assert failed)(assert (or eligible settle cancel))(check-sat)(pop)
; A last serial can settle but cannot be enrolled again.
(push)(assert (= serial max64))(assert eligible)(check-sat)(pop)
(push)(assert (= serial max64))(assert settle)(check-sat)(pop)
; Nonvacuity.
(push)(assert eligible)(check-sat)(pop)
(push)(assert cancel)(check-sat)(pop)
(push)(assert quarantine)(check-sat)(pop)
; Mutation witnesses: missing wrap guard; omitted owner; omitted serial; treating cancellation as free.
(push)(assert (= phase #b00))(assert (not closed))(assert (not failed))(assert (= serial max64))(assert (= fresh (_ bv0 64)))(check-sat)(pop)
(push)(assert pending)(assert (not failed))(assert (= serial receipt))(assert (not owner_ok))(check-sat)(pop)
(push)(assert pending)(assert (not failed))(assert owner_ok)(assert (distinct serial receipt))(check-sat)(pop)
(push)(assert (= phase #b10))(assert (not closed))(assert (not failed))(assert (distinct serial max64))(assert (not eligible))(check-sat)(pop)
