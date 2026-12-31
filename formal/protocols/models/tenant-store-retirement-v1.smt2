; MODEL_ONLY: sealed Store retirement and fail-stop Drop decision.
; Four independent debt domains: durable queue, completion, pool, physical.
; Serialized ownership; exact return and snapshot accuracy are assumptions.
; No proof of Wasmtime, thread join, allocator or machine memory ordering.
(set-logic QF_LIA)
(declare-const q Int)
(declare-const c Int)
(declare-const p Int)
(declare-const live Int)
(declare-const cancelled Int)
(declare-const quarantine Int)
(declare-const closed Bool)
(declare-const unknown Bool)
(declare-const op Int) ; close=0, admit=1, return=2, cancel=3, quarantine=4, poison=5
(declare-const domain Int) ; queue=0, completion=1, pool=2, physical=3
(define-fun physical () Int (+ live cancelled quarantine))
(define-fun total () Int (+ q c p physical))
(define-fun inv () Bool (and (>= q 0) (>= c 0) (>= p 0) (>= live 0) (>= cancelled 0) (>= quarantine 0)))
(define-fun can-return () Bool (or (and (= domain 0) (> q 0)) (and (= domain 1) (> c 0)) (and (= domain 2) (> p 0)) (and (= domain 3) (> (+ live cancelled) 0) (= quarantine 0))))
(define-fun enabled () Bool (or (= op 0) (= op 5)
  (and (not unknown) (= op 1) (not closed) (<= 0 domain) (<= domain 3) (or (not (= domain 3)) (= quarantine 0)))
  (and (not unknown) (= op 2) can-return)
  (and (not unknown) (or (= op 3) (= op 4)) (> live 0))))
(define-fun delta ((d Int)) Int (ite (= domain d) (ite (= op 1) 1 (ite (= op 2) (- 1) 0)) 0))
(define-fun qn () Int (+ q (delta 0)))
(define-fun cn () Int (+ c (delta 1)))
(define-fun pn () Int (+ p (delta 2)))
(define-fun ln () Int (+ live (ite (and (= op 1) (= domain 3)) 1 (ite (or (= op 3) (= op 4) (and (= op 2) (= domain 3) (> live 0))) (- 1) 0))))
(define-fun xn () Int (+ cancelled (ite (= op 3) 1 (ite (and (= op 2) (= domain 3) (= live 0)) (- 1) 0))))
(define-fun kn () Int (+ quarantine (ite (= op 4) 1 0)))
(define-fun closedn () Bool (or closed (= op 0)))
(define-fun unknownn () Bool (or unknown (= op 5)))
(define-fun invn () Bool (and (>= qn 0) (>= cn 0) (>= pn 0) (>= ln 0) (>= xn 0) (>= kn 0)))
(define-fun totaln () Int (+ qn cn pn ln xn kn))
; Explicit destroy requires closure plus no debt and available observation.
(define-fun destroy () Bool (and closed (not unknown) (= total 0)))
; Drop begins shutdown first; an idle open tenant may be dropped only after closure.
(define-fun abort-drop () Bool (or unknown (> q 0) (> c 0) (> p 0) (> physical 0)))
; Induction and closure/no premature refund.
(push) (assert inv) (assert enabled) (assert (not invn)) (check-sat) (pop)
(push) (assert inv) (assert enabled) (assert closed) (assert (or (not closedn) (> totaln total))) (check-sat) (pop)
(push) (assert inv) (assert enabled) (assert (or (= op 0) (= op 3) (= op 4) (= op 5))) (assert (not (= totaln total))) (check-sat) (pop)
(push) (assert inv) (assert enabled) (assert (> quarantine 0)) (assert (= kn 0)) (check-sat) (pop)
(push) (assert inv) (assert enabled) (assert unknown) (assert (not unknownn)) (check-sat) (pop)
; Decision correctness under the abstract trusted observation.
(push) (assert inv) (assert destroy) (assert (or abort-drop (> physical 0))) (check-sat) (pop)
(push) (assert inv) (assert closed) (assert (distinct destroy (not abort-drop))) (check-sat) (pop)
(push) (assert inv) (assert (not abort-drop)) (assert (or unknown (> total 0))) (check-sat) (pop)
; Feasible: idle open Drop can first seal; physical-only debt blocks both gates.
(push) (assert inv) (assert (not closed)) (assert (not abort-drop)) (assert (not destroy)) (check-sat) (pop)
(push) (assert inv) (assert closed) (assert (= (+ q c p) 0)) (assert (> cancelled 0)) (assert abort-drop) (assert (not destroy)) (check-sat) (pop)
; Weakened guard witnesses: omit physical debt, omit uncertainty, ignore closure,
; or refund cancellation instead of retaining the independent physical count.
(push) (assert inv) (assert closed) (assert (not unknown)) (assert (= (+ q c p) 0)) (assert (> physical 0)) (assert abort-drop) (check-sat) (pop)
(push) (assert inv) (assert closed) (assert unknown) (assert (= total 0)) (assert abort-drop) (check-sat) (pop)
(push) (assert inv) (assert (not closed)) (assert (not unknown)) (assert (= total 0)) (assert (not destroy)) (check-sat) (pop)
(push) (assert inv) (assert enabled) (assert (= op 3)) (assert (= total 1)) (assert (= (- totaln 1) 0)) (assert (> totaln 0)) (check-sat) (pop)
