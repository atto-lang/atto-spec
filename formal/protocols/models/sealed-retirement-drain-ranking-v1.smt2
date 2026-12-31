; MODEL_ONLY: sealed, failure-free drain with two physical slots and independent
; pool/ledger debt counters. Atomic transitions and authentic settlement assumed.
; No claim of scheduler fairness or eventual physical completion.
(set-logic QF_LIA)
(set-option :timeout 10000)
(declare-const a Bool)
(declare-const b Bool)
(declare-const pool Int)
(declare-const ledger Int)
(declare-const failed Bool)
(declare-const published Bool)
(declare-const op Int) ; 0 stutter/cancel, 1/2 settle slot, 3/4 drain debt, 5 fault, 6 publish
(declare-const exact Bool)
(define-fun max64 () Int 18446744073709551615)
(define-fun debt ((x Bool) (y Bool) (p Int) (l Int)) Int
 (+ (ite x 1 0) (ite y 1 0) p l))
(define-fun rank () Int (debt a b pool ledger))
(define-fun clean () Bool (and (not failed) (= rank 0)))
(define-fun available () Bool (and (not failed) (not published)))
(define-fun da () Bool (and available exact (= op 1) a))
(define-fun db () Bool (and available exact (= op 2) b))
(define-fun dp () Bool (and available exact (= op 3) (> pool 0)))
(define-fun dl () Bool (and available exact (= op 4) (> ledger 0)))
(define-fun progress () Bool (or da db dp dl))
(define-fun fault () Bool (and available (= op 5)))
(define-fun publish () Bool (and available clean (= op 6)))
(define-fun na () Bool (and a (not da)))
(define-fun nb () Bool (and b (not db)))
(define-fun np () Int (- pool (ite dp 1 0)))
(define-fun nl () Int (- ledger (ite dl 1 0)))
(define-fun nf () Bool (or failed fault))
(define-fun nr () Int (debt na nb np nl))
(define-fun pub1 () Bool (or published publish))
(assert (and (<= 0 pool max64) (<= 0 ledger max64)))
(assert (=> published clean))
; Inductive range and publication invariant, full mathematical rank avoids u64 overflow.
(push)(assert (not (and (<= 0 np max64) (<= 0 nl max64) (<= 0 nr (+ 2 (* 2 max64))) (=> pub1 (and (not nf) (= nr 0))))))(check-sat)(pop)
; An authenticated successful drain reduces rank by exactly one, all others preserve it.
(push)(assert progress)(assert (distinct nr (- rank 1)))(check-sat)(pop)
(push)(assert (not progress))(assert (distinct nr rank))(check-sat)(pop)
(push)(assert (> nr rank))(check-sat)(pop)
; Failure and final publication are terminal for debt-changing transitions.
(push)(assert (or failed published))(assert (or progress fault publish))(check-sat)(pop)
(push)(assert failed)(assert (not nf))(check-sat)(pop)
(push)(assert publish)(assert (or failed (> rank 0)))(check-sat)(pop)
; Cancellation/stale observations must not discharge obligations.
(push)(assert (or (= op 0) (not exact)))(assert progress)(check-sat)(pop)
; Existence of a progress step, conditional on delivery of an authentic eligible receipt.
(push)(assert available)(assert (> rank 0))(assert exact)
(assert (= op (ite a 1 (ite b 2 (ite (> pool 0) 3 4)))))
(assert (not progress))(check-sat)(pop)
; Nonvacuity: physical, pool, ledger and final publication are attainable.
(push)(assert da)(assert b)(check-sat)(pop)
(push)(assert db)(assert (not a))(check-sat)(pop)
(push)(assert dp)(assert (= pool max64))(check-sat)(pop)
(push)(assert dl)(assert (= ledger max64))(check-sat)(pop)
(push)(assert publish)(check-sat)(pop)
; Controls: ignoring either debt, cancelling as if settled, and no progress delivery.
(push)(assert available)(assert (not a))(assert (not b))(assert (= pool 0))(assert (> ledger 0))(assert (not clean))(check-sat)(pop)
(push)(assert available)(assert (not a))(assert (not b))(assert (= ledger 0))(assert (> pool 0))(assert (not clean))(check-sat)(pop)
(push)(assert available)(assert a)(assert (not b))(assert (= pool 0))(assert (= ledger 0))(assert (= op 0))(assert (= nr 1))(check-sat)(pop)
(push)(assert available)(assert (> rank 0))(assert (= op 0))(assert (= nr rank))(check-sat)(pop)
; A fault with outstanding debt can intentionally prevent normal retirement.
(push)(assert fault)(assert (> rank 0))(assert nf)(assert (not pub1))(check-sat)(pop)
