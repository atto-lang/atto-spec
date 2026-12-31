; MODEL_ONLY. Closed actor with two pre-admitted worker obligations; arbitrary
; nonnegative byte extents (including zero). Each operation is serialized and
; the completion publication event assumes physical worker access has stopped.
; No implementation refinement, weak-memory, scheduling, or OS cancellation proof.
(set-logic QF_LIA)
(declare-const a Int)
(declare-const b Int)
(declare-const pa Int)
(declare-const pb Int)
(declare-const used Int)
(declare-const retired Bool)
(declare-const target Int)
(declare-const exact Bool)
(declare-const op Int)
; Phases: 0 worker, 1 cancellation requested, 2 callback pending,
; 3 callback running, 4 settled. op 0 cancel, 1 publish, 2 start,
; 3 finish, 4 retire. exact abstracts authenticated ledger/slot/serial.
(define-fun debt ((p Int) (w Int)) Int (ite (= p 4) 0 w))
(define-fun good ((p Int) (q Int) (u Int) (r Bool)) Bool
  (and (<= 0 p 4) (<= 0 q 4) (= u (+ (debt p a) (debt q b)))
       (>= u 0) (=> r (and (= p 4) (= q 4)))))
(define-fun phase () Int (ite (= target 0) pa pb))
(define-fun weight () Int (ite (= target 0) a b))
(define-fun local () Bool
  (and (not retired) exact (or (= target 0) (= target 1))
       (or (and (= op 0) (= phase 0))
           (and (= op 1) (<= phase 1))
           (and (= op 2) (= phase 2))
           (and (= op 3) (= phase 3)))))
(define-fun advance () Int (ite (= op 0) 1 (ite (= op 1) 2 (ite (= op 2) 3 4))))
(define-fun na () Int (ite (and local (= target 0)) advance pa))
(define-fun nb () Int (ite (and local (= target 1)) advance pb))
(define-fun nu () Int (ite (and local (= op 3)) (- used weight) used))
(define-fun nr () Bool (or retired (and (= op 4) (= pa 4) (= pb 4))))
(assert (>= a 0)) (assert (>= b 0))
(assert (good pa pb used retired))
; Base and inductive credit/retirement invariant.
(push) (assert (not (good 0 0 (+ a b) false))) (check-sat) (pop)
(push) (assert (not (good na nb nu nr))) (check-sat) (pop)
; An inexact receipt never mutates an obligation or credit.
(push) (assert (not exact)) (assert (or (distinct na pa) (distinct nb pb) (distinct nu used))) (check-sat) (pop)
; Successful local transitions cannot mutate the other worker.
(push) (assert local) (assert (or (and (= target 0) (distinct nb pb)) (and (= target 1) (distinct na pa)))) (check-sat) (pop)
; Cancellation/publication/start never release bytes; finish releases exactly its extent.
(push) (assert local) (assert (<= 0 op 2)) (assert (distinct nu used)) (check-sat) (pop)
(push) (assert local) (assert (= op 3)) (assert (distinct (- used nu) weight)) (check-sat) (pop)
; Replayed finish cannot refund a second time.
(push) (assert (= phase 4)) (assert (= op 3)) (assert (or (distinct nu used) (distinct na pa) (distinct nb pb))) (check-sat) (pop)
; Retirement cannot precede either settlement, including zero-byte work.
(push) (assert nr) (assert (or (distinct na 4) (distinct nb 4))) (check-sat) (pop)
; Local transitions cannot resurrect settled or retired obligations.
(push) (assert (or (and (= pa 4) (distinct na 4)) (and (= pb 4) (distinct nb 4)) (and retired (not nr)))) (check-sat) (pop)
; Reachability-domain witnesses (not proof of physical scheduling).
(push) (assert local) (assert (= op 0)) (check-sat) (pop)
(push) (assert local) (assert (= op 1)) (assert (= phase 1)) (check-sat) (pop)
(push) (assert local) (assert (= op 2)) (check-sat) (pop)
(push) (assert local) (assert (= op 3)) (assert (> weight 0)) (check-sat) (pop)
; Weakened guards and accounting: zero-byte outstanding work, cancellation
; refund, foreign receipt refund, duplicate finish, and peer refund.
(push) (assert (= used 0)) (assert (distinct pa 4)) (assert (not (good pa pb used true))) (check-sat) (pop)
(push) (assert local) (assert (= op 0)) (assert (> weight 0)) (assert (not (good na nb (- used weight) nr))) (check-sat) (pop)
(push) (assert (not exact)) (assert (not retired)) (assert (= target 0)) (assert (= pa 3)) (assert (> a 0)) (assert (distinct (- used a) nu)) (check-sat) (pop)
(push) (assert (= pa 4)) (assert (> a 0)) (assert (not (good pa pb (- used a) retired))) (check-sat) (pop)
(push) (assert local) (assert (= op 3)) (assert (= target 0)) (assert (distinct pb 4)) (assert (> b 0)) (assert (not (good na nb (- nu b) nr))) (check-sat) (pop)
