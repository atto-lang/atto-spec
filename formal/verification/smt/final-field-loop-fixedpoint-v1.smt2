; MODEL_ONLY: one final field, one loop header, two concrete states.
; The backedge relation summarizes successful paths; faults must be checked separately.
(set-logic QF_UF)
(declare-const entry-u Bool)
(declare-const entry-i Bool)
(declare-const uu Bool)
(declare-const ui Bool)
(declare-const iu Bool)
(declare-const ii Bool)
(define-fun step-u ((u Bool) (i Bool)) Bool (or (and u uu) (and i iu)))
(define-fun step-i ((u Bool) (i Bool)) Bool (or (and u ui) (and i ii)))
(define-fun hu () Bool (or entry-u (step-u entry-u entry-i)))
(define-fun hi () Bool (or entry-i (step-i entry-u entry-i)))
(define-fun read-ok () Bool (and hi (not hu)))
(define-fun init-ok () Bool (and hu (not hi)))
; Base: entry states are included.
(push) (assert (or (and entry-u (not hu)) (and entry-i (not hi)))) (check-sat) (pop)
; Closure: every successful backedge from the header is included.
(push) (assert (or (and (step-u hu hi) (not hu)) (and (step-i hu hi) (not hi)))) (check-sat) (pop)
; Leastness: any inductive superset of entry includes this solution.
(declare-const su Bool)
(declare-const si Bool)
(push)
(assert (and (=> entry-u su) (=> entry-i si) (=> (step-u su si) su) (=> (step-i su si) si)))
(assert (or (and hu (not su)) (and hi (not si))))
(check-sat)
(pop)
; Safety at a reachable header, including repeated iterations.
(push) (assert (and read-ok hu)) (check-sat) (pop)
(push) (assert (and init-ok hi)) (check-sat) (pop)
; Unreachable header cannot authorize either operation.
(push) (assert (and (not entry-u) (not entry-i) (or read-ok init-ok))) (check-sat) (pop)
; Defect: entry-only analysis allows repeated final initialization after a successful backedge.
(push) (assert (and entry-u (not entry-i) ui hi)) (check-sat) (pop)
; Defect: dropping entry in favor of the backedge permits a premature read on iteration zero.
(push) (assert (and entry-u (not entry-i) ui (not uu) (step-i entry-u entry-i) (not (step-u entry-u entry-i)))) (check-sat) (pop)
; Defect: union of possible states is insufficient to prove an unconditional read.
(push) (assert (and hu hi)) (check-sat) (pop)
; Controls: no backedge, initialized-only loop, unreachable loop, and mixed loop.
(push) (assert (and entry-u (not entry-i) (not uu) (not ui) init-ok)) (check-sat) (pop)
(push) (assert (and entry-i (not entry-u) ii (not iu) read-ok)) (check-sat) (pop)
(push) (assert (and (not entry-u) (not entry-i) (not hu) (not hi))) (check-sat) (pop)
(push) (assert (and entry-u (not entry-i) ui hu hi (not read-ok) (not init-ok))) (check-sat) (pop)
