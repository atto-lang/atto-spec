; Deliberately overlapping split: expected sat.
(set-logic QF_LIA)
(declare-const x Int)
(assert (and (<= 0 x) (< x 5) (<= 4 x) (< x 8)))
(check-sat)
