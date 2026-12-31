; Proposed unsigned 64-bit queue lease transition reference, not guest code.
(set-logic QF_BV)
(define-sort U () (_ BitVec 64))
(define-fun zero () U #x0000000000000000)
(define-fun one () U #x0000000000000001)
(define-fun max () U #xffffffffffffffff)
(declare-const e U) ; current epoch
(declare-const d U) ; exclusive deadline
(declare-const w U) ; monotonic accepted clock watermark
(declare-const s Bool) ; terminal settled flag
(declare-const n U) ; input clock
(declare-const ttl U)
(declare-const t U) ; supplied epoch
(declare-const p U) ; absolute renewal deadline
(declare-const op (_ BitVec 2)) ; 0 claim, 1 complete, 2 renew, 3 unknown
(define-fun inv () Bool (and (=> (= e zero) (and (= d zero) (not s))) (=> s (distinct e zero))))
(define-fun common () Bool (and (not s) (bvuge n w)))
(define-fun claim () Bool (and common (bvuge n d) (distinct ttl zero) (distinct e max) (bvule ttl (bvsub max n))))
(define-fun complete () Bool (and common (distinct t zero) (= t e) (bvult n d)))
(define-fun renew () Bool (and complete (bvugt p d)))
(define-fun ac () Bool (and (= op #b00) claim))
(define-fun af () Bool (and (= op #b01) complete))
(define-fun ar () Bool (and (= op #b10) renew))
(define-fun accept () Bool (or ac af ar))
(define-fun e2 () U (ite ac (bvadd e one) e))
(define-fun d2 () U (ite ac (bvadd n ttl) (ite ar p d)))
(define-fun w2 () U (ite accept n w))
(define-fun s2 () Bool (or s af))
(define-fun inv2 () Bool (and (=> (= e2 zero) (and (= d2 zero) (not s2))) (=> s2 (distinct e2 zero))))
(assert inv)
; 12 counterexamples: expected UNSAT
(push)(assert (not inv2))(check-sat)(pop)
(push)(assert (and (not accept) (or (distinct e e2) (distinct d d2) (distinct w w2) (distinct s s2))))(check-sat)(pop)
(push)(assert (bvult w2 w))(check-sat)(pop)
(push)(assert (and ac (or (bvule e2 e) (bvule d2 n))))(check-sat)(pop)
(push)(assert (and (= e max) ac))(check-sat)(pop)
(push)(assert (and ac (bvult n d)))(check-sat)(pop)
(push)(assert (and af (or (bvuge n d) (distinct t e) (= t zero))))(check-sat)(pop)
(push)(assert (and ar (or (bvule d2 d) (distinct e2 e) s2)))(check-sat)(pop)
(push)(assert (and s (or accept (not s2))))(check-sat)(pop)
(push)(assert (and claim complete))(check-sat)(pop)
(push)(assert (and ac (= e2 t) (bvule t e)))(check-sat)(pop)
(push)(assert (and (= op #b11) accept))(check-sat)(pop)
; SAT controls: each operation reachable, plus concrete unsafe guard omissions.
(push)(assert ac)(check-sat)(pop)
(push)(assert af)(check-sat)(pop)
(push)(assert ar)(check-sat)(pop)
(push)(assert (and common (bvuge n d) (distinct ttl zero) (distinct e max) (bvugt ttl (bvsub max n)) (bvule (bvadd n ttl) n)))(check-sat)(pop)
(push)(assert (and common (bvuge n d) (distinct ttl zero) (= e max) (bvule ttl (bvsub max n)) (= (bvadd e one) zero)))(check-sat)(pop)
(push)(assert (and common (distinct t zero) (= t e) (= n d)))(check-sat)(pop)
(push)(assert (and common (distinct t zero) (distinct t e) (bvult n d)))(check-sat)(pop)
(push)(assert (and complete (= p d)))(check-sat)(pop)
(push)(assert (and (not s) (bvult n w) (bvuge n d) (distinct ttl zero) (distinct e max) (bvule ttl (bvsub max n))))(check-sat)(pop)
