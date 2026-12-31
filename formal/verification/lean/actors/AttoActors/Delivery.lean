import AttoActors.Machine
/-!
# The order in which mail arrives

Mail from one sender to one mailbox arrives in the order the sender's turns
commit, and within a turn in the order it was sent. The receiver starts it in
that order. Nothing is said about two different senders.

The model runs one segment of an actor at a time, so two turns of one actor
never overlap here. A backend that runs them in parallel must still publish them
in the order they commit; that is an obligation on the backend, not a result.
-/
namespace AttoActors
variable {S F M : Type}

inductive Event (M : Type) where
  | sent (target : Actor) (m : M)
  | committed
  | failed

/-- What a step means for its actor's turn. Refused sends do not count. -/
def turnEvent (p : Program S F M) (x : ActorState S F M) : Label → List (Event M)
  | .run a ok =>
    match x.running with
    | none => []
    | some f =>
      match (p.code a).step f x.live with
      | .write _ _ => []
      | .send b m _ => if ok then [.sent b m] else []
      | .await _ | .done => [.committed]
      | .panic => [.failed]
  | _ => []

/-- The rule itself: a turn's mail waits, goes out when the turn commits, and is
dropped if it fails. -/
def mailOut : List (Actor × M) → List (Event M) → List (Actor × M)
  | _, [] => []
  | waiting, .sent b m :: es => mailOut (waiting ++ [(b, m)]) es
  | waiting, .committed :: es => waiting ++ mailOut [] es
  | _, .failed :: es => mailOut [] es

/-- The turn events of actor `a` along a schedule. -/
def turnEvents (p : Program S F M) (a : Actor) : Config S F M → List Label → List (Event M)
  | _, [] => []
  | c, l :: ls =>
    (if l.actor = a then turnEvent p (c a) l else []) ++
      match step p c l with
      | none => []
      | some c' => turnEvents p a c' ls

/-- Everything that arrives in mailbox `b` along a schedule, with its sender. -/
def arrivals (p : Program S F M) (b : Actor) : Config S F M → List Label → List (Actor × M)
  | _, [] => []
  | c, l :: ls =>
    match localStep p (c l.actor) l with
    | none => []
    | some r => (mailFor b r.2).map (l.actor, ·) ++
        arrivals p b (deliver (update c l.actor r.1) r.2) ls

/-- The messages `b` starts along a schedule. -/
def started (p : Program S F M) (b : Actor) : Config S F M → List Label → List M
  | _, [] => []
  | c, l :: ls =>
    (if l = .start b then (c b).inbox.take 1 else []) ++
      match step p c l with
      | none => []
      | some c' => started p b c' ls

theorem mailFor_append (b : Actor) (xs ys : List (Actor × M)) :
    mailFor b (xs ++ ys) = mailFor b xs ++ mailFor b ys := by simp [mailFor]

theorem mailFor_tagged (a : Actor) (ms : List M) : mailFor a (ms.map (a, ·)) = ms := by
  induction ms with
  | nil => rfl
  | cons m ms ih => simp [mailFor] at ih ⊢; exact ih

theorem mailFor_other {a d : Actor} (h : d ≠ a) (ms : List M) : mailFor a (ms.map (d, ·)) = [] := by
  induction ms with
  | nil => rfl
  | cons m ms ih => simp [mailFor, h] at ih ⊢

theorem step_mailOut {p : Program S F M} (hp : p.publish = .atCommit) {x y : ActorState S F M}
    {l : Label} {out : List (Actor × M)} (e : localStep p x l = some (y, out)) (es : List (Event M)) :
    mailOut x.staged (turnEvent p x l ++ es) = out ++ mailOut y.staged es := by
  cases l <;> simp only [localStep, turnEvent, Label.actor] at e ⊢
  all_goals repeat' split at e
  all_goals simp_all [mailOut]
  all_goals (try obtain ⟨rfl, rfl⟩ := e)
  all_goals simp_all

/-- Mail from `a` to `b` arrives in the order `a`'s turns commit, and within a
turn in the order it was sent. -/
theorem arrives_in_commit_order {p : Program S F M} (hp : p.publish = .atCommit) (a b : Actor) :
    ∀ (ls : List Label) {c c' : Config S F M}, exec p c ls = some c' →
      mailFor a (arrivals p b c ls) = mailFor b (mailOut (c a).staged (turnEvents p a c ls))
  | [], c, c', _ => by simp [arrivals, turnEvents, mailOut, mailFor]
  | l :: ls, c, c', e => by
    simp only [exec, Option.bind_eq_some_iff] at e
    obtain ⟨d, h₁, h₂⟩ := e
    have ih := arrives_in_commit_order hp a b ls h₂
    simp only [step, Option.map_eq_some_iff] at h₁
    obtain ⟨⟨y, out⟩, h, rfl⟩ := h₁
    simp only [arrivals, turnEvents, step, h, Option.map_some, mailFor_append, ih]
    by_cases ha : l.actor = a
    · subst ha
      simp only [ite_true, step_mailOut hp h, mailFor_append, mailFor_tagged]
      simp [deliver, update]
    · rw [mailFor_other ha]
      simp [ha, deliver, update, Ne.symm ha]

/-- Only a start takes mail, and it takes the oldest message. -/
theorem step_takes_oldest {p : Program S F M} {x y : ActorState S F M} {l : Label}
    {out : List (Actor × M)} (e : localStep p x l = some (y, out)) :
    x.inbox = (if l = .start l.actor then x.inbox.take 1 else []) ++ y.inbox := by
  cases l <;> simp only [localStep, Label.actor] at e ⊢
  all_goals repeat' split at e
  all_goals simp_all
  all_goals (try obtain ⟨rfl, rfl⟩ := e)
  all_goals (try simp_all)

/-- A mailbox is first in, first out: what was waiting, then what arrived, is
what the actor has started, then what still waits. -/
theorem started_in_arrival_order {p : Program S F M} (b : Actor) :
    ∀ (ls : List Label) {c c' : Config S F M}, exec p c ls = some c' →
      (c b).inbox ++ (arrivals p b c ls).map (·.2) = started p b c ls ++ (c' b).inbox
  | [], c, c', e => by simp [exec] at e; subst e; simp [arrivals, started]
  | l :: ls, c, c', e => by
    simp only [exec, Option.bind_eq_some_iff] at e
    obtain ⟨d, h₁, h₂⟩ := e
    have ih := started_in_arrival_order b ls h₂
    have hd := h₁
    simp only [step, Option.map_eq_some_iff] at h₁
    obtain ⟨⟨y, out⟩, h, rfl⟩ := h₁
    simp only [arrivals, started, hd, h]
    have hbox : (c b).inbox = (if l = .start b then (c b).inbox.take 1 else []) ++
        ((update c l.actor y) b).inbox := by
      by_cases ha : l.actor = b
      · subst ha; simpa [update] using step_takes_oldest h
      · have : l ≠ .start b := by rintro rfl; exact ha rfl
        simp [this, update, Ne.symm ha]
    simp only [List.append_assoc]
    rw [← ih]
    conv => lhs; rw [hbox]
    simp [deliver, List.map_map, Function.comp_def]

end AttoActors
