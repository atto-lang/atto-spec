/-!
# Heap isolation on one flat memory

All heaps share one address space, as they do inside one process, and code may
use any address it likes, including guessed, stale and foreign ones. What keeps
actors apart is the check made on each access: the cell must belong to the
actor incarnation that is running (atto-spec chapter 27, runtime-enforced heap
access). The theorems need that check; without it, the controls at the end break
isolation.

Assumed, not proved: every load and store in real compiled code goes through
the check, and the running identity cannot be forged. Timing and address layout
are outside this model.
-/
namespace AttoActors.Heap

structure Owner where
  actor : Nat
  incarnation : Nat
  deriving DecidableEq

structure Cell where
  owner : Option Owner
  val : Nat

abbrev Mem := Nat → Cell

inductive Op where
  | load (addr : Nat)
  | store (addr val : Nat)

abbrev Guard := Owner → Cell → Bool

/-- The rule in the spec. -/
def ownerOnly : Guard := fun me cell => cell.owner == some me

/-- `none` is a refused access. -/
def act (g : Guard) (me : Owner) (mem : Mem) : Op → Mem × Option Nat
  | .load i => (mem, if g me (mem i) then some (mem i).val else none)
  | .store i v =>
    if g me (mem i) then (fun j => if j = i then { mem j with val := v } else mem j, some v)
    else (mem, none)

/-- Any code: it picks its next access from everything it has seen so far. -/
abbrev Prog := List (Option Nat) → Option Op

def run (g : Guard) (me : Owner) (p : Prog) : Nat → Mem → List (Option Nat) → Mem × List (Option Nat)
  | 0, mem, seen => (mem, seen)
  | n + 1, mem, seen =>
    match p seen with
    | none => (mem, seen)
    | some op => let r := act g me mem op; run g me p n r.1 (seen ++ [r.2])

/-- Whatever the code does, it changes no cell it does not own, and no owner. -/
theorem foreign_cells_unchanged (me : Owner) (p : Prog) :
    ∀ (n : Nat) (mem : Mem) (seen : List (Option Nat)) (i : Nat),
      ((run ownerOnly me p n mem seen).1 i).owner = (mem i).owner ∧
      ((mem i).owner ≠ some me → (run ownerOnly me p n mem seen).1 i = mem i)
  | 0, _, _, _ => ⟨rfl, fun _ => rfl⟩
  | n + 1, mem, seen, i => by
    simp only [run]
    split
    · exact ⟨rfl, fun _ => rfl⟩
    · rename_i op _
      have ih := foreign_cells_unchanged me p n (act ownerOnly me mem op).1
        (seen ++ [(act ownerOnly me mem op).2]) i
      have one : ((act ownerOnly me mem op).1 i).owner = (mem i).owner ∧
          ((mem i).owner ≠ some me → (act ownerOnly me mem op).1 i = mem i) := by
        cases op with
        | load j => exact ⟨rfl, fun _ => rfl⟩
        | store j v =>
          simp only [act, ownerOnly]
          split
          · rename_i hj
            by_cases hi : i = j
            · subst hi; simp at hj ⊢; simp [hj]
            · simp [hi]
          · exact ⟨rfl, fun _ => rfl⟩
      exact ⟨ih.1.trans one.1, fun h => (ih.2 (one.1 ▸ h)).trans (one.2 h)⟩

/-- The two memories look the same to `me`. -/
def SameFor (me : Owner) (m₁ m₂ : Mem) : Prop :=
  ∀ i, ((m₁ i).owner = some me ↔ (m₂ i).owner = some me) ∧
    ((m₁ i).owner = some me → (m₁ i).val = (m₂ i).val)

/-- Nothing in another heap can influence what the code sees or does. -/
theorem foreign_cells_invisible (me : Owner) (p : Prog) :
    ∀ (n : Nat) (m₁ m₂ : Mem) (seen : List (Option Nat)), SameFor me m₁ m₂ →
      (run ownerOnly me p n m₁ seen).2 = (run ownerOnly me p n m₂ seen).2 ∧
      SameFor me (run ownerOnly me p n m₁ seen).1 (run ownerOnly me p n m₂ seen).1
  | 0, _, _, _, h => ⟨rfl, h⟩
  | n + 1, m₁, m₂, seen, h => by
    simp only [run]
    split
    · exact ⟨rfl, h⟩
    · rename_i op _
      have one : (act ownerOnly me m₁ op).2 = (act ownerOnly me m₂ op).2 ∧
          SameFor me (act ownerOnly me m₁ op).1 (act ownerOnly me m₂ op).1 := by
        cases op with
        | load j =>
          refine ⟨?_, h⟩
          by_cases hj : (m₁ j).owner = some me
          · simp [act, ownerOnly, hj, (h j).1.mp hj, (h j).2 hj]
          · simp [act, ownerOnly, hj, mt (h j).1.mpr hj]
        | store j v =>
          by_cases hj : (m₁ j).owner = some me
          · have hj₂ := (h j).1.mp hj
            refine ⟨by simp [act, ownerOnly, hj, hj₂], fun i => ?_⟩
            by_cases hi : i = j
            · subst hi; simp [act, ownerOnly, hj, hj₂]
            · simpa [act, ownerOnly, hj, hj₂, hi] using h i
          · have hj₂ := mt (h j).1.mpr hj
            exact ⟨by simp [act, ownerOnly, hj, hj₂], by simpa [act, ownerOnly, hj, hj₂] using h⟩
      rw [one.1]
      exact foreign_cells_invisible me p n _ _ _ one.2

