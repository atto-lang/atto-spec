; MODEL_ONLY: unsigned 32-bit protocol mailbox accounting, single active callback.
; Exact serialized transitions, trusted FIFO front charge; no runtime refinement.
(set-logic QF_BV)
(declare-const slots (_ BitVec 32))
(declare-const cap (_ BitVec 32))
(declare-const q (_ BitVec 32))
(declare-const qb (_ BitVec 32))
(declare-const ab (_ BitVec 32))
(declare-const length (_ BitVec 32))
(declare-const front (_ BitVec 32))
(declare-const closed Bool)
(declare-const op (_ BitVec 3))
(define-fun zero () (_ BitVec 32) #x00000000)
(define-fun one () (_ BitVec 32) #x00000001)
(define-fun active ((b (_ BitVec 32))) (_ BitVec 32) (ite (= b zero) zero one))
(define-fun charge () (_ BitVec 32) (ite (= length zero) one length))
(define-fun valid ((n (_ BitVec 32)) (b (_ BitVec 32)) (a (_ BitVec 32))) Bool
  (and (bvule (active a) slots) (bvule n (bvsub slots (active a)))
       (bvule a cap) (bvule b (bvsub cap a))
       (bvule n b) (= (= n zero) (= b zero)) (bvule a #x00100000)))
(assert (and (bvuge slots one) (bvule slots #x00001000)
             (bvuge cap one) (bvule cap #x01000000)))
(assert (valid q qb ab))
(define-fun admit () Bool (and (not closed) (bvult q (bvsub slots (active ab)))
  (bvule length #x00100000) (bvule charge (bvsub (bvsub cap ab) qb))))
; Trusted FIFO witness: the front belongs to the aggregate, and remaining
; records have positive charges. This does not establish identity/order.
(define-fun dispatch () Bool (and (not closed) (= ab zero) (bvugt q zero)
  (bvuge front one) (bvule front #x00100000) (bvule front qb)
  (bvule (bvsub q one) (bvsub qb front))
  (= (= q one) (= qb front))))
; op: admit=0, dispatch=1, callback return=2, STOP=3, cancel intent=4.
(define-fun enabled () Bool (or (and (= op #b000) admit) (and (= op #b001) dispatch)
  (and (= op #b010) (bvugt ab zero)) (= op #b011) (= op #b100)))
(define-fun qn () (_ BitVec 32) (ite (= op #b011) zero (ite (= op #b000) (bvadd q one) (ite (= op #b001) (bvsub q one) q))))
(define-fun bn () (_ BitVec 32) (ite (= op #b011) zero (ite (= op #b000) (bvadd qb charge) (ite (= op #b001) (bvsub qb front) qb))))
(define-fun an () (_ BitVec 32) (ite (= op #b010) zero (ite (= op #b001) front ab)))
(define-fun cn () Bool (or closed (= op #b011)))
(define-fun total () (_ BitVec 32) (bvadd qb ab))
(define-fun totaln () (_ BitVec 32) (bvadd bn an))
; 1 bounded admission and transition preservation.
(push) (assert enabled) (assert (not (valid qn bn an))) (check-sat) (pop)
; 2 sums cannot wrap, including intermediate admission addition.
(push) (assert enabled) (assert (or (bvult total qb) (bvult totaln bn))) (check-sat) (pop)
; 3 safe admit implies positive charge and exact nonwrapping addition.
(push) (assert admit) (assert (or (= charge zero) (bvult (bvadd total charge) total) (bvugt (bvadd total charge) cap))) (check-sat) (pop)
; 4 dispatch transfers debt, never refunds it.
(push) (assert enabled) (assert (= op #b001)) (assert (distinct totaln total)) (check-sat) (pop)
; 5 cancellation does not refund or alter closure.
(push) (assert (= op #b100)) (assert (or (distinct totaln total) (distinct qn q) (distinct cn closed))) (check-sat) (pop)
; 6 STOP clears only queued debt and retains active charge.
(push) (assert (= op #b011)) (assert (or (distinct totaln ab) (distinct qn zero) (not cn))) (check-sat) (pop)
; 7 closed never admits or dispatches and closure is irreversible.
(push) (assert closed) (assert enabled) (assert (or admit dispatch (not cn))) (check-sat) (pop)
; 8 closed, empty and byte-zero is equivalent to no queued or active records.
(push) (assert closed) (assert (distinct (= total zero) (and (= q zero) (= ab zero)))) (check-sat) (pop)
; nonvacuity: a full byte budget can still have an unused record slot.
(push) (assert (= length zero)) (assert (not closed)) (assert (bvult q (bvsub slots (active ab)))) (assert (= total cap)) (assert (not admit)) (check-sat) (pop)
; mutant zero-byte charging would admit the same empty record.
(push) (assert (= length zero)) (assert (not closed)) (assert (bvult q (bvsub slots (active ab)))) (assert (= total cap)) (assert (bvule length (bvsub cap total))) (assert (not admit)) (check-sat) (pop)
; mutant refund at dispatch would undercount a live callback.
(push) (assert dispatch) (assert (distinct (bvsub total front) total)) (check-sat) (pop)
; mutant STOP clears active debt and permits false retirement.
(push) (assert (= op #b011)) (assert (bvugt ab zero)) (assert (bvugt totaln zero)) (check-sat) (pop)
; mutant unchecked 32-bit sum can wrap if arbitrary length admitted before bound.
(push) (assert (bvugt total zero)) (assert (bvugt length #x00100000)) (assert (bvult (bvadd total length) total)) (assert (bvule (bvadd total length) cap)) (check-sat) (pop)
