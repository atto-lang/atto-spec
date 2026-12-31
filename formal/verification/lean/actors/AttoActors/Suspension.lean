import AttoActors.Machine
/-!
# Suspension, wake-ups and cancellation

An actor never has more live receives than its limit, and a wake-up ticket
works at most once: after a resume, a cancellation or a failure, the same
ticket is refused forever, whatever else happens.
-/
namespace AttoActors
variable {S F M : Type}

def liveReceives (x : ActorState S F M) : Nat :=
  x.parked.length + (if x.running.isSome then 1 else 0)

private theorem remove_shorter {t : Ticket} {f : F} : ∀ {l : List (Ticket × F)},
    lookup t l = some f → (remove t l).length + 1 ≤ l.length
  | [], h => by simp [lookup] at h
  | (u, g) :: rest, h => by
    by_cases hu : u = t
    · subst hu
      have := List.length_filter_le (fun p : Ticket × F => p.1 != u) rest
      simp [remove]; omega
    · simp only [lookup, hu, ite_false] at h
      have := remove_shorter h
      simp [remove, hu] at this ⊢; omega

/-- Suspended receives count. With limit 1 this is the serial gate. -/
theorem live_receives_bounded {p : Program S F M} {c₀ : Config S F M}
    (h₀ : ∀ a, ∃ s mail, c₀ a = fresh s mail)
    {c : Config S F M} (h : Reachable p c₀ c) (a : Actor) :
    liveReceives (c a) ≤ p.limit a := by
  refine local_invariant (p := p) (c₀ := c₀) (fun a x => liveReceives x ≤ p.limit a) ?_ ?_ ?_ h a
  · intro a; obtain ⟨s, m, e⟩ := h₀ a; simp [e, fresh, liveReceives]
  · intro l x y out hx e
    cases l with
    | start b =>
      simp only [localStep] at e
      split at e <;> try contradiction
      split at e <;> try contradiction
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      simp [liveReceives, Label.actor]; omega
    | resume b t =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i f hr hf
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      have := remove_shorter hf
      simp [liveReceives, hr] at hx ⊢; omega
    | cancel b t =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i f hf
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      have := remove_shorter hf
      simp only [liveReceives] at hx ⊢; omega
    | run b ok =>
      simp only [localStep] at e
      split at e <;> try contradiction
      rename_i f hr
      simp [liveReceives, hr] at hx
      split at e
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e; simpa [liveReceives] using hx
      · cases ok
        · simp at e; obtain ⟨rfl, rfl⟩ := e; simpa [liveReceives] using hx
        · cases hp : p.publish <;> simp [hp] at e <;> obtain ⟨rfl, rfl⟩ := e <;>
            simpa [liveReceives] using hx
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e; simpa [liveReceives] using hx
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e; simp [liveReceives]; omega
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e; simp [liveReceives]
  · intro a x ms hx; exact hx

/-- The ticket was issued and is no longer held by any suspended frame. -/
def Spent (t : Ticket) (x : ActorState S F M) : Prop :=
  t < x.nextTicket ∧ lookup t x.parked = none

private theorem lookup_remove_self (t : Ticket) : ∀ l : List (Ticket × F),
    lookup t (remove t l) = none
  | [] => rfl
  | (u, g) :: rest => by
    by_cases hu : u = t
    · simpa [remove, hu] using lookup_remove_self t rest
    · simpa [remove, hu, lookup] using lookup_remove_self t rest

private theorem lookup_remove_none {t u : Ticket} : ∀ {l : List (Ticket × F)},
    lookup t l = none → lookup t (remove u l) = none
  | [], _ => rfl
  | (v, g) :: rest, h => by
    by_cases hv : v = t
    · simp [lookup, hv] at h
    · simp only [lookup, hv, ite_false] at h
      have ih := lookup_remove_none (u := u) h
      by_cases hu : v = u
      · simpa [remove, hu] using ih
      · simpa [remove, hu, lookup, hv] using ih

private theorem lookup_append_none {t u : Ticket} {k : F} (hu : u ≠ t) :
    ∀ {l : List (Ticket × F)}, lookup t l = none → lookup t (l ++ [(u, k)]) = none
  | [], _ => by simp [lookup, hu]
  | (v, g) :: rest, h => by
    by_cases hv : v = t
    · simp [lookup, hv] at h
    · simp only [lookup, hv, ite_false] at h
      simpa [lookup, hv] using lookup_append_none hu h

