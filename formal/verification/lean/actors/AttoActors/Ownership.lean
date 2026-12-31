import AttoActors.Machine
/-!
# Moving an object through a message

`send` here is a move (`take!`): the object leaves the sender's turn and is
published when the turn commits. A failed turn restores the committed state,
including objects it had already sent. The store lists who holds what, so a bug
can create two holders; one holder is a theorem, not the shape of the data.

Covers moves only. A copy is an allocation followed by a move of the copy.
Frozen sharing and borrows are not modelled. Physical memory is freed at commit.
-/
namespace AttoActors.Ownership

abbrev Obj := Nat

structure Holder where
  live : List Obj := []
  committed : List Obj := []
  staged : List (Actor × Obj) := []
  inbox : List Obj := []

structure World where
  at_ : Actor → Holder := fun _ => {}
  next : Obj := 0

inductive Action where
  | alloc (a : Actor)
  | drop (a : Actor) (o : Obj)
  | send (a : Actor) (o : Obj) (target : Actor)
  | receive (a : Actor)
  | commit (a : Actor)
  | fail (a : Actor)

def set (w : World) (a : Actor) (h : Holder) : World :=
  { w with at_ := fun b => if b = a then h else w.at_ b }

def publish (w : World) (out : List (Actor × Obj)) : World :=
  { w with at_ := fun b => { w.at_ b with inbox := (w.at_ b).inbox ++ mailFor b out } }

def step (mode : Publish) (w : World) : Action → Option World
  | .alloc a => some { set w a { w.at_ a with live := (w.at_ a).live ++ [w.next] } with next := w.next + 1 }
  | .drop a o =>
    if o ∈ (w.at_ a).live then some (set w a { w.at_ a with live := (w.at_ a).live.erase o }) else none
  | .send a o b =>
    if o ∈ (w.at_ a).live then
      match mode with
      | .atCommit => some (set w a { w.at_ a with live := (w.at_ a).live.erase o,
                                                   staged := (w.at_ a).staged ++ [(b, o)] })
      | .immediate =>
        some (publish (set w a { w.at_ a with live := (w.at_ a).live.erase o }) [(b, o)])
    else none
  | .receive a =>
    match (w.at_ a).inbox with
    | [] => none
    | o :: rest => some (set w a { w.at_ a with live := (w.at_ a).live ++ [o], inbox := rest })
  | .commit a =>
    some (publish (set w a { w.at_ a with committed := (w.at_ a).live, staged := [] }) (w.at_ a).staged)
  | .fail a => some (set w a { w.at_ a with live := (w.at_ a).committed, staged := [] })

def exec (mode : Publish) : World → List Action → Option World
  | w, [] => some w
  | w, x :: xs => (step mode w x).bind (fun w' => exec mode w' xs)

def Holds (h : Holder) (o : Obj) : Prop :=
  o ∈ h.live ∨ o ∈ h.committed ∨ o ∈ h.staged.map (·.2)

structure OneHolder (w : World) : Prop where
  holders : ∀ a b o, Holds (w.at_ a) o → Holds (w.at_ b) o → a = b
  notMailed : ∀ a b o, Holds (w.at_ a) o → o ∉ (w.at_ b).inbox
  mails : ∀ a b o, o ∈ (w.at_ a).inbox → o ∈ (w.at_ b).inbox → a = b
  inbox : ∀ a, (w.at_ a).inbox.Nodup
  live : ∀ a, (w.at_ a).live.Nodup
  committed : ∀ a, (w.at_ a).committed.Nodup
  staged : ∀ a, ((w.at_ a).staged.map (·.2)).Nodup
  gone : ∀ a o, o ∈ (w.at_ a).staged.map (·.2) → o ∉ (w.at_ a).live
  heldOld : ∀ a o, Holds (w.at_ a) o → o < w.next
  mailOld : ∀ a o, o ∈ (w.at_ a).inbox → o < w.next

private theorem mem_mailFor {b : Actor} {o : Obj} {out : List (Actor × Obj)} :
    o ∈ mailFor b out ↔ (b, o) ∈ out := by
  simp only [mailFor, List.mem_filterMap, Prod.exists]
  constructor
  · rintro ⟨d, m, h, e⟩
    split at e <;> simp_all
  · intro h; exact ⟨b, o, h, by simp⟩

