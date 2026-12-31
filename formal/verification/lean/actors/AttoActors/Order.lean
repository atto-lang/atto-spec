/-!
# An order as a state machine

Moved from `atto-platform-conformance`, where it was a prototype. The message
history theorems are new: the earlier file showed only that `delivered` comes
from `shipped` in one step, not that an unpaid order can never ship.
-/
namespace AttoActors.Order

inductive State where
  | created | paid | shipped | delivered | cancelled
  deriving DecidableEq, Repr

inductive Msg where
  | pay | ship | deliver | cancel | refund
  deriving DecidableEq, Repr

def step : State → Msg → State
  | .created, .pay => .paid
  | .created, .cancel => .cancelled
  | .paid, .ship => .shipped
  | .paid, .refund => .cancelled
  | .shipped, .deliver => .delivered
  | s, _ => s

def run (s : State) (ms : List Msg) : State := ms.foldl step s

theorem cancelled_is_final (ms : List Msg) : run .cancelled ms = .cancelled := by
  induction ms with
  | nil => rfl
  | cons m ms ih => cases m <;> exact ih

theorem delivered_is_final (ms : List Msg) : run .delivered ms = .delivered := by
  induction ms with
  | nil => rfl
  | cons m ms ih => cases m <;> exact ih

/-- What each state says about the messages so far. -/
private def Needs : State → List Msg → Prop
  | .created, _ | .cancelled, _ => True
  | .paid, h => .pay ∈ h
  | .shipped, h => .pay ∈ h ∧ .ship ∈ h
  | .delivered, h => .pay ∈ h ∧ .ship ∈ h ∧ .deliver ∈ h

private theorem needs_step (s : State) (h : List Msg) (m : Msg) (k : Needs s h) :
    Needs (step s m) (h ++ [m]) := by
  cases s <;> cases m <;> simp_all [Needs, step]

private theorem needs_run : ∀ (ms h : List Msg) (s : State), Needs s h → Needs (run s ms) (h ++ ms)
  | [], h, s, k => by simpa [run] using k
  | m :: ms, h, s, k => by
    have := needs_run ms (h ++ [m]) (step s m) (needs_step s h m k)
    simpa [run] using this

/-- Whatever messages arrive, in any order: no payment, no shipment. -/
theorem shipped_was_paid (ms : List Msg) (h : run .created ms = .shipped) : .pay ∈ ms := by
  have := needs_run ms [] .created trivial
  rw [h] at this; simpa using this.1

theorem delivered_was_paid_and_shipped (ms : List Msg) (h : run .created ms = .delivered) :
    .pay ∈ ms ∧ .ship ∈ ms := by
  have := needs_run ms [] .created trivial
  rw [h] at this; simpa using ⟨this.1, this.2.1⟩

/-- Control: one extra arrow lets an unpaid order ship. -/
theorem control_ship_unpaid :
    let bad := fun s m => if s = .created ∧ m = .ship then .shipped else step s m
    [Msg.ship].foldl bad .created = .shipped := rfl

end AttoActors.Order
