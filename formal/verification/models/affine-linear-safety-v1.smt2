; Abstract single-obligation safety constraints, not a compiler refinement theorem.
; Each pair checks a safety violation under its guard (UNSAT), then a weakened
; control (SAT). Transfer, cleanup and joins are atomic symbolic relations.
(set-logic QF_LIA)
(declare-const a Bool)
(declare-const b Bool)
(declare-const settled Int)
(declare-const a2 Bool)
(declare-const b2 Bool)
(declare-const settled2 Int)
(define-fun count ((x Bool) (y Bool) (s Int)) Int
  (+ (ite x 1 0) (ite y 1 0) s))
(define-fun inv ((x Bool) (y Bool) (s Int)) Bool
  (and (<= 0 s) (<= s 1) (= (count x y s) 1)))
(declare-const linear Bool)
(declare-const pending Bool)
(declare-const pending2 Bool)
(declare-const loan Bool)
(declare-const consume Bool)
(declare-const ra Bool)
(declare-const rb Bool)
(declare-const livea Bool)
(declare-const liveb Bool)

; AL-S01: transfer current A owner to B, preserving conservation.
(push)
(assert (and (inv a b settled) a (not a2) b2 (= settled2 settled)))
(assert (not (inv a2 b2 settled2)))
(check-sat)
(pop)
(push)
(assert (and (inv a b settled) a a2 b2 (= settled2 settled)))
(assert (not (inv a2 b2 settled2)))
(check-sat)
(pop)

; AL-S02: an admitted ordinary drop cannot weaken linearity.
(push)
(assert linear)
(assert (not linear)) ; ordinary disposal admission
(check-sat)
(pop)
(push)
(assert linear) ; mutated admission lacks the affine guard
(check-sat)
(pop)

; AL-S03: rejection returns the original ownership and settlement state.
(push)
(assert (and (inv a b settled) a (= a2 a) (= b2 b) (= settled2 settled)))
(assert (or (distinct a a2) (distinct b b2) (distinct settled settled2)))
(check-sat)
(pop)
(push)
(assert (and (inv a b settled) a (not a2) (not b2) (= settled2 settled)))
(assert (or (distinct a a2) (distinct b b2) (distinct settled settled2)))
(check-sat)
(pop)

; AL-S04: only a live unresolved owner may settle once.
(push)
(assert (and (inv a b settled) (or a b) (= settled 0)
             (not a2) (not b2) (= settled2 (+ settled 1))))
(assert (not (inv a2 b2 settled2)))
(check-sat)
(pop)
(push)
(assert (and (inv a b settled) (= settled 1)
             (not a2) (not b2) (= settled2 (+ settled 1))))
(assert (not (inv a2 b2 settled2)))
(check-sat)
(pop)

; AL-S05: cancellation request preserves physical pending and unresolved state.
(push)
(assert (and pending (inv a b settled) a (= pending2 pending) (= settled2 settled)))
(assert (or (not pending2) (> settled2 settled)))
(check-sat)
(pop)
(push)
(assert (and pending (inv a b settled) a (not pending2) (= settled2 (+ settled 1))))
(assert (or (not pending2) (> settled2 settled)))
(check-sat)
(pop)

; AL-S06: consuming action cannot coexist with an active conflicting loan.
(push)
(assert (=> consume (not loan)))
(assert (and consume loan))
(check-sat)
(pop)
(push)
(assert (and consume loan))
(check-sat)
(pop)

; AL-S07: all reachable linear exit edges must discharge or delegate obligations.
; live means unresolved AND not transferred/delegated; false denotes no local debt.
(push)
(assert (and linear ra rb (=> ra (not livea)) (=> rb (not liveb))))
(assert (or (and ra livea) (and rb liveb)))
(check-sat)
(pop)
(push)
(assert (and linear ra rb (=> ra (not livea)))) ; mutant ignores right exit
(assert (or (and ra livea) (and rb liveb)))
(check-sat)
(pop)

; AL-S08: unconditional consume at a join requires a live resource on all reachable arms.
; A join with no predecessors must not authorize consumption.
(push)
(assert consume)
(assert (=> consume (and (or ra rb) (=> ra livea) (=> rb liveb))))
(assert (or (not (or ra rb)) (and ra (not livea)) (and rb (not liveb))))
(check-sat)
(pop)
(push)
(assert consume)
(assert (=> consume (or (and ra livea) (and rb liveb)))) ; mutant existential join
(assert (or (not (or ra rb)) (and ra (not livea)) (and rb (not liveb))))
(check-sat)
(pop)
