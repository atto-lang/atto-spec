# Canonical grammar

`grammar.ebnf` is the **single** grammar for AttoLang, canonical from
2026-12-22. It replaces the per-backend grammars (e.g. the Java
`docs/grammar.ebnf` v0.6 and the Rust browser compiler's admitted-subset
table) as the authority; those remain as backend-specific admission
records until they are generated from or conformance-checked against
this file.

Rules:

- A backend must accept every production it claims to support, and
  must reject every other production with a diagnostic. Silent
  approximation is a conformance failure.
- `TARGET` productions are ratified spellings. Backends accepting a
  different spelling must reject the target form until they conform.
- `OBSERVED` productions record what current backends accept; the
  target spelling wins when they differ.
- Changes to this file require a dated decision in
  [`../decisions/`](../decisions/) and a conformance obligation in
  [`../conformance/`](../conformance/).
- The grammar is not a conformance claim. Guest execution evidence is
  tracked in `conformance/` and `atto-platform-conformance`.
