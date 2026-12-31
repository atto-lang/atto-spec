import AttoActors.Machine
/-!
# Proof rules for actor invariants

`I s sent` relates an actor's committed state to the mail it has published.
`J f s staged sent` is what a running frame may assume.

`concurrent_rule` is for ordinary actors: after an `await`, a frame may assume
only `I`, because other receives may have run. `serial_rule` is for an actor
with one live receive, whose own facts survive the `await`.

Both still demand `I` at every `await`, not just at the end. An actor that fails
after an `await` restarts from the state committed there. `Examples.lean` shows
a serial actor that breaks without this.
-/
namespace AttoActors
variable {S F M : Type}

abbrev Inv (S M : Type) := S → List (Actor × M) → Prop
abbrev FrameInv (S F M : Type) := F → S → List (Actor × M) → List (Actor × M) → Prop

/-- Obligations on one actor's code. `Resumable k s sent` is what must hold of a
frame `k` when it is suspended in state `s`. -/
structure Obligations (code : Code S F M) (I : Inv S M) (J : FrameInv S F M)
    (Resumable : F → S → List (Actor × M) → Prop) : Prop where
  start : ∀ m s sent, I s sent → J (code.start m) s [] sent
  write : ∀ f s st sent s' k, J f s st sent → code.step f s = .write s' k → J k s' st sent
  send : ∀ f s st sent b m k, J f s st sent → code.step f s = .send b m k →
    J (k true) s (st ++ [(b, m)]) sent ∧ J (k false) s st sent
  await : ∀ f s st sent k, J f s st sent → code.step f s = .await k →
    I s (sent ++ st) ∧ Resumable k s (sent ++ st)
  done : ∀ f s st sent, J f s st sent → code.step f s = .done → I s (sent ++ st)

/-- The frame can cope with anything the invariant allows. -/
def AnyState (I : Inv S M) (J : FrameInv S F M) (k : F) (_ : S) (_ : List (Actor × M)) : Prop :=
  ∀ s sent, I s sent → J k s [] sent

/-- The frame needs the state it left. -/
def SameState (J : FrameInv S F M) (k : F) (s : S) (sent : List (Actor × M)) : Prop :=
  J k s [] sent

private def Good (I : Inv S M) (J : FrameInv S F M) (R : F → S → List (Actor × M) → Prop)
    (x : ActorState S F M) : Prop :=
  I x.committed x.sent ∧
  (match x.running with
    | none => x.live = x.committed ∧ x.staged = []
    | some f => J f x.live x.staged x.sent) ∧
  ∀ q ∈ x.parked, R q.2 x.committed x.sent

/-- Ordinary actors: any number of overlapping receives, any schedule, any
failures and cancellations, any behaviour of the other actors. -/
theorem concurrent_rule {p : Program S F M} {c₀ : Config S F M} {a : Actor}
    {I : Inv S M} {J : FrameInv S F M}
    (hp : p.publish = .atCommit)
    (ob : Obligations (p.code a) I J (AnyState I J))
    (s₀ : S) (mail : List M) (h₀ : c₀ a = fresh s₀ mail) (hI : I s₀ [])
    {c : Config S F M} (h : Reachable p c₀ c) : I (c a).committed (c a).sent := by
  have key := local_invariant (p := p) (c₀ := c₀)
    (fun b x => b = a → Good I J (AnyState I J) x) ?_ ?_ ?_ h a rfl
  · exact key.1
  · rintro b rfl; rw [h₀]; exact ⟨hI, ⟨rfl, rfl⟩, by simp [fresh]⟩
  · intro l x y out hx e hl
    obtain ⟨h₁, h₂, h₃⟩ := hx hl
    have ob' : Obligations (p.code l.actor) I J (AnyState I J) := hl ▸ ob
    cases l with
    | start b =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i m rest hr hi
      split at e <;> try contradiction
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      simp only [hr] at h₂
      refine ⟨h₁, ?_, h₃⟩
      simp only [h₂.1, h₂.2]
      exact ob'.start m _ _ h₁
    | resume b t =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i f hr hf
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      simp only [hr] at h₂
      refine ⟨h₁, ?_, fun q hq => h₃ q (remove_sub hq)⟩
      simp only [h₂.1, h₂.2]
      exact h₃ _ (lookup_mem hf) _ _ h₁
    | cancel b t =>
      simp only [localStep] at e
      split at e <;> try contradiction
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      exact ⟨h₁, h₂, fun q hq => h₃ q (remove_sub hq)⟩
    | run b ok =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i f hr
      simp only [hr] at h₂
      split at e
      · rename_i s k hs
        simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        exact ⟨h₁, ob'.write _ _ _ _ _ _ h₂ hs, h₃⟩
      · rename_i b' m k hs
        have := ob'.send _ _ _ _ _ _ _ h₂ hs
        cases ok <;> simp only [hp, ite_true, Bool.false_eq_true, ite_false,
          Option.some.injEq, Prod.mk.injEq] at e <;> obtain ⟨rfl, rfl⟩ := e
        · exact ⟨h₁, this.2, h₃⟩
        · exact ⟨h₁, this.1, h₃⟩
      · rename_i k hs
        have hw := ob'.await _ _ _ _ _ h₂ hs
        simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        refine ⟨hw.1, ⟨rfl, rfl⟩, ?_⟩
        intro q hq
        rcases List.mem_append.mp hq with hq | hq
        · exact h₃ q hq
        · simp at hq; subst hq; exact hw.2
      · rename_i hs
        have hw := ob'.done _ _ _ _ h₂ hs
        simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        exact ⟨hw, ⟨rfl, rfl⟩, h₃⟩
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        exact ⟨h₁, ⟨rfl, rfl⟩, by simp⟩
  · intro b x ms hx hb; exact hx hb

