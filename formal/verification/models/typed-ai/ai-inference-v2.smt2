(set-option :timeout 5000)
(declare-const complete Bool)
(declare-const typed Bool)
(declare-const unique Bool)
(declare-const predicate Bool)
(declare-const bound Bool)
(declare-const scoped Bool)
(declare-const live Bool)
(declare-const validated Bool)
(declare-const eof Bool)
(declare-const active Bool)
(declare-const current Bool)
(declare-const authorized Bool)
(declare-const committed Bool)
(declare-const owned Bool)
(declare-const transferable Bool)
(declare-const redacted Bool)
(declare-const static Bool)
(declare-const finite Bool)
(declare-const timeleft Bool)
(declare-const credit Bool)
(declare-const supported Bool)
(declare-const evidence Bool)
(declare-const trusted Bool)
(declare-const allocated Bool)
(declare-const released Bool)
(declare-const admit Bool)
(declare-const used Int)
(declare-const delta Int)
(declare-const cap Int)
(push)
; decode property
; EXPECT unsat
(assert (= admit (and complete typed unique)))
(assert admit)
(assert (not typed))
(check-sat)
(pop)
(push)
; decode mutant
; EXPECT sat
(assert (= admit (and complete unique)))
(assert admit)
(assert (not typed))
(check-sat)
(pop)
(push)
; assurance property
; EXPECT unsat
(assert (= admit (and typed predicate bound)))
(assert admit)
(assert (not bound))
(check-sat)
(pop)
(push)
; assurance mutant
; EXPECT sat
(assert (= admit (and typed predicate)))
(assert admit)
(assert (not bound))
(check-sat)
(pop)
(push)
; tool property
; EXPECT unsat
(assert (= admit (and scoped live validated)))
(assert admit)
(assert (not live))
(check-sat)
(pop)
(push)
; tool mutant
; EXPECT sat
(assert (= admit (and scoped validated)))
(assert admit)
(assert (not live))
(check-sat)
(pop)
(push)
; stream property
; EXPECT unsat
(assert (= admit (and complete eof typed)))
(assert admit)
(assert (not eof))
(check-sat)
(pop)
(push)
; stream mutant
; EXPECT sat
(assert (= admit (and complete typed)))
(assert admit)
(assert (not eof))
(check-sat)
(pop)
(push)
; cancel property
; EXPECT unsat
(assert (= admit (and active current complete)))
(assert admit)
(assert (not active))
(check-sat)
(pop)
(push)
; cancel mutant
; EXPECT sat
(assert (= admit (and current complete)))
(assert admit)
(assert (not active))
(check-sat)
(pop)
(push)
; epoch property
; EXPECT unsat
(assert (= admit (and active current complete)))
(assert admit)
(assert (not current))
(check-sat)
(pop)
(push)
; epoch mutant
; EXPECT sat
(assert (= admit (and active complete)))
(assert admit)
(assert (not current))
(check-sat)
(pop)
(push)
; replay property
; EXPECT unsat
(assert (= admit (and authorized (not committed))))
(assert admit)
(assert committed)
(check-sat)
(pop)
(push)
; replay mutant
; EXPECT sat
(assert (= admit (and authorized)))
(assert admit)
(assert committed)
(check-sat)
(pop)
(push)
; isolation property
; EXPECT unsat
(assert (= admit (and owned transferable)))
(assert admit)
(assert (not owned))
(check-sat)
(pop)
(push)
; isolation mutant
; EXPECT sat
(assert (= admit (and transferable)))
(assert admit)
(assert (not owned))
(check-sat)
(pop)
(push)
; secret property
; EXPECT unsat
(assert (= admit (and scoped redacted)))
(assert admit)
(assert (not redacted))
(check-sat)
(pop)
(push)
; secret mutant
; EXPECT sat
(assert (= admit (and scoped)))
(assert admit)
(assert (not redacted))
(check-sat)
(pop)
(push)
; aot property
; EXPECT unsat
(assert (= admit (and static finite)))
(assert admit)
(assert (not static))
(check-sat)
(pop)
(push)
; aot mutant
; EXPECT sat
(assert (= admit (and finite)))
(assert admit)
(assert (not static))
(check-sat)
(pop)
(push)
; fallback property
; EXPECT unsat
(assert (= admit (and active timeleft credit)))
(assert admit)
(assert (not credit))
(check-sat)
(pop)
(push)
; fallback mutant
; EXPECT sat
(assert (= admit (and active timeleft)))
(assert admit)
(assert (not credit))
(check-sat)
(pop)
(push)
; provider property
; EXPECT unsat
(assert (= admit (and supported scoped)))
(assert admit)
(assert (not supported))
(check-sat)
(pop)
(push)
; provider mutant
; EXPECT sat
(assert (= admit (and scoped)))
(assert admit)
(assert (not supported))
(check-sat)
(pop)
(push)
; verification property
; EXPECT unsat
(assert (= admit (and evidence trusted bound)))
(assert admit)
(assert (not trusted))
(check-sat)
(pop)
(push)
; verification mutant
; EXPECT sat
(assert (= admit (and evidence bound)))
(assert admit)
(assert (not trusted))
(check-sat)
(pop)
(push)
; cleanup property
; EXPECT unsat
(assert (= admit (and allocated (not released))))
(assert admit)
(assert released)
(check-sat)
(pop)
(push)
; cleanup mutant
; EXPECT sat
(assert (= admit (and allocated)))
(assert admit)
(assert released)
(check-sat)
(pop)
(push)
; retry-deadline property
; EXPECT unsat
(assert (= admit (and active timeleft credit)))
(assert admit)
(assert (not timeleft))
(check-sat)
(pop)
(push)
; retry-deadline mutant
; EXPECT sat
(assert (= admit (and active credit)))
(assert admit)
(assert (not timeleft))
(check-sat)
(pop)
(push)
; resource credit
; EXPECT unsat
(assert (and (>= used 0) (>= delta 0) (<= used cap)))
(assert (<= delta (- cap used)))
(assert (> (+ used delta) cap))
(check-sat)
(pop)
(push)
; resource credit
; EXPECT sat
(assert (and (>= used 0) (>= delta 0) (<= used cap)))
(assert (> (+ used delta) cap))
(check-sat)
(pop)
