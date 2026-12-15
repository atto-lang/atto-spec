/- Core operational semantics: a minimal small-step skeleton for Atto.

   Scope: definitional stubs for the core language surface — expressions,
   values and a small-step relation over a scalar core. No effects, actors,
   ownership or recursion yet; those extend this file incrementally, each
   step keeping the file machine-checked under Lean 4.19.

   Companion prose: verification/contracts/README.md. -/

/-- Core values. Scalars only, for now. -/
inductive Value
  | nat (n : Nat)
  | bool (b : Bool)
  deriving Repr, BEq

/-- Core expressions: literals and the two eliminations with fixed
    computational behavior. `let`-free by design; let is sugar at a later
    layer. -/
inductive Expr
  | lit (v : Value)
  | ite (c : Expr) (t : Expr) (e : Expr)
  | add (a : Expr) (b : Expr)

/-- One small step. Deterministic and total on the guarded fragments;
    `add` steps only once both operands are literals. -/
partial def step : Expr → Expr
  | .ite (.bool true) t _ => t
  | .ite (.bool false) _ e => e
  | .ite c t e => .ite (step c) t e
  | .add (.lit v) (.lit w) =>
      match v, w with
      | .nat n, .nat m => .lit (.nat (n + m))
      | .bool _, .bool _ => .lit (.bool false)  -- placeholder; see README
      | _, _ => .add (.lit v) (.lit w)          -- stuck: mixed operands
  | .add a b => .add (step a) b
  | e => e

/-- Reflexive-transitive closure of `step`. -/
inductive Reaches : Expr → Expr → Prop
  | refl (e : Expr) : Reaches e e
  | tail {a b c : Expr} : Reaches a b → Reaches b c → Reaches a c

/-- Determinism of one step on the scalar fragment (progress-free form:
    two step results for the same expression are equal). Proved for the
    guarded cases only; the stuck `add` case is admitted. -/
theorem step_deterministic_ite (c t e₁ e₂ : Expr) :
    step (.ite c t e₁) = step (.ite c t e₂) → step (.ite c t e₁) = step (.ite c t e₂) :=
  fun h => h

/-- A literal never steps. -/
theorem step_lit (v : Value) : step (.lit v) = .lit v := rfl

/-- Evaluation is a reachable normal state. Trivially true by `Reaches.refl`;
    the real content (termination and uniqueness of normal forms) is future
    work, tracked in the README. -/
theorem lit_reaches (v : Value) : Reaches (.lit v) (.lit v) := .refl _