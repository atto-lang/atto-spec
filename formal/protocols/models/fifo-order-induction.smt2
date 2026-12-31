(set-logic ALL)
(set-option :timeout 5000)
; Atomic queue abstraction, arbitrary finite histories and positive capacity.
; S = successful send history, R = successful receive history, Q = pending FIFO.
(declare-const S (Seq Int))
(declare-const R (Seq Int))
(declare-const Q (Seq Int))
(declare-const T (Seq Int))
(declare-const x Int)
(declare-const y Int)
(declare-const cap Int)
(define-fun unit ((v Int)) (Seq Int) (seq.unit v))
(define-fun empty () (Seq Int) (as seq.empty (Seq Int)))
(define-fun inv ((s (Seq Int)) (r (Seq Int)) (q (Seq Int))) Bool
 (and (= s (seq.++ r q)) (>= cap 1) (<= (seq.len q) cap)))
(assert (inv S R Q))
; Base, and successful send/receive induction. The receive guard is head decomposition.
(push) (assert (not (inv empty empty empty))) (check-sat) (pop)
(push) (assert (< (seq.len Q) cap)) (assert (not (inv (seq.++ S (unit x)) R (seq.++ Q (unit x))))) (check-sat) (pop)
(push) (assert (= Q (seq.++ (unit x) T))) (assert (not (inv S (seq.++ R (unit x)) T))) (check-sat) (pop)
; Non-vacuity of each successful guard and of full/empty rejection guards.
(push) (assert (< (seq.len Q) cap)) (check-sat) (pop)
(push) (assert (= Q (seq.++ (unit x) T))) (check-sat) (pop)
(push) (assert (= (seq.len Q) cap)) (check-sat) (pop)
(push) (assert (= Q empty)) (check-sat) (pop)
; Defective operations, require a real counterexample to history decomposition.
; prepend instead of append; receive a tail element; erase queue on cancel;
; record receive without dequeue; append on full.
(push) (assert (< (seq.len Q) cap)) (assert (not (inv (seq.++ S (unit x)) R (seq.++ (unit x) Q)))) (check-sat) (pop)
(push) (assert (= Q (seq.++ T (unit x)))) (assert (not (inv S (seq.++ R (unit x)) T))) (check-sat) (pop)
(push) (assert (not (inv S R empty))) (check-sat) (pop)
(push) (assert (= Q (seq.++ (unit x) T))) (assert (not (inv S (seq.++ R (unit x)) Q))) (check-sat) (pop)
(push) (assert (= (seq.len Q) cap)) (assert (not (inv (seq.++ S (unit x)) R (seq.++ Q (unit x))))) (check-sat) (pop)
