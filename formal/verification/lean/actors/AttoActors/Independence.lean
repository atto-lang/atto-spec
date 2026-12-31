import AttoActors.Machine
/-!
# When two steps can be swapped

`independent` is a decidable check on two steps in one state. If it says yes,
the steps reach the same state in either order and neither can enable or block
the other. This is the fact partial-order reduction needs. The reduction itself
is not proved here, and a property that watches the order of the two steps can
still tell them apart.

"Different actors" is not enough: two actors that publish to the same target
race for its mailbox order, and a send can enable the target's next receive.
-/
namespace AttoActors
variable {S F M : Type}

def published (p : Program S F M) (c : Config S F M) (l : Label) : List (Actor × M) :=
  match localStep p (c l.actor) l with
  | some (_, out) => out
  | none => []

/-- The actors whose record this step may change. -/
def touched (p : Program S F M) (c : Config S F M) (l : Label) : List Actor :=
  l.actor :: (published p c l).map (·.1)

def independent (p : Program S F M) (c : Config S F M) (l₁ l₂ : Label) : Bool :=
  (touched p c l₁).all fun a => (touched p c l₂).all fun b => a != b

private theorem mailFor_none {b : Actor} : ∀ {out : List (Actor × M)},
    b ∉ out.map (·.1) → mailFor b out = []
  | [], _ => rfl
  | (d, m) :: rest, h => by
    simp only [List.map_cons, List.mem_cons, not_or] at h
    simpa [mailFor, Ne.symm h.1] using mailFor_none h.2

/-- A step changes only the actors it touches. -/
theorem untouched_unchanged {p : Program S F M} {c c' : Config S F M} {l : Label}
    (e : step p c l = some c') {b : Actor} (hb : b ∉ touched p c l) : c' b = c b := by
  simp only [step, Option.map_eq_some_iff] at e
  obtain ⟨⟨y, out⟩, e, rfl⟩ := e
  simp only [touched, published, e, List.mem_cons, not_or] at hb
  simp [deliver, update, hb.1, mailFor_none hb.2]

private theorem disjoint_of {p : Program S F M} {c : Config S F M} {l₁ l₂ : Label}
    (h : independent p c l₁ l₂ = true) :
    ∀ a, a ∈ touched p c l₁ → a ∉ touched p c l₂ := by
  intro a h₁ h₂
  simp only [independent, List.all_eq_true] at h
  simpa using h a h₁ a h₂

theorem independent_symm {p : Program S F M} {c : Config S F M} {l₁ l₂ : Label}
    (h : independent p c l₁ l₂ = true) : independent p c l₂ l₁ = true := by
  simp only [independent, List.all_eq_true]
  intro a ha b hb
  simp only [bne_iff_ne]
  rintro rfl
  exact disjoint_of h a hb ha

/-- Neither step can enable or block the other. -/
theorem independent_enabledness {p : Program S F M} {c c₁ : Config S F M} {l₁ l₂ : Label}
    (h : independent p c l₁ l₂ = true) (e₁ : step p c l₁ = some c₁) :
    (step p c₁ l₂).isSome = (step p c l₂).isSome := by
  have : c₁ l₂.actor = c l₂.actor :=
    untouched_unchanged e₁ (fun hm => disjoint_of h _ hm (by simp [touched]))
  simp [step, this]

/-- Independent steps reach the same state in either order. -/
theorem independent_commute {p : Program S F M} {c c₁ c₂ : Config S F M} {l₁ l₂ : Label}
    (h : independent p c l₁ l₂ = true)
    (e₁ : step p c l₁ = some c₁) (e₂ : step p c l₂ = some c₂) :
    ∃ d, step p c₁ l₂ = some d ∧ step p c₂ l₁ = some d := by
  have hd := disjoint_of h
  have k₁ : c₁ l₂.actor = c l₂.actor :=
    untouched_unchanged e₁ (fun hm => hd _ hm (by simp [touched]))
  have k₂ : c₂ l₁.actor = c l₁.actor :=
    untouched_unchanged e₂ (hd _ (by simp [touched]))
  have u₁ : ∀ b, b ∉ touched p c l₁ → c₁ b = c b := fun b hb => untouched_unchanged e₁ hb
  have u₂ : ∀ b, b ∉ touched p c l₂ → c₂ b = c b := fun b hb => untouched_unchanged e₂ hb
  simp only [step, Option.map_eq_some_iff] at e₁ e₂
  obtain ⟨⟨x, o₁⟩, s₁, rfl⟩ := e₁
  obtain ⟨⟨y, o₂⟩, s₂, rfl⟩ := e₂
  refine ⟨_, by simp only [step, k₁, s₂, Option.map_some]; rfl, ?_⟩
  simp only [step, k₂, s₁, Option.map_some, Option.some.injEq]
  have t₁ : touched p c l₁ = l₁.actor :: o₁.map (·.1) := by simp [touched, published, s₁]
  have t₂ : touched p c l₂ = l₂.actor :: o₂.map (·.1) := by simp [touched, published, s₂]
  funext b
  by_cases hb : b ∈ touched p c l₁
  · have hb₂ := hd b hb
    rw [t₂] at hb₂
    simp only [List.mem_cons, not_or] at hb₂
    simp [deliver, update, hb₂.1, mailFor_none hb₂.2]
  · rw [t₁] at hb
    simp only [List.mem_cons, not_or] at hb
    simp [deliver, update, hb.1, mailFor_none hb.2]

/-- Swapping two adjacent independent steps does not change where a schedule ends. -/
theorem swap_in_schedule {p : Program S F M} {c c' c₁ c₂ : Config S F M} {l₁ l₂ : Label}
    (before after : List Label) (hc : exec p c before = some c')
    (h : independent p c' l₁ l₂ = true)
    (e₁ : step p c' l₁ = some c₁) (e₂ : step p c' l₂ = some c₂) :
    exec p c (before ++ l₁ :: l₂ :: after) = exec p c (before ++ l₂ :: l₁ :: after) := by
  have split : ∀ (xs ys : List Label) (c : Config S F M),
      exec p c (xs ++ ys) = (exec p c xs).bind (fun d => exec p d ys) := by
    intro xs
    induction xs with
    | nil => intro ys c; simp [exec]
    | cons x xs ih =>
      intro ys c
      simp only [List.cons_append, exec]
      cases step p c x <;> simp [ih]
  obtain ⟨d, d₁, d₂⟩ := independent_commute h e₁ e₂
  simp [split, hc, exec, e₁, e₂, d₁, d₂]

end AttoActors
