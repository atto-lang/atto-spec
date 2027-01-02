; Two serializations of an atomic open and restart. Abstract stamps, not pointer identity.
(set-logic QF_LIA)
(declare-const limit Int)
(declare-const cap Int)
(declare-const g Int)
(declare-const issued Int)
(declare-const live Int)
(declare-const retired Bool)
(define-fun valid ((g Int) (i Int) (l Int) (r Bool)) Bool
  (and (<= 1 limit 9223372036854775807) (<= 1 cap 256)
       (<= 1 g limit) (<= 0 l cap) (<= l i limit)
       (=> r (and (= g limit) (= l 0)))))
(assert (valid g issued live retired))
(define-fun open-before () Bool (and (not retired) (< live cap) (< issued limit)))
(define-fun restart-ok () Bool (and (not retired) (< g limit)))
(define-fun rg () Int (ite restart-ok (+ g 1) g))
(define-fun rr () Bool (not restart-ok))
(define-fun ri ((i Int)) Int (ite restart-ok 0 i))
(define-fun open-after () Bool restart-ok)
(define-fun before-id () Int (+ issued 1))
(define-fun before-stamp-current () Bool (and open-before (not rr) (= g rg)))
(define-fun after-stamp-current () Bool (and open-after (not rr)))
; Open then restart: no surviving slots, no current returned authority.
(push) (assert (not (valid rg (ri (+ issued (ite open-before 1 0))) 0 rr))) (check-sat) (pop)
(push) (assert before-stamp-current) (check-sat) (pop)
; Restart then open: one current slot exactly when restart succeeds.
(push) (assert (not (valid rg (+ (ri issued) (ite open-after 1 0)) (ite open-after 1 0) rr))) (check-sat) (pop)
(push) (assert (distinct after-stamp-current restart-ok)) (check-sat) (pop)
; When both opens would be admitted in their respective serializations,
; their stamps cannot coincide even if the session number is reused.
(push) (assert open-before) (assert open-after) (assert (= g rg)) (assert (= before-id 1)) (check-sat) (pop)
; Exhausted generation: either order leaves retirement and zero live slots.
(push) (assert (= g limit)) (assert (or (not rr) open-after)) (check-sat) (pop)
; Guard nonvacuity: both opens possible, old open denied by full capacity,
; old open denied by issuance, and old open accepted before retirement.
(push) (assert open-before) (assert open-after) (check-sat) (pop)
(push) (assert (= live cap)) (assert open-after) (assert (not open-before)) (check-sat) (pop)
(push) (assert (= issued limit)) (assert open-after) (assert (not open-before)) (check-sat) (pop)
(push) (assert (= g limit)) (assert open-before) (check-sat) (pop)
; Defective rules: omit generation from comparison when ID is reused;
; fail to reset issuance on successful restart, falsely denying a fresh open.
(push) (assert open-before) (assert open-after) (assert (= before-id 1)) (check-sat) (pop)
(push) (assert restart-ok) (assert (= issued limit)) (assert (distinct open-after (and (not rr) (< issued limit)))) (check-sat) (pop)
