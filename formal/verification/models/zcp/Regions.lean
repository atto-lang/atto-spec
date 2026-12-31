import Mathlib
-- Proposed machine-checkable lemmas; NOT_EXECUTED.
namespace ZCP
def Contains (lo hi x : Nat) : Prop := lo ≤ x ∧ x < hi
theorem split_disjoint (lo mid hi x : Nat) :
    ¬ (Contains lo mid x ∧ Contains mid hi x) := by
  unfold Contains
  omega
theorem split_covers (lo mid hi x : Nat)
    (h₁ : lo ≤ mid) (h₂ : mid ≤ hi) :
    Contains lo hi x ↔ Contains lo mid x ∨ Contains mid hi x := by
  unfold Contains
  omega
end ZCP