private theorem mailFor_nodup {b : Actor} : ∀ {out : List (Actor × Obj)},
    (out.map (·.2)).Nodup → (mailFor b out).Nodup
  | [], _ => by simp [mailFor]
  | (d, m) :: rest, h => by
    simp only [List.map_cons, List.nodup_cons] at h
    have ih := mailFor_nodup (b := b) h.2
    by_cases hd : d = b
    · have : mailFor b ((d, m) :: rest) = m :: mailFor b rest := by simp [mailFor, hd]
      rw [this, List.nodup_cons]
      exact ⟨fun hm => h.1 (List.mem_map.mpr ⟨_, mem_mailFor.mp hm, rfl⟩), ih⟩
    · have : mailFor b ((d, m) :: rest) = mailFor b rest := by simp [mailFor, hd]
      rwa [this]

private theorem one_target {b c : Actor} {o : Obj} : ∀ {out : List (Actor × Obj)},
    (out.map (·.2)).Nodup → (b, o) ∈ out → (c, o) ∈ out → b = c
  | (d, m) :: rest, h, hb, hc => by
    simp only [List.map_cons, List.nodup_cons, List.mem_map, not_exists, not_and] at h
    rcases List.mem_cons.mp hb with hb | hb <;> rcases List.mem_cons.mp hc with hc | hc
    · simp_all
    · simp only [Prod.mk.injEq] at hb; exact absurd hb.2 (h.1 _ hc)
    · simp only [Prod.mk.injEq] at hc; exact absurd hc.2 (h.1 _ hb)
    · exact one_target h.2 hb hc

/-- Changing one holder without inventing objects keeps the invariant. -/
private theorem keep {w : World} (h : OneHolder w) (a : Actor) (x : Holder)
    (hsub : ∀ o, Holds x o → Holds (w.at_ a) o) (hin : x.inbox = (w.at_ a).inbox)
    (hl : x.live.Nodup) (hc : x.committed.Nodup) (hs : (x.staged.map (·.2)).Nodup)
    (hg : ∀ o, o ∈ x.staged.map (·.2) → o ∉ x.live) : OneHolder (set w a x) := by
  have hh : ∀ b o, Holds ((set w a x).at_ b) o → Holds (w.at_ b) o := by
    intro b o hb
    by_cases e : b = a
    · subst e; exact hsub o (by simpa [set] using hb)
    · simpa [set, e] using hb
  have hi : ∀ b, ((set w a x).at_ b).inbox = (w.at_ b).inbox := by
    intro b; by_cases e : b = a
    · subst e; simp [set, hin]
    · simp [set, e]
  constructor
  · intro b c o p q; exact h.holders b c o (hh _ _ p) (hh _ _ q)
  · intro b c o p; rw [hi]; exact h.notMailed b c o (hh _ _ p)
  · intro b c o; rw [hi, hi]; exact h.mails b c o
  · intro b; rw [hi]; exact h.inbox b
  · intro b; by_cases e : b = a
    · subst e; simpa [set] using hl
    · simpa [set, e] using h.live b
  · intro b; by_cases e : b = a
    · subst e; simpa [set] using hc
    · simpa [set, e] using h.committed b
  · intro b; by_cases e : b = a
    · subst e; simpa [set] using hs
    · simpa [set, e] using h.staged b
  · intro b; by_cases e : b = a
    · subst e; simpa [set] using hg
    · simpa [set, e] using h.gone b
  · intro b o p; exact h.heldOld b o (hh _ _ p)
  · intro b o; rw [hi]; exact h.mailOld b o

