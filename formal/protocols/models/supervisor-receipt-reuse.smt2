; MODEL_ONLY: two receipt slots, reusable generations, bounded unsigned epoch.
; Physical child settlement and exact parent authentication are trusted inputs.
; No scheduler, actual object identity, weak-memory or reclamation proof.
(set-logic QF_LIA)
(declare-const cap Int)
(declare-const maxgen Int)
(declare-const p Int)
(declare-const q Int)
(declare-const g Int)
(declare-const h Int)
(declare-const target Int)
(declare-const op Int)
(declare-const receipt Int)
(declare-const parent_exact Bool)
(declare-const child_settled Bool)
(declare-const closing Bool)
; phase 0 free, 1 reserved, 2 ready; op 0 reserve, 1 publish, 2 redeem.
(define-fun count ((a Int) (b Int)) Int (+ (ite (= a 0) 0 1) (ite (= b 0) 0 1)))
(define-fun good ((a Int) (b Int) (x Int) (y Int)) Bool
 (and (<= 0 a 2) (<= 0 b 2) (<= 0 x maxgen) (<= 0 y maxgen)
      (=> (> a 0) (> x 0)) (=> (> b 0) (> y 0)) (<= (count a b) cap)))
(define-fun phase () Int (ite (= target 0) p q))
(define-fun gen () Int (ite (= target 0) g h))
(define-fun enabled () Bool
 (and (or (= target 0) (= target 1)) parent_exact
      (or (and (= op 0) (not closing) (= phase 0) (< (count p q) cap) (< gen maxgen))
          (and (= op 1) (= phase 1) (= receipt gen) child_settled)
          (and (= op 2) (= phase 2) (= receipt gen)))))
(define-fun nextphase () Int (ite (= op 0) 1 (ite (= op 1) 2 0)))
(define-fun np () Int (ite (and enabled (= target 0)) nextphase p))
(define-fun nq () Int (ite (and enabled (= target 1)) nextphase q))
(define-fun ng () Int (+ g (ite (and enabled (= target 0) (= op 0)) 1 0)))
(define-fun nh () Int (+ h (ite (and enabled (= target 1) (= op 0)) 1 0)))
(define-fun retire () Bool (and closing (= (count np nq) 0)))
(assert (<= 1 cap 2)) (assert (>= maxgen 1))
(assert (good p q g h))
; Induction, capacity, exact count, denied-state stability, peer isolation.
(push) (assert (not (good 0 0 0 0))) (check-sat) (pop)
(push) (assert (not (good np nq ng nh))) (check-sat) (pop)
(push) (assert enabled) (assert (distinct (- (count np nq) (count p q)) (ite (= op 0) 1 (ite (= op 2) (- 1) 0)))) (check-sat) (pop)
(push) (assert (not enabled)) (assert (or (distinct np p) (distinct nq q) (distinct ng g) (distinct nh h))) (check-sat) (pop)
(push) (assert enabled) (assert (or (and (= target 0) (or (distinct nq q) (distinct nh h))) (and (= target 1) (or (distinct np p) (distinct ng g))))) (check-sat) (pop)
; Old generation or foreign parent cannot publish or redeem; no early ready.
(push) (assert (or (= op 1) (= op 2))) (assert (or (not parent_exact) (distinct receipt gen))) (assert enabled) (check-sat) (pop)
(push) (assert (= op 1)) (assert (not child_settled)) (assert enabled) (check-sat) (pop)
; Reuse strictly increments, exhaustion fails closed, retirement excludes peer debt.
(push) (assert enabled) (assert (= op 0)) (assert (<= (ite (= target 0) ng nh) gen)) (check-sat) (pop)
(push) (assert (= op 0)) (assert (= gen maxgen)) (assert enabled) (check-sat) (pop)
(push) (assert retire) (assert (or (> np 0) (> nq 0))) (check-sat) (pop)
; Feasibility: reserve after previous redemption; both slots live; redeem in close.
(push) (assert enabled) (assert (= op 0)) (assert (> gen 0)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 0)) (assert (= (count np nq) 2)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert closing) (assert (= (count np nq) 1)) (check-sat) (pop)
; Defective guards: stale receipt, premature publication, over-capacity reserve,
; generation wrap, and retiring after only one child redeems.
(push) (assert (= op 2)) (assert (= phase 2)) (assert parent_exact) (assert (< receipt gen)) (assert (not enabled)) (check-sat) (pop)
(push) (assert (= op 1)) (assert (= phase 1)) (assert (= receipt gen)) (assert parent_exact) (assert (not child_settled)) (assert (not enabled)) (check-sat) (pop)
(push) (assert (= target 0)) (assert (= p 0)) (assert (= q 1)) (assert (= cap 1)) (assert (not (good 1 q (+ g 1) h))) (check-sat) (pop)
(push) (assert (= gen maxgen)) (assert (not (good 1 0 0 h))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert closing) (assert (= (count np nq) 1)) (assert (not retire)) (check-sat) (pop)
