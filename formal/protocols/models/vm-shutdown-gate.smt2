; MODEL_ONLY: exact Boolean shape of OresVmHost shutdown gate.
; No authority is derived from an earlier diagnostic snapshot.
(set-logic QF_LIA)
(declare-const phase Int)
(declare-const actors Int)
(declare-const pins Int)
(declare-const calls Int)
(declare-const records Int)
(declare-const bytes Int)
(declare-const durable Bool)
(define-fun gate ((ph Int) (a Int) (p Int) (g Int) (r Int) (b Int) (d Bool)) Bool
  (and (= ph 1) (= a 0) (= p 0) (= g 0) (= r 0) (= b 0) d))
(define-fun denied () Bool (or (distinct phase 1) (distinct actors 0) (distinct pins 0)
  (distinct calls 0) (distinct records 0) (distinct bytes 0) (not durable)))
(define-fun ready () Bool (gate phase actors pins calls records bytes durable))
(assert (and (<= 0 phase) (<= phase 2) (>= actors 0) (>= pins 0) (>= calls 0) (>= records 0) (>= bytes 0)))
; Equivalence of previous disjunctive guard and shared positive predicate.
(push) (assert (distinct ready (not denied))) (check-sat) (pop)
; No outstanding component may pass the gate.
(push) (assert ready) (assert (> (+ actors pins calls records bytes) 0)) (check-sat) (pop)
(push) (assert ready) (assert (not durable)) (check-sat) (pop)
; Running and stopped are not quiescing.
(push) (assert ready) (assert (distinct phase 1)) (check-sat) (pop)
; Nonnegative debts cannot cancel each other in the zero test.
(push) (assert (distinct (= (+ actors pins calls records bytes) 0) (and (= actors 0) (= pins 0) (= calls 0) (= records 0) (= bytes 0)))) (check-sat) (pop)
; Denial never changes phase; success moves to stopped, never running.
(define-fun nextphase () Int (ite ready 2 phase))
(push) (assert denied) (assert (distinct nextphase phase)) (check-sat) (pop)
(push) (assert ready) (assert (distinct nextphase 2)) (check-sat) (pop)
; Stopped cannot authorize a second completion.
(push) (assert (= phase 2)) (assert ready) (check-sat) (pop)
; Nonvacuity and independent omitted-component counterexamples.
(push) (assert ready) (check-sat) (pop)
(push) (assert (gate phase 0 pins calls records bytes durable)) (assert (> actors 0)) (check-sat) (pop)
(push) (assert (gate phase actors 0 calls records bytes durable)) (assert (> pins 0)) (check-sat) (pop)
(push) (assert (gate phase actors pins 0 records bytes durable)) (assert (> calls 0)) (check-sat) (pop)
(push) (assert (gate phase actors pins calls 0 bytes durable)) (assert (> records 0)) (check-sat) (pop)
(push) (assert (gate phase actors pins calls records 0 durable)) (assert (> bytes 0)) (check-sat) (pop)
(push) (assert (gate phase actors pins calls records bytes true)) (assert (not durable)) (check-sat) (pop)
(push) (assert (gate 1 actors pins calls records bytes durable)) (assert (= phase 0)) (check-sat) (pop)