/-! ## Reusing memory -/

inductive Event where
  | turn (me : Owner) (p : Prog) (steps : Nat)
  /-- The runtime gives an unowned cell to an incarnation. -/
  | claim (o : Owner) (addr : Nat)
  /-- The incarnation ends: its cells are cleared and given back. -/
  | retire (o : Owner)

def apply (g : Guard) (scrub : Bool) (mem : Mem) : Event → Mem
  | .turn me p n => (run g me p n mem []).1
  | .claim o i => fun j => if j = i ∧ (mem j).owner = none then { mem j with owner := some o } else mem j
  | .retire o => fun j =>
    if (mem j).owner = some o then { owner := none, val := if scrub then 0 else (mem j).val } else mem j

def applyAll (g : Guard) (scrub : Bool) (mem : Mem) (es : List Event) : Mem :=
  es.foldl (apply g scrub) mem

def empty : Mem := fun _ => { owner := none, val := 0 }

/-- Free memory is always blank, so a new heap never shows an old one's data. -/
theorem free_memory_blank (es : List Event) (i : Nat)
    (h : (applyAll ownerOnly true empty es i).owner = none) :
    (applyAll ownerOnly true empty es i).val = 0 := by
  have : ∀ (es : List Event) (mem : Mem), (∀ i, (mem i).owner = none → (mem i).val = 0) →
      ∀ i, (applyAll ownerOnly true mem es i).owner = none →
        (applyAll ownerOnly true mem es i).val = 0 := by
    intro es
    induction es with
    | nil => intro mem hm; exact hm
    | cons e es ih =>
      intro mem hm
      refine ih _ (fun i hi => ?_)
      cases e with
      | turn me p n =>
        have f := foreign_cells_unchanged me p n mem [] i
        simp only [apply] at hi ⊢
        have ho := f.1 ▸ hi
        rw [f.2 (by simp [ho])]
        exact hm i ho
      | claim o j =>
        simp only [apply] at hi ⊢
        split at hi
        · simp at hi
        · rename_i hn; simp only [hn, ite_false]; exact hm i hi
      | retire o =>
        simp only [apply] at hi ⊢
        split at hi
        · rename_i hy; simp [hy]
        · rename_i hn; simp only [hn, ite_false]; exact hm i hi
  exact this es empty (fun _ _ => rfl) i h

/-- An incarnation that owns nothing reads nothing and changes nothing. After
`retire`, this covers every reference the old incarnation still holds. -/
theorem retired_incarnation_refused (o : Owner) (mem : Mem) (op : Op) :
    act ownerOnly o (apply ownerOnly true mem (.retire o)) op =
      (apply ownerOnly true mem (.retire o), none) := by
  have no : ∀ i, (apply ownerOnly true mem (.retire o) i).owner ≠ some o := by
    intro i; simp only [apply]; split <;> simp_all
  cases op <;> simp [act, ownerOnly, no]

/-! ## Controls: each weaker rule leaks -/

private def alice : Owner := ⟨0, 0⟩
private def alice' : Owner := ⟨0, 1⟩
private def bob : Owner := ⟨1, 0⟩
private def write7 : Prog := fun seen => if seen.isEmpty then some (.store 3 7) else none
private def read3 : Prog := fun seen => if seen.isEmpty then some (.load 3) else none

/-- Separate allocation with no check: Bob overwrites Alice. -/
theorem control_no_guard :
    (applyAll (fun _ _ => true) true empty [.claim alice 3, .turn bob write7 1] 3).val = 7 := rfl

/-- Checking the actor but not its incarnation: the old one reads the new heap. -/
theorem control_no_incarnation :
    (run (fun me c => (c.owner.map (·.actor)) == some me.actor) alice read3 1
      (applyAll ownerOnly true empty
        [.claim alice 3, .retire alice, .claim alice' 3, .turn alice' write7 1]) []).2
      = [some 7] := rfl

/-- Not clearing retired memory: Bob reads what Alice left. -/
theorem control_no_scrub :
    (run ownerOnly bob read3 1
      (applyAll ownerOnly false empty
        [.claim alice 3, .turn alice write7 1, .retire alice, .claim bob 3]) []).2
      = [some 7] := rfl

end AttoActors.Heap
