import Lean
import AttoActors.Rules
import AttoActors.Suspension
import AttoActors.Independence
import AttoActors.Delivery
import AttoActors.Heap
import AttoActors.Ownership
import AttoActors.Examples
import AttoActors.Order
import AttoActors.Supervision
/-! Fails the build if any theorem here rests on `sorry`, `native_decide` or an
axiom outside Lean's usual three. -/
open Lean Elab Command

run_cmd do
  let env ← getEnv
  let allowed := [``propext, ``Classical.choice, ``Quot.sound]
  let mut checked : Nat := 0
  let mut names : Array Name := #[]
  for (modName, data) in env.header.moduleNames.zip env.header.moduleData do
    if (`AttoActors).isPrefixOf modName then names := names ++ data.constNames
  for name in names do
    match env.find? name with
    | some (.axiomInfo _) => throwError "axiom declared: {name}"
    | some (.thmInfo _) =>
      checked := checked + 1
      for a in ← liftCoreM (collectAxioms name) do
        unless allowed.contains a do throwError "{name} depends on {a}"
    | _ => pure ()
  if checked < 40 then throwError "only {checked} theorems found"
  logInfo m!"{checked} theorems (including generated ones), standard axioms only"
