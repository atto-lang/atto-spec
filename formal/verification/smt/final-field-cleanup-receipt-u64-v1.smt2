; MODEL_ONLY: actual unsigned 64-bit counter with MAX reserved as exhaustion.
(set-logic QF_BV)
(declare-const n (_ BitVec 64))
(declare-const old (_ BitVec 64))
(declare-const request Bool)
(define-fun max-id () (_ BitVec 64) #xffffffffffffffff)
(define-fun one () (_ BitVec 64) #x0000000000000001)
(define-fun zero () (_ BitVec 64) #x0000000000000000)
(define-fun admit () Bool (and request (bvult n max-id)))
(define-fun nn () (_ BitVec 64) (ite admit (bvadd n one) n))
(define-fun result () (_ BitVec 64) (ite admit n zero))
(assert (bvuge n one))
; Six safety obligations: nonzero successor, no wrap, nonzero issuable
; identity, no reissue of earlier IDs, exhaustion and no-request stutter.
(push) (assert (= nn zero)) (check-sat) (pop)
(push) (assert (bvult nn n)) (check-sat) (pop)
(push) (assert (and admit (or (= result zero) (= result max-id)))) (check-sat) (pop)
(push) (assert (and admit (bvuge old one) (bvult old n) (= old result))) (check-sat) (pop)
(push) (assert (and (= n max-id) (or admit (distinct nn n) (distinct result zero)))) (check-sat) (pop)
(push) (assert (and (not request) (or (distinct nn n) (distinct result zero)))) (check-sat) (pop)
; Three SAT controls: last legal allocation, exhaustion, unchecked wrap.
(push) (assert (and request (= n #xfffffffffffffffe) admit (= nn max-id))) (check-sat) (pop)
(push) (assert (and request (= n max-id) (not admit))) (check-sat) (pop)
(push) (assert (and (= n max-id) (= (bvadd n one) zero))) (check-sat) (pop)
