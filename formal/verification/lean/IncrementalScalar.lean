-- Pure integer specification. Run lean lean/IncrementalScalar.lean
-- AI attribution OpenAI Codex. No claim about lowering or machine overflow.
import Std

namespace IncrementalScalar

def side (base left right : Int) : Nat :=
  if left = right then 1 else if right = base then 1 else
  if left = base then 2 else 0

theorem conflict (b l r : Int) :
    side b l r = 0 ↔ l ≠ r ∧ r ≠ b ∧ l ≠ b := by
  unfold side
  by_cases h : l = r <;> by_cases k : r = b <;> by_cases j : l = b <;> simp_all

theorem sameEdit (b x : Int) : side b x x = 1 := by
  simp [side]

theorem joinUpdate (a b da db : Int) :
    a * b + (da * b + a * db + da * db) = (a + da) * (b + db) := by
  simp only [Int.add_mul, Int.mul_add]
  ac_rfl

theorem weightedUpdate (rest price weight change : Int) :
    rest + price * weight + price * change =
      rest + price * (weight + change) := by
  rw [Int.mul_add, Int.add_assoc]

theorem safeSumStep (total term : Int)
    (ht : -1000000000 ≤ total ∧ total ≤ 1000000000)
    (hp : -1000000000 ≤ term ∧ term ≤ 1000000000) :
    -2147483648 ≤ total + term ∧ total + term ≤ 2147483647 := by
  omega

end IncrementalScalar
