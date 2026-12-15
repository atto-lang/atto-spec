# Lean 4 contracts

Machine-checked artifacts for core Atto semantics, built by the `lean` job in
`.github/workflows/contract-verification.yml` (toolchain `leanprover/lean4:v4.19.0`).

## Files

- `Refinement.lean` — bounded finite-contract refinement: sets as predicates,
  `Refines` with effects/authority/budget/domain, reflexivity and transitivity
  proved. No claim about arbitrary program semantics or termination.
- `Core.lean` — small-step operational semantics stub for the scalar core:
  `Value`, `Expr`, a deterministic `step` relation and its reflexive-transitive
  closure. Definitional skeleton; proofs are deliberately minimal and honest
  about what is open.

## Semantics roadmap (core claims, in order)

1. **Operational semantics** (`Core.lean`): deterministic step on the scalar
   fragment; stuck states named; `ite`/`add` evaluation reaches normal forms.
   Open: total (not partial) step, uniqueness of normal forms.
2. **Typing** (future `Typing.lean`): canonical types and effect sets per
   [ir-invariants](../../verification/ir-invariants-v1.md); preservation and
   progress for the typed core (obligation F-TYPE-OWN in
   [specification-refinement-obligations](../../formal/specification-refinement-obligations-v1.md)).
3. **Ownership** (future): move/loan judgments mirroring ownership MIR;
   exactly-once disposition on every exit.
4. **Refinement to contracts**: connect `Core.lean` evaluation to
   `Refinement.lean` contract admission for the bounded fragment.

Each step lands as its own file plus a CI build line; nothing here is proved
beyond what the checked files state.