private theorem spent_local {p : Program S F M} {t : Ticket} {l : Label}
    {x y : ActorState S F M} {out} (hx : Spent t x) (e : localStep p x l = some (y, out)) :
    Spent t y := by
  obtain ⟨h₁, h₂⟩ := hx
  cases l with
  | start b =>
    simp only [localStep] at e
    split at e <;> try contradiction
    split at e <;> try contradiction
    simp only [Option.some.injEq, Prod.mk.injEq] at e
    obtain ⟨rfl, rfl⟩ := e; exact ⟨h₁, h₂⟩
  | resume b u =>
    simp only [localStep] at e
    split at e <;> try contradiction
    simp only [Option.some.injEq, Prod.mk.injEq] at e
    obtain ⟨rfl, rfl⟩ := e; exact ⟨h₁, lookup_remove_none h₂⟩
  | cancel b u =>
    simp only [localStep] at e
    split at e <;> try contradiction
    simp only [Option.some.injEq, Prod.mk.injEq] at e
    obtain ⟨rfl, rfl⟩ := e; exact ⟨h₁, lookup_remove_none h₂⟩
  | run b ok =>
    simp only [localStep] at e
    split at e <;> try contradiction
    split at e
    · simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e; exact ⟨h₁, h₂⟩
    · cases ok
      · simp at e; obtain ⟨rfl, rfl⟩ := e; exact ⟨h₁, h₂⟩
      · cases hp : p.publish <;> simp [hp] at e <;> obtain ⟨rfl, rfl⟩ := e <;> exact ⟨h₁, h₂⟩
    · simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e
      exact ⟨Nat.lt_succ_of_lt h₁, lookup_append_none (Nat.ne_of_gt h₁) h₂⟩
    · simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e; exact ⟨h₁, h₂⟩
    · simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e; exact ⟨h₁, rfl⟩

theorem spent_forever {p : Program S F M} {t : Ticket} {a : Actor} :
    ∀ (ls : List Label) {c c' : Config S F M},
      Spent t (c a) → exec p c ls = some c' → Spent t (c' a)
  | [], c, c', h, e => by simp [exec] at e; exact e ▸ h
  | l :: ls, c, c', h, e => by
    simp only [exec, Option.bind_eq_some_iff] at e
    obtain ⟨d, h₁, h₂⟩ := e
    refine spent_forever ls ?_ h₂
    simp only [step, Option.map_eq_some_iff] at h₁
    obtain ⟨⟨y, out⟩, h₁, rfl⟩ := h₁
    by_cases ha : a = l.actor
    · subst ha; simpa [deliver, update, Spent] using spent_local h h₁
    · simpa [deliver, update, ha, Spent] using h

theorem parked_tickets_issued {p : Program S F M} {c₀ : Config S F M}
    (h₀ : ∀ a, ∃ s mail, c₀ a = fresh s mail)
    {c : Config S F M} (h : Reachable p c₀ c) (a : Actor) :
    ∀ q ∈ (c a).parked, q.1 < (c a).nextTicket := by
  refine local_invariant (p := p) (c₀ := c₀)
    (fun _ x => ∀ q ∈ x.parked, q.1 < x.nextTicket) ?_ ?_ ?_ h a
  · intro a; obtain ⟨s, m, e⟩ := h₀ a; simp [e, fresh]
  · intro l x y out hx e
    cases l with
    | start b =>
      simp only [localStep] at e
      split at e <;> try contradiction
      split at e <;> try contradiction
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e; exact hx
    | resume b u =>
      simp only [localStep] at e
      split at e <;> try contradiction
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e; exact fun q hq => hx q (remove_sub hq)
    | cancel b u =>
      simp only [localStep] at e
      split at e <;> try contradiction
      simp only [Option.some.injEq, Prod.mk.injEq] at e
      obtain ⟨rfl, rfl⟩ := e; exact fun q hq => hx q (remove_sub hq)
    | run b ok =>
      simp only [localStep] at e
      split at e <;> try contradiction
      split at e
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e; exact hx
      · cases ok
        · simp at e; obtain ⟨rfl, rfl⟩ := e; exact hx
        · cases hp : p.publish <;> simp [hp] at e <;> obtain ⟨rfl, rfl⟩ := e <;> exact hx
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e
        intro q hq
        rcases List.mem_append.mp hq with hq | hq
        · exact Nat.lt_succ_of_lt (hx q hq)
        · simp at hq; subst hq; exact Nat.lt_succ_self _
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e; exact hx
      · simp only [Option.some.injEq, Prod.mk.injEq] at e
        obtain ⟨rfl, rfl⟩ := e; simp
  · intro a x ms hx; exact hx

