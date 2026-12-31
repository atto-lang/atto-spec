# atto-formal-models

Formal models of architecture graph properties, deployment impact closure, mixed-version rollouts, reconciliation and operation fencing. Reuse existing Atto Theater models before introducing new ones. Distinguish bounded checks, theorem proofs, implementation refinement and executed guest conformance.

## Integration

Normative language semantics: [atto-spec](https://github.com/atto-lang/atto-spec), including [Theater](https://github.com/atto-lang/atto-spec/blob/main/architecture/atto-theater-v1.md), [workspace deployment](https://github.com/atto-lang/atto-spec/blob/main/architecture/theater-workspace-deployment-v1.md) and [actor upgrades](https://github.com/atto-lang/atto-spec/blob/main/architecture/actor-deployment-api-v1.md). Follow [organization governance](https://github.com/atto-lang/.github/blob/main/AGENTS.md).

Status: initial repository scope only; no compiler, provider or production deployment support claimed.

## Integrated sources

The [solver inputs and expected results](../architecture-models/) use the existing [replay workflow](../../.github/workflows/architecture-proof-replay.yml). See the [rollout search](../../architecture/architecture-bounded-rollout-search-v1.md) and [deployment closure](../../architecture/architecture-deployment-closure-and-seams-v1.md) proofs.
