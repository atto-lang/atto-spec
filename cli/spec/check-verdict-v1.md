# Check verdicts and compiler adapters v1

Baseline: [launcher check](https://github.com/atto-lang/atto-cli/blob/7e09d18a458210896627ecb0efac2f2a845563e1/crates/oreslang-cli/src/main.rs). Executable shared contract: [atto-cli-core.rs #2](https://github.com/atto-lang/atto-cli-core.rs/pull/2), exact candidate 1860f6c5d8b0cd519ad70a78248b7ee7db884447. Its host tests passed stable debug/release and Rust 1.78.0. Shared-library dependency integration is not yet complete. [Launcher PR #64](https://github.com/atto-lang/atto-cli/pull/64) independently fixes synthetic error provenance: empty or unrecognized exit-1 output now produces NoVerdict instead of false source rejection. Its 11 launcher check, 6 compiler-client and 5 LSP tests passed on exact candidate 13ea7e9af7d3b4ab79d1904ae2ff294cc0664a89.

## Normalized launcher observations

| Observed status | Recognized backend error diagnostic present | Verdict | Launcher exit |
|---|---|---|---|
| 0 | no | Accepted | 0 |
| 0 | yes | Rejected | 1 |
| 1 | yes | Rejected | 1 |
| 1 | no | NoVerdict | 2 |
| other or absent | either | NoVerdict | 2 |

An adapter must preserve raw process evidence and authenticate its input/protocol before applying a backend-specific mapping. A child exit 2 must not be silently rewritten into a successful source check or a portable semantic rejection. A spawn failure, unsupported profile, unavailable backend, abnormal termination or unrecognized diagnostic yields NoVerdict. A normalized NoVerdict is not proof of invalid source. Emit the existing launcher diagnostic identifier ATTO-E-BACKEND-NO-VERDICT where applicable. This table is for the check adapter, not a generic exit convention for all commands.

The command requires at least one file. For a nonempty batch, combine outcomes by maximum under Accepted < Rejected < NoVerdict. Combination is commutative, associative, idempotent, has Accepted as identity and NoVerdict as absorbing element. An empty batch is invalid and must not produce Accepted. The implementation exhaustively checks all nine pairs and 27 triples. Thus ordering/grouping cannot mask any missing verdict.

## Backend distinctions

Do not conflate a restricted lexical/AST checker with a full type checker. Both JS and Forge expose a restricted `--diagnostic-format=jsonl --check` transport for the closed scalar unresolved-name profile. Forge's legacy plain `forge_scalar --check` is distinct: it can report exit 2 for rejection or unsupported input, and must not be treated as a portable semantic rejection. In the qualified JSONL profile, exit 0 means accepted, exit 1 carries a recognized unresolved-name diagnostic, and exit 2 is no verdict (including unsupported profile and unavailable input). The existing launcher must explicitly negotiate this profile before relying on its structured records; direct backend transport evidence does not establish launcher integration.

References: [Forge JSONL implementation](https://github.com/atto-lang/atto-source.forge/blob/92e14cb0d3be4b68f1a054df50cd204223884b50/tools/forge_scalar.cpp); [JS transport at 475778d](https://github.com/atto-lang/atto-source.js/blob/475778d7555cdc4bc0f1980f798ecae26dbbbea7/bin/oreslang-jsc.mjs); [Forge scope at 92e14cb](https://github.com/atto-lang/atto-source.forge/blob/92e14cb0d3be4b68f1a054df50cd204223884b50/README.md).

The Wasm and Wasmtime repositories are execution hosts for compiler-produced artifacts; do not count them as independent source compilers solely from their names. Record compiler and host identity separately. Portable CLI conformance must pin each actual compiler profile, exercise positive and negative source cases and a no-verdict transport case, and report unsupported or not executed without promoting them to pass. Language-level semantic parity belongs to the existing platform conformance suites.

## Executed profile evidence

[CLI conformance PR #1](https://github.com/atto-lang/atto-cli-conformance/pull/1) was qualified on exact source 4ce1e231f2d942f6f2f718025216b4a16e0384a0 in [run 49144313022](https://github.com/memebank/atto-ci/actions/runs/49144313022). The actual JS and Forge source trees were verified, the Forge scalar binary built, and five cases per backend executed: accepted scalar, unresolved name, UTF-8 comment byte offset, unsupported expression profile and missing source. The unresolved JSON records were equal, including subject and primary byte span; both transports left stdout empty. This is two-backend CLI diagnostic transport parity only, not full-language or guest execution parity. Other backend profiles remain unqualified by this suite.
