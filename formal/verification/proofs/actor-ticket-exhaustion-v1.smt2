; Per-gate checked issuance, matching the host admission ledger in
; atto-source.rs #2332 and atto-source.cranelift #1155.
; One serialized issuer. Its high-water mark covers every issued invocation,
; turn and wait sequence. Already-issued values never change. Across a new
; process, the external authority must supply a distinct incarnation.
; Abstract arithmetic model only. Assumes authentic tickets and callbacks.
; Expected: six unsat, four sat.
(set-logic QF_LIA)
(define-fun maximum () Int 18446744073709551615)
(declare-const high Int)
(declare-const previous Int)
(declare-const epoch Int)
(declare-const oldEpoch Int)
(declare-const ticket Int)
(declare-const oldTicket Int)
(assert (and (<= 0 high) (<= high maximum)))
(define-fun issue () Bool (< high maximum))
(define-fun next () Int (ite issue (+ high 1) high))
(define-fun historic () Bool (and (<= 1 previous) (<= previous high)))
(define-fun matches () Bool
 (and (= oldEpoch epoch) (= oldTicket ticket) (= previous next)))
; Basis: zero high-water mark admits no historic ticket.
(push)
(assert (and (= high 0) historic))
(check-sat)
(pop)
; Induction: issuance preserves the bound and every prior upper bound.
(push)
(assert (or (< next high) (> next maximum) (and historic (> previous next))))
(check-sat)
(pop)
; A successful issue cannot alias any older wait of the same invocation.
(push)
(assert (and issue historic matches))
(check-sat)
(pop)
; No issuance and no counter mutation at the terminal value.
(push)
(assert (and (= high maximum) (or issue (distinct next high))))
(check-sat)
(pop)
; Even if sequence numbers repeat after restart, incarnation must agree.
(push)
(assert (and issue (distinct oldEpoch epoch) (= previous next) matches))
(check-sat)
(pop)
; Same slot and epoch, different invocation.
(push)
(assert (and issue (distinct oldTicket ticket) (= previous next) matches))
(check-sat)
(pop)
; Positive boundary witness: last valid number may be issued.
(push)
(assert (and issue (= next maximum) matches))
(check-sat)
(pop)
; Mutant: compare invocation and epoch alone on a repeated wait.
(push)
(assert (and issue historic (= epoch oldEpoch) (= ticket oldTicket) (not matches)))
(check-sat)
(pop)
; Mutant: wrap the counter and issue 1 again.
(push)
(assert (and (= high maximum) historic (= previous 1) (= previous (+ 1 (mod (+ high 1) 18446744073709551616)))))
(check-sat)
(pop)
; Mutant: reset local IDs and omit the incarnation comparison.
(push)
(assert (and issue (= high 0) (= previous next) (= ticket oldTicket) (distinct epoch oldEpoch)))
(check-sat)
(pop)
