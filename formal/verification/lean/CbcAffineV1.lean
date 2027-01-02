/- Restricted single-resource transition calculus. No heap, CFG, aliasing,
   concurrency or compiler-refinement theorem. Run lean lean/CbcAffineV1.lean. -/
namespace CbcAffineV1
inductive State where
  | owned | borrowed | consumed
  deriving DecidableEq, Repr

inductive Op where
  | borrow | release | consume
  deriving DecidableEq, Repr

def step : State → Op → Option State
  | .owned, .borrow => some .borrowed
  | .borrowed, .release => some .owned
  | .owned, .consume => some .consumed
  | _, _ => none

theorem consumed_terminal (op : Op) : step .consumed op = none := by
  cases op <;> rfl

theorem borrowed_cannot_consume : step .borrowed .consume = none := rfl

theorem consume_requires_owned (s : State) (t : State)
    (h : step s .consume = some t) : s = .owned := by
  cases s <;> simp [step] at h ⊢

def run : State → List Op → Option State
  | s, [] => some s
  | s, op :: rest => (step s op).bind (fun t => run t rest)

theorem no_restart (op : Op) (rest : List Op) :
    run .consumed (op :: rest) = none := by
  cases op <;> rfl

example : run .owned [.borrow, .release, .consume] = some .consumed := rfl
example : run .owned [.borrow, .consume] = none := rfl
example : run .owned [.consume, .consume] = none := rfl
example : run .owned [.consume, .borrow] = none := rfl
end CbcAffineV1