private theorem taken_is_spent {p : Program S F M} {c₀ c c₁ : Config S F M} {a : Actor} {t : Ticket}
    (h₀ : ∀ a, ∃ s mail, c₀ a = fresh s mail) (h : Reachable p c₀ c)
    (e : step p c (.resume a t) = some c₁ ∨ step p c (.cancel a t) = some c₁) :
    Spent t (c₁ a) := by
  have hq := parked_tickets_issued h₀ h a
  rcases e with e | e <;>
  · simp only [step, localStep, Label.actor, Option.map_eq_some_iff] at e
    obtain ⟨⟨y, out⟩, e, rfl⟩ := e
    split at e <;> try contradiction
    simp only [Option.some.injEq, Prod.mk.injEq] at e
    obtain ⟨rfl, rfl⟩ := e
    rename_i hf
    exact ⟨by simpa [deliver, update] using hq _ (lookup_mem hf),
      by simpa [deliver, update] using lookup_remove_self t _⟩

private theorem spent_refused {p : Program S F M} {c : Config S F M} {a : Actor} {t : Ticket}
    (h : Spent t (c a)) :
    step p c (.resume a t) = none ∧ step p c (.cancel a t) = none := by
  constructor <;> simp [step, localStep, Label.actor, h.2]

/-- After a resume or a cancellation, no later wake or cancellation with the
same ticket is accepted, on any schedule. -/
theorem ticket_works_once {p : Program S F M} {c₀ c c₁ c₂ : Config S F M} {a : Actor} {t : Ticket}
    (h₀ : ∀ a, ∃ s mail, c₀ a = fresh s mail) (h : Reachable p c₀ c)
    (e : step p c (.resume a t) = some c₁ ∨ step p c (.cancel a t) = some c₁)
    (ls : List Label) (e₂ : exec p c₁ ls = some c₂) :
    step p c₂ (.resume a t) = none ∧ step p c₂ (.cancel a t) = none :=
  spent_refused (spent_forever ls (taken_is_spent h₀ h e) e₂)

/-- A failure leaves nothing to resume: every ticket issued before it is refused. -/
theorem failure_ends_suspended_receives {p : Program S F M} {c c₁ c₂ : Config S F M}
    {a : Actor} {ok : Bool} {f : F} {t : Ticket}
    (hr : (c a).running = some f) (hf : (p.code a).step f (c a).live = .panic)
    (e : step p c (.run a ok) = some c₁) (ht : t < (c a).nextTicket)
    (ls : List Label) (e₂ : exec p c₁ ls = some c₂) :
    step p c₂ (.resume a t) = none ∧ step p c₂ (.cancel a t) = none := by
  refine spent_refused (spent_forever ls ?_ e₂)
  simp [step, localStep, Label.actor, hr, hf] at e
  subst e
  exact ⟨by simpa [deliver, update] using ht, by simp [deliver, update, lookup]⟩

/-- A failed turn restores the committed state, publishes nothing, and keeps
the mail that never started. Other actors are untouched. -/
theorem failed_turn_leaves_no_trace {p : Program S F M} {c c₁ : Config S F M}
    {a : Actor} {ok : Bool} {f : F}
    (hr : (c a).running = some f) (hf : (p.code a).step f (c a).live = .panic)
    (e : step p c (.run a ok) = some c₁) :
    (c₁ a).live = (c a).committed ∧ (c₁ a).sent = (c a).sent ∧
      (c₁ a).inbox = (c a).inbox ∧ ∀ b, b ≠ a → c₁ b = c b := by
  simp [step, localStep, Label.actor, hr, hf] at e
  subst e
  refine ⟨by simp [deliver, update], by simp [deliver, update],
    by simp [deliver, update, mailFor], fun b hb => ?_⟩
  simp [deliver, update, hb, mailFor]

end AttoActors
