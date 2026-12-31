; MODEL_ONLY: finite receipt allocator with terminal exhaustion, no wrap.
; IDs 1..M-1 are issuable; M is the exhausted sentinel. One serialized
; lifecycle, no reset/reuse, no machine-width implementation refinement.
(set-logic QF_LIA)
(declare-const M Int)
(declare-const n Int)
(declare-const issued Int)
(declare-const old Int)
(declare-const request Bool)
(define-fun inv ((x Int)) Bool (and (<= 2 M) (<= 1 x) (<= x M)))
(define-fun admit () Bool (and request (< n M)))
(define-fun nn () Int (+ n (ite admit 1 0)))
(define-fun result () Int (ite admit n 0))
(assert (inv n))
; Eight safety obligations.
(push) (assert (not (inv 1))) (check-sat) (pop)
(push) (assert (not (inv nn))) (check-sat) (pop)
(push) (assert (and admit (or (<= result 0) (>= result M)))) (check-sat) (pop)
(push) (assert (and admit (<= 1 old) (< old n) (= old result))) (check-sat) (pop)
(push) (assert (and (= n M) (or admit (distinct nn n) (distinct result 0)))) (check-sat) (pop)
(push) (assert (and (not request) (or (distinct nn n) (distinct result 0)))) (check-sat) (pop)
(push) (assert (< nn n)) (check-sat) (pop)
(push) (assert (and admit (distinct (- M nn) (- (- M n) 1)))) (check-sat) (pop)
; Four SAT controls: last legal allocation, denial at exhaustion,
; first allocation, counterexample to wrapping to 1 after exhaustion.
(push) (assert (and (= n (- M 1)) request admit (= nn M))) (check-sat) (pop)
(push) (assert (and (= n M) request (not admit))) (check-sat) (pop)
(push) (assert (and (= n 1) request (= result 1))) (check-sat) (pop)
(push) (assert (and (= n M) (= old 1) (< old n) (= issued old))) (check-sat) (pop)
