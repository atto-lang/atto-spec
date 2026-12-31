; Abstract atomic prepare admission for one owned protocol slot.
; Common positive signed-64 counter profile, not Java/C++ refinement.
(set-logic QF_LIA)
(declare-const limit Int)
(declare-const ordinal Int)
(declare-const owned Bool)
(declare-const valid_request Bool)
(declare-const terminal Bool)
(define-fun valid () Bool
  (and (<= 1 limit) (<= limit 9223372036854775807)
       (<= 0 ordinal) (<= ordinal limit)
       (=> terminal (not valid_request))))
; 0 denied, 1 retired, 2 pending. Only a legal request consumes authority.
(define-fun outcome () Int
  (ite (and owned valid_request) (ite (= ordinal limit) 1 2) 0))
(define-fun next_ordinal () Int (ite (= outcome 2) (+ ordinal 1) ordinal))
(define-fun next_owned () Bool (and owned (= outcome 0)))
(define-fun pending () Bool (= outcome 2))
(assert valid)
; Counter bounds and exact increment on success.
(push) (assert (or (< next_ordinal 0) (> next_ordinal limit))) (check-sat) (pop)
(push) (assert pending) (assert (not (= next_ordinal (+ ordinal 1)))) (check-sat) (pop)
; Invalid/stale requests must not change authority or counter.
(push) (assert (or (not owned) (not valid_request)))
(assert (or (not (= outcome 0)) (not (= next_owned owned)) (not (= next_ordinal ordinal)))) (check-sat) (pop)
; Exhausted legal requests retire, without increment or a pending ticket.
(push) (assert (and owned valid_request (= ordinal limit)))
(assert (or (not (= outcome 1)) next_owned pending (not (= next_ordinal ordinal)))) (check-sat) (pop)
; No simultaneous owned and pending authority; retirement needs a legal request.
(push) (assert (and next_owned pending)) (check-sat) (pop)
(push) (assert (= outcome 1)) (assert (not (and owned valid_request (= ordinal limit)))) (check-sat) (pop)
; Terminal completion remains independent of ordinal exhaustion.
(define-fun complete () Bool (and owned terminal))
(push) (assert (and owned terminal (= ordinal limit))) (assert (not (and complete next_owned))) (check-sat) (pop)
; Nonvacuity for success, retirement, invalid at limit, terminal at limit.
(push) (assert pending) (check-sat) (pop)
(push) (assert (= outcome 1)) (check-sat) (pop)
(push) (assert (and owned (not valid_request) (= ordinal limit) next_owned)) (check-sat) (pop)
(push) (assert (and complete (= ordinal limit))) (check-sat) (pop)
; Defective rule witnesses: unchecked increment, early retirement,
; retained authority after exhaustion, duplicated authority on success.
(push) (assert (and owned valid_request (= ordinal limit))) (assert (> (+ ordinal 1) limit)) (check-sat) (pop)
(push) (assert (and owned (not valid_request) (= ordinal limit) next_owned)) (check-sat) (pop)
(push) (assert (and (= outcome 1) owned (not next_owned))) (check-sat) (pop)
(push) (assert (and pending owned (not next_owned))) (check-sat) (pop)