private theorem step_keeps {w w' : World} {x : Action} (h : OneHolder w)
    (e : step .atCommit w x = some w') : OneHolder w' := by
  cases x with
  | drop a o =>
    simp only [step] at e
    split at e <;> try contradiction
    simp only [Option.some.injEq] at e; subst e
    refine keep h a _ ?_ rfl ((h.live a).erase o) (h.committed a) (h.staged a)
      (fun p hp hq => h.gone a p hp (List.mem_of_mem_erase hq))
    rintro p (hp | hp | hp)
    · exact .inl (List.mem_of_mem_erase hp)
    · exact .inr (.inl hp)
    · exact .inr (.inr hp)
  | send a o b =>
    simp only [step] at e
    split at e <;> try contradiction
    rename_i ho
    simp only [Option.some.injEq] at e; subst e
    refine keep h a _ ?_ rfl ((h.live a).erase o) (h.committed a) ?_ ?_
    · rintro p (hp | hp | hp)
      · exact .inl (List.mem_of_mem_erase hp)
      · exact .inr (.inl hp)
      · simp only [List.map_append, List.map_cons, List.map_nil, List.mem_append,
          List.mem_singleton] at hp
        rcases hp with hp | rfl
        · exact .inr (.inr hp)
        · exact .inl ho
    · simp only [List.map_append, List.map_cons, List.map_nil]
      rw [List.nodup_append]
      refine ⟨h.staged a, by simp, ?_⟩
      intro p hp q hq; simp at hq; subst hq; rintro rfl; exact h.gone a _ hp ho
    · intro p hp hq
      simp only [List.map_append, List.map_cons, List.map_nil, List.mem_append,
        List.mem_singleton] at hp
      rcases hp with hp | rfl
      · exact h.gone a p hp (List.mem_of_mem_erase hq)
      · exact (List.Nodup.not_mem_erase (h.live a)) hq
  | fail a =>
    simp only [step, Option.some.injEq] at e; subst e
    refine keep h a _ ?_ rfl (h.committed a) (h.committed a) (by simp) (by simp)
    rintro p (hp | hp | hp)
    · exact .inr (.inl hp)
    · exact .inr (.inl hp)
    · simp at hp
  | alloc a =>
    simp only [step, Option.some.injEq] at e; subst e
    have hh : ∀ b o, Holds ((set w a { w.at_ a with live := (w.at_ a).live ++ [w.next] }).at_ b) o →
        Holds (w.at_ b) o ∨ (b = a ∧ o = w.next) := by
      intro b o hb
      by_cases e : b = a
      · subst e; simp only [set, ite_true, Holds, List.mem_append, List.mem_singleton] at hb ⊢
        rcases hb with (hb | hb) | hb | hb <;> simp_all
      · left; simpa [set, e] using hb
    have hi : ∀ b, ((set w a { w.at_ a with live := (w.at_ a).live ++ [w.next] }).at_ b).inbox =
        (w.at_ b).inbox := by
      intro b; by_cases e : b = a
      · subst e; simp [set]
      · simp [set, e]
    constructor
    · intro b c o p q
      rcases hh _ _ p with p' | ⟨e₁, e₂⟩ <;> rcases hh _ _ q with q' | ⟨e₃, e₄⟩
      · exact h.holders b c o p' q'
      · exact absurd (e₄ ▸ h.heldOld _ _ p') (Nat.lt_irrefl _)
      · exact absurd (e₂ ▸ h.heldOld _ _ q') (Nat.lt_irrefl _)
      · exact e₁.trans e₃.symm
    · intro b c o p; simp only [hi]
      rcases hh _ _ p with p | ⟨rfl, rfl⟩
      · exact h.notMailed b c o p
      · exact fun q => Nat.lt_irrefl _ (h.mailOld _ _ q)
    · intro b c o; simp only [hi]; exact h.mails b c o
    · intro b; simp only [hi]; exact h.inbox b
    · intro b; by_cases e : b = a
      · subst e; simp only [set, ite_true, List.nodup_append]
        refine ⟨h.live b, by simp, ?_⟩
        intro p hp q hq; simp at hq; subst hq; rintro rfl
        exact Nat.lt_irrefl _ (h.heldOld b _ (.inl hp))
      · simpa [set, e] using h.live b
    · intro b; by_cases e : b = a
      · subst e; simpa [set] using h.committed b
      · simpa [set, e] using h.committed b
    · intro b; by_cases e : b = a
      · subst e; simpa [set] using h.staged b
      · simpa [set, e] using h.staged b
    · intro b o; by_cases e : b = a
      · subst e; simp only [set, ite_true, List.mem_append, List.mem_singleton]
        rintro hp (hq | rfl)
        · exact h.gone b o hp hq
        · exact Nat.lt_irrefl _ (h.heldOld b _ (.inr (.inr hp)))
      · simpa [set, e] using h.gone b o
    · intro b o p
      rcases hh _ _ p with p | ⟨_, rfl⟩
      · exact Nat.lt_succ_of_lt (h.heldOld b o p)
      · exact Nat.lt_succ_self _
    · intro b o; simp only [hi]; exact fun p => Nat.lt_succ_of_lt (h.mailOld b o p)
  | receive a =>
    simp only [step] at e
    split at e <;> try contradiction
    rename_i o rest hin
    simp only [Option.some.injEq] at e; subst e
    have hoin : o ∈ (w.at_ a).inbox := by simp [hin]
    have hnd := h.inbox a
    rw [hin, List.nodup_cons] at hnd
    have hh : ∀ b p, Holds ((set w a { w.at_ a with
        live := (w.at_ a).live ++ [o], inbox := rest }).at_ b) p →
        Holds (w.at_ b) p ∨ (b = a ∧ p = o) := by
      intro b p hb
      by_cases e : b = a
      · subst e; simp only [set, ite_true, Holds, List.mem_append, List.mem_singleton] at hb ⊢
        rcases hb with (hb | hb) | hb | hb <;> simp_all
      · left; simpa [set, e] using hb
    have hi : ∀ b p, p ∈ ((set w a { w.at_ a with
        live := (w.at_ a).live ++ [o], inbox := rest }).at_ b).inbox → p ∈ (w.at_ b).inbox ∧ p ≠ o := by
      intro b p hp
      by_cases e : b = a
      · subst e; simp only [set, ite_true] at hp
        exact ⟨by simp [hin, hp], fun q => hnd.1 (q ▸ hp)⟩
      · simp only [set, e, ite_false] at hp
        exact ⟨hp, fun q => e (h.mails b a o (q ▸ hp) hoin)⟩
    constructor
    · intro b c p q r
      rcases hh _ _ q with q' | ⟨e₁, e₂⟩ <;> rcases hh _ _ r with r' | ⟨e₃, e₄⟩
      · exact h.holders b c p q' r'
      · exact absurd (e₄ ▸ hoin) (h.notMailed _ _ _ q')
      · exact absurd (e₂ ▸ hoin) (h.notMailed _ _ _ r')
      · exact e₁.trans e₃.symm
    · intro b c p q r
      have r := hi _ _ r
      rcases hh _ _ q with q | ⟨_, rfl⟩
      · exact h.notMailed b c p q r.1
      · exact r.2 rfl
    · intro b c p q r; exact h.mails b c p (hi _ _ q).1 (hi _ _ r).1
    · intro b; by_cases e : b = a
      · subst e; simpa [set] using hnd.2
      · simpa [set, e] using h.inbox b
    · intro b; by_cases e : b = a
      · subst e; simp only [set, ite_true, List.nodup_append]
        refine ⟨h.live b, by simp, ?_⟩
        intro p hp q hq; simp at hq; subst hq; rintro rfl
        exact h.notMailed b b _ (.inl hp) hoin
      · simpa [set, e] using h.live b
    · intro b; by_cases e : b = a
      · subst e; simpa [set] using h.committed b
      · simpa [set, e] using h.committed b
    · intro b; by_cases e : b = a
      · subst e; simpa [set] using h.staged b
      · simpa [set, e] using h.staged b
    · intro b p; by_cases e : b = a
      · subst e; simp only [set, ite_true, List.mem_append, List.mem_singleton]
        rintro hp (hq | rfl)
        · exact h.gone b p hp hq
        · exact h.notMailed b b _ (.inr (.inr hp)) hoin
      · simpa [set, e] using h.gone b p
    · intro b p q
      rcases hh _ _ q with q | ⟨_, rfl⟩
      · exact h.heldOld b p q
      · exact h.mailOld a _ hoin
    · intro b p q; exact h.mailOld b p (hi _ _ q).1
  | commit a =>
    simp only [step, Option.some.injEq] at e; subst e
    let x : Holder := { w.at_ a with committed := (w.at_ a).live, staged := [] }
    have hx : OneHolder (set w a x) := by
      refine keep h a x ?_ rfl (h.live a) (h.live a) (by simp [x]) (by simp [x])
      rintro p (hp | hp | hp)
      · exact .inl hp
      · exact .inl hp
      · simp [x] at hp
    have out : ∀ b p, (b, p) ∈ (w.at_ a).staged → Holds (w.at_ a) p :=
      fun b p hp => .inr (.inr (List.mem_map.mpr ⟨_, hp, rfl⟩))
    have inb : ∀ b, ((set w a x).at_ b).inbox = (w.at_ b).inbox := by
      intro b; by_cases e : b = a
      · subst e; simp [set, x]
      · simp [set, e]
    have hold : ∀ b p, Holds ((set w a x).at_ b) p → Holds (w.at_ b) p ∧
        (b = a → p ∈ (w.at_ a).live) := by
      intro b p hp
      by_cases e : b = a
      · subst e; simp [set, x, Holds] at hp; exact ⟨.inl hp, fun _ => hp⟩
      · exact ⟨by simpa [set, e] using hp, fun e' => absurd e' e⟩
    have mem : ∀ b p, p ∈ ((publish (set w a x) (w.at_ a).staged).at_ b).inbox →
        p ∈ (w.at_ b).inbox ∨ (b, p) ∈ (w.at_ a).staged := by
      intro b p hp
      simp only [publish, List.mem_append, mem_mailFor, inb] at hp; exact hp
    constructor
    · exact hx.holders
    · intro b c p q r
      have q := hold b p q
      rcases mem _ _ r with r | r
      · exact h.notMailed b c p q.1 r
      · have : b = a := h.holders b a p q.1 (out _ _ r)
        exact h.gone a p (List.mem_map.mpr ⟨_, r, rfl⟩) (q.2 this)
    · intro b c p q r
      rcases mem _ _ q with q | q <;> rcases mem _ _ r with r | r
      · exact h.mails b c p q r
      · exact absurd q (h.notMailed a b p (out _ _ r))
      · exact absurd r (h.notMailed a c p (out _ _ q))
      · exact one_target (h.staged a) q r
    · intro b
      show (((set w a x).at_ b).inbox ++ mailFor b (w.at_ a).staged).Nodup
      rw [inb, List.nodup_append]
      refine ⟨h.inbox b, mailFor_nodup (h.staged a), ?_⟩
      intro p hp q hq; rintro rfl
      exact h.notMailed a b p (out _ _ (mem_mailFor.mp hq)) hp
    · exact hx.live
    · exact hx.committed
    · exact hx.staged
    · exact hx.gone
    · exact hx.heldOld
    · intro b p q
      rcases mem _ _ q with q | q
      · exact h.mailOld b p q
      · exact h.heldOld a p (out _ _ q)

theorem one_holder : ∀ (xs : List Action) {w w' : World},
    OneHolder w → exec .atCommit w xs = some w' → OneHolder w'
  | [], w, w', h, e => by simp [exec] at e; exact e ▸ h
  | x :: xs, w, w', h, e => by
    simp only [exec, Option.bind_eq_some_iff] at e
    obtain ⟨d, h₁, h₂⟩ := e
    exact one_holder xs (step_keeps h h₁) h₂

theorem start_ok : OneHolder {} := by constructor <;> simp [Holds]

/-- After any history, including failed turns, no object is usable by two
actors, or usable by one while it waits in a mailbox. -/
theorem no_object_shared {xs : List Action} {w : World} (e : exec .atCommit {} xs = some w)
    {a : Actor} {o : Obj} (h : o ∈ (w.at_ a).live) :
    (∀ b, o ∈ (w.at_ b).live → b = a) ∧ ∀ b, o ∉ (w.at_ b).inbox :=
  have k := one_holder xs start_ok e
  ⟨fun b hb => k.holders b a o (.inl hb) (.inl h), fun b => k.notMailed a b o (.inl h)⟩

/-- After sending an object, the sender cannot use, drop or send it again in that turn. -/
theorem sent_object_unusable {xs : List Action} {w w' : World} (e : exec .atCommit {} xs = some w)
    {a b : Actor} {o : Obj} (s : step .atCommit w (.send a o b) = some w') :
    o ∉ (w'.at_ a).live ∧ step .atCommit w' (.drop a o) = none ∧
      ∀ c, step .atCommit w' (.send a o c) = none := by
  have gone : o ∉ (w'.at_ a).live := by
    simp only [step] at s
    split at s <;> try contradiction
    simp only [Option.some.injEq] at s; subst s
    simpa [set] using List.Nodup.not_mem_erase ((one_holder xs start_ok e).live a)
  exact ⟨gone, by simp [step, gone], fun c => by simp [step, gone]⟩

/-- Control: publish at the send itself, then fail. The rollback gives the
object back to the sender while the target already has it. -/
theorem control_immediate_publish :
    (exec .immediate {} [.alloc 0, .commit 0, .send 0 0 1, .fail 0, .receive 1]).map
      (fun w => ((w.at_ 0).live, (w.at_ 1).live)) = some ([0], [0]) := rfl

/-- The same history with publication at commit: only the sender has it, and
the target has nothing to receive. -/
theorem control_commit_publish :
    (exec .atCommit {} [.alloc 0, .commit 0, .send 0 0 1, .fail 0]).map
      (fun w => ((w.at_ 0).live, (w.at_ 1).inbox)) = some ([0], []) := rfl

end AttoActors.Ownership
