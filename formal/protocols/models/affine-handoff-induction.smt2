(set-logic QF_LIA)
; Pointwise ownership abstraction for arbitrary positive queue capacity.
; Each payload has four mutually exclusive ownership locations.
(declare-const s Int)
(declare-const q Int)
(declare-const r Int)
(declare-const d Int)
(declare-const c Bool)
(declare-const len Int)
(declare-const cap Int)
(declare-const head Bool)
(define-fun inv ((a Int)(b Int)(e Int)(f Int)(n Int)) Bool
 (and (>= a 0) (>= b 0) (>= e 0) (>= f 0) (= (+ a b e f) 1)
      (>= cap 1) (>= n b) (<= n cap)))
(assert (inv s q r d len))
(assert (=> head (= q 1)))
(define-fun send () Int (ite (and (= s 1) (not c) (< len cap)) 1 0))
(define-fun recv () Int (ite head 1 0))
(define-fun drop () Int r)
(define-fun abandon () Int (ite c s 0))
; Initial state (selected payload is sender-owned, empty mailbox).
(push) (assert (not (inv 1 0 0 0 0))) (check-sat) (pop)
; Each event preserves conservation and capacity, and changes queue length exactly.
(push) (assert (not (and (inv (- s send) (+ q send) r d (+ len send)) (= (- (+ len send) (+ q send)) (- len q))))) (check-sat) (pop)
(push) (assert (not (and (inv s (- q recv) (+ r recv) d (- len recv)) (= (- (- len recv) (- q recv)) (- len q))))) (check-sat) (pop)
(push) (assert (not (inv s q r d len))) (check-sat) (pop)
(push) (assert (not (and (inv s q (- r drop) (+ d drop) len) (>= (+ d drop) d)))) (check-sat) (pop)
(push) (assert (not (and (inv (- s abandon) q r (+ d abandon) len) (>= (+ d abandon) d)))) (check-sat) (pop)
; Full mailbox cannot consume a sender-owned payload.
(push) (assert (= len cap)) (assert (not (= send 0))) (check-sat) (pop)
; Nonselected payload: a successful send/receive changes length only. Receive requires another queued payload.
(push) (assert (< len cap)) (assert (not (inv s q r d (+ len 1)))) (check-sat) (pop)
(push) (assert (> len q)) (assert (not (inv s q r d (- len 1)))) (check-sat) (pop)
; Mutants: lose on full, duplicate on send, reclaim after commit, resurrect after drop.
(push) (assert (= s 1)) (assert (= len cap)) (assert (not (inv 0 q r d len))) (check-sat) (pop)
(push) (assert (= send 1)) (assert (not (inv s (+ q send) r d (+ len send)))) (check-sat) (pop)
(push) (assert (= q 1)) (assert (not (inv 1 q r d len))) (check-sat) (pop)
(push) (assert (= r 1)) (assert (not (inv 1 q 0 (+ d 1) len))) (check-sat) (pop)
