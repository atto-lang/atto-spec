; Abstract atomic version/identity fence, not production runtime proof.
(set-logic QF_BV)
(define-sort U () (_ BitVec 64))
(define-fun z () U #x0000000000000000)
(define-fun one () U #x0000000000000001)
(define-fun mx () U #xffffffffffffffff)
(declare-const g U) ; authenticated slot incarnation, nonzero
(declare-const v U) ; current mutation version
(declare-const data U) ; opaque logical state fingerprint/value
(declare-const sg U) ; snapshot incarnation
(declare-const sv U) ; snapshot version
(declare-const newdata U)
(declare-const eligible Bool) ; separately verified lease guard
(declare-const quiescent Bool) ; separately verified retirement predicate
(declare-const recycle Bool)
(define-fun publish () Bool (and (not recycle) (= sg g) (= sv v) eligible (distinct v mx)))
(define-fun replace () Bool (and recycle quiescent (distinct g mx)))
(define-fun g2 () U (ite replace (bvadd g one) g))
(define-fun v2 () U (ite replace z (ite publish (bvadd v one) v)))
(define-fun data2 () U (ite replace z (ite publish newdata data)))
(assert (distinct g z))
; 12 counterexample queries, expected UNSAT.
(push)(assert (= g2 z))(check-sat)(pop)
(push)(assert (and (not publish) (not replace) (or (distinct g2 g) (distinct v2 v) (distinct data2 data))))(check-sat)(pop)
(push)(assert (and publish (or (distinct g2 g) (bvule v2 v))))(check-sat)(pop)
(push)(assert (and publish (= v mx)))(check-sat)(pop)
(push)(assert (and publish (distinct sg g)))(check-sat)(pop)
(push)(assert (and publish (distinct sv v)))(check-sat)(pop)
(push)(assert (and publish (not eligible)))(check-sat)(pop)
(push)(assert (and replace (or (bvule g2 g) (distinct v2 z) (distinct data2 z))))(check-sat)(pop)
(push)(assert (and replace (not quiescent)))(check-sat)(pop)
(push)(assert (and replace (= g mx)))(check-sat)(pop)
(push)(assert (and publish (= sg g2) (= sv v2)))(check-sat)(pop)
(push)(assert (and replace (= sg g) (= sg g2)))(check-sat)(pop)
; 7 satisfiable controls: valid publish/recycle, stale snapshots, wrap hazards.
(push)(assert publish)(check-sat)(pop)
(push)(assert replace)(check-sat)(pop)
(push)(assert (and (not recycle) eligible (= sv v) (distinct sg g) (distinct v mx)))(check-sat)(pop)
(push)(assert (and (not recycle) eligible (= sg g) (distinct sv v) (distinct v mx)))(check-sat)(pop)
(push)(assert (and (not recycle) eligible (= sg g) (= sv v) (= v mx) (= (bvadd v one) z)))(check-sat)(pop)
(push)(assert (and recycle quiescent (= g mx) (= (bvadd g one) z)))(check-sat)(pop)
(push)(assert (and recycle (not quiescent) (distinct g mx)))(check-sat)(pop)