private def SerialGood (I : Inv S M) (J : FrameInv S F M) (x : ActorState S F M) : Prop :=
  Good I J (SameState J) x ∧ x.parked.length ≤ 1 ∧ (x.running.isSome → x.parked = [])

/-- Serial actors: one live receive, counting suspended ones. This rule assumes
receives are the only code that writes the state. A child task that writes it
while the receive is suspended needs `concurrent_rule`. -/
theorem serial_rule {p : Program S F M} {c₀ : Config S F M} {a : Actor}
    {I : Inv S M} {J : FrameInv S F M}
    (hp : p.publish = .atCommit) (hserial : p.limit a = 1)
    (ob : Obligations (p.code a) I J (SameState J))
    (s₀ : S) (mail : List M) (h₀ : c₀ a = fresh s₀ mail) (hI : I s₀ [])
    {c : Config S F M} (h : Reachable p c₀ c) : I (c a).committed (c a).sent := by
  have key := local_invariant (p := p) (c₀ := c₀)
    (fun b x => b = a → SerialGood I J x) ?_ ?_ ?_ h a rfl
  · exact key.1.1
  · rintro b rfl; rw [h₀]
    exact ⟨⟨hI, ⟨rfl, rfl⟩, by simp [fresh]⟩, by simp [fresh], by simp [fresh]⟩
  · intro l x y out hx e hl
    obtain ⟨⟨h₁, h₂, h₃⟩, hlen, hrun⟩ := hx hl
    have ob' : Obligations (p.code l.actor) I J (SameState J) := hl ▸ ob
    have hrm : ∀ t, (remove t x.parked).length ≤ 1 :=
      fun t => Nat.le_trans (List.length_filter_le _ _) hlen
    cases l with
    | start b =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i m rest hr hi
      split at e <;> try contradiction
      rename_i hlt
      simp only [Label.actor] at hl
      rw [hl, hserial] at hlt
      have hnil : x.parked = [] := List.eq_nil_of_length_eq_zero (by omega)
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      simp only [hr] at h₂
      refine ⟨⟨h₁, ?_, h₃⟩, hlen, fun _ => hnil⟩
      simp only [h₂.1, h₂.2]
      exact ob'.start m _ _ h₁
    | resume b t =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i f hr hf
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      simp only [hr] at h₂
      have hm := lookup_mem hf
      refine ⟨⟨h₁, ?_, fun q hq => h₃ q (remove_sub hq)⟩, hrm t, fun _ => ?_⟩
      · simp only [h₂.1, h₂.2]; exact h₃ _ hm
      · match hq : x.parked, hlen, hm with
        | [q], _, hm => simp at hm; simp [remove, ← hm]
    | cancel b t =>
      simp only [localStep] at e
      split at e <;> try contradiction
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      refine ⟨⟨h₁, h₂, fun q hq => h₃ q (remove_sub hq)⟩, hrm t, fun hs => ?_⟩
      simp [hrun hs, remove]
    | run b ok =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i f hr
      have hnil : x.parked = [] := hrun (by simp [hr])
      simp only [hr] at h₂
      split at e
      · rename_i s k hs
        simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        exact ⟨⟨h₁, ob'.write _ _ _ _ _ _ h₂ hs, h₃⟩, hlen, fun _ => hnil⟩
      · rename_i b' m k hs
        have := ob'.send _ _ _ _ _ _ _ h₂ hs
        cases ok <;> simp only [hp, ite_true, Bool.false_eq_true, ite_false,
          Option.some.injEq, Prod.mk.injEq] at e <;> obtain ⟨rfl, rfl⟩ := e
        · exact ⟨⟨h₁, this.2, h₃⟩, hlen, fun _ => hnil⟩
        · exact ⟨⟨h₁, this.1, h₃⟩, hlen, fun _ => hnil⟩
      · rename_i k hs
        have hw := ob'.await _ _ _ _ _ h₂ hs
        simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        refine ⟨⟨hw.1, ⟨rfl, rfl⟩, ?_⟩, by simp [hnil], by simp⟩
        intro q hq
        simp [hnil] at hq; subst hq; exact hw.2
      · rename_i hs
        have hw := ob'.done _ _ _ _ h₂ hs
        simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        exact ⟨⟨hw, ⟨rfl, rfl⟩, by simp [hnil]⟩, hlen, by simp⟩
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        exact ⟨⟨h₁, ⟨rfl, rfl⟩, by simp⟩, by simp, by simp⟩
  · intro b x ms hx hb; exact hx hb

end AttoActors
