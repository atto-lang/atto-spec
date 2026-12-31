; MODEL_ONLY: induction over any finite list of predecessor observations.
; State summarizes existence of reachable initialized/uninitialized paths.
; Reachability and initialization observations must be sound; no CFG solver proof.
(set-logic QF_LIA)
(declare-const yes Int)
(declare-const no Int)
(declare-const live Bool)
(declare-const initialized Bool)
(declare-const seen-yes Bool)
(declare-const seen-no Bool)
(define-fun inv ((y Int) (n Int) (sy Bool) (sn Bool)) Bool
  (and (>= y 0) (>= n 0) (= sy (> y 0)) (= sn (> n 0))))
(define-fun y2 () Int (+ yes (ite (and live initialized) 1 0)))
(define-fun n2 () Int (+ no (ite (and live (not initialized)) 1 0)))
(define-fun sy2 () Bool (or seen-yes (and live initialized)))
(define-fun sn2 () Bool (or seen-no (and live (not initialized))))
(define-fun read-ok () Bool (and sy2 (not sn2)))
(define-fun write-ok () Bool (and sn2 (not sy2)))
(assert (inv yes no seen-yes seen-no))
; Base case, then inductive preservation for arbitrary nonnegative counts.
(push) (assert (not (inv 0 0 false false))) (check-sat) (pop)
(push) (assert (not (inv y2 n2 sy2 sn2))) (check-sat) (pop)
; Soundness and precision relative to the observed list.
(push) (assert (distinct read-ok (and (> y2 0) (= n2 0)))) (check-sat) (pop)
(push) (assert (distinct write-ok (and (> n2 0) (= y2 0)))) (check-sat) (pop)
(push) (assert (and read-ok write-ok)) (check-sat) (pop)
(push) (assert (and (not live) (or (distinct sy2 seen-yes) (distinct sn2 seen-no)))) (check-sat) (pop)
; Defects: overwrite rather than accumulate; ignore unreachable filter;
; admit read on may-init; admit write on not-must without reachability.
(push) (assert (not (inv y2 n2 (and live initialized) sn2))) (check-sat) (pop)
(push) (assert (not (inv y2 n2 (or seen-yes initialized) sn2))) (check-sat) (pop)
(push) (assert (and sy2 (> n2 0))) (check-sat) (pop)
(push) (assert (and (not read-ok) (= y2 0) (= n2 0))) (check-sat) (pop)
; Nonvacuity: each meaningful state can arise after appending an observation.
(push) (assert (and (= yes 0) (= no 0) live initialized read-ok)) (check-sat) (pop)
(push) (assert (and (= yes 0) (= no 0) live (not initialized) write-ok)) (check-sat) (pop)
(push) (assert (and (> y2 0) (> n2 0) (not read-ok) (not write-ok))) (check-sat) (pop)
(push) (assert (and (= y2 0) (= n2 0) (not read-ok) (not write-ok))) (check-sat) (pop)
