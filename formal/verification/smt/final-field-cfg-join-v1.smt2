; MODEL_ONLY: definite and possible initialization at a two-way CFG join.
; Both predecessors reachable; one final field; no exceptional cleanup model.
(set-logic QF_UF)
(declare-const left-init Bool)
(declare-const right-init Bool)
(declare-const choose-left Bool)
(define-fun actual () Bool (ite choose-left left-init right-init))
(define-fun definite () Bool (and left-init right-init))
(define-fun possible () Bool (or left-init right-init))
(define-fun read-ok () Bool definite)
(define-fun write-ok () Bool (not possible))
; A read admitted at the join is initialized along every incoming path.
(push)
(assert (and read-ok (not actual)))
(check-sat)
(pop)
; An initialization admitted at the join never repeats an assignment.
(push)
(assert (and write-ok actual))
(check-sat)
(pop)
; Abstract state cannot be definitely initialized but not possibly initialized.
(push)
(assert (and definite (not possible)))
(check-sat)
(pop)
; A mixed join permits neither an unconditional read nor a final assignment.
(push)
(assert (and (xor left-init right-init) (or read-ok write-ok)))
(check-sat)
(pop)
; Defect: use union for definite initialization.
(push)
(assert (and possible (not actual)))
(check-sat)
(pop)
; Defect: use intersection for possible initialization.
(push)
(assert (and (not definite) actual))
(check-sat)
(pop)
; Positive: both initialized permits read but not assignment.
(push)
(assert (and left-init right-init read-ok (not write-ok)))
(check-sat)
(pop)
; Positive: neither initialized permits assignment but not read.
(push)
(assert (and (not left-init) (not right-init) write-ok (not read-ok)))
(check-sat)
(pop)
; Positive: mixed predecessor states are reachable in this abstraction.
(push)
(assert (and left-init (not right-init) (not read-ok) (not write-ok)))
(check-sat)
(pop)
