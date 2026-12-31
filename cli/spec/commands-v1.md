# Command ownership and migration v1

Inventory is grounded in the launcher baseline, not a promise of current operational parity. Command names, binary names, repository names and package IDs are distinct.

| Command | Existing route | Intended owning component |
|---|---|---|
| build | built-in and managed wrapper | atto-build.rs |
| run | built-in and managed wrapper | atto-run.rs |
| gen | managed or local extension | atto-gen.rs |
| check | built-in | atto-check.rs |
| test | external harness, legacy alias | atto-test.rs |
| deploy | launcher planning route | atto-deploy.rs |
| index | managed or local extension | atto-index.rs |
| coverage | managed or local extension | atto-coverage.rs |
| debugger | capture analysis extension | atto-debugger.rs |
| debug | separate proposed integration | atto-debugger.rs |
| env | separate proposed integration | atto-venv.rs |
| venv | proposed canonical virtual environment command | atto-venv.rs |
| borrow-check | built-in orchestration | atto-borrow-checker.rs |
| lsp | built-in | atto-lsp.rs |
| format | standalone formatter; legacy oresfmt/oreslang-format | atto-format.rs |
| replay | standalone saved-trace comparison | atto-replay.rs |
| doctor | launcher built-in; separate standalone probe | atto-doctor.rs (probe), atto-cli (launcher) |
| help, version, toolchain | launcher | atto-cli |

Intended names are migration targets, not confirmation that every repository has been renamed. Preserve `atto-env` and other existing compatibility names until a migration is qualified. Keep `atto test --fuzz` and `atto test --race` within the test command; availability must be demonstrated on each backend. Do not turn absent support into a successful no-op.

Extraction sequence: inventory current implementation and callers; extract reusable code without changing observable behavior; add direct and launcher-mediated contract fixtures; qualify the same inputs and supported backends; register an exact release only after acceptance; remove duplicate implementation only after migration and compatibility checks. Check/gen/build/run scaffolds do not replace existing operational implementations.

Planned proof, parity and semantic tooling remain proposals. Their verdicts MUST distinguish proved/verified, counterexample/failure, unsupported and inconclusive; no generic success for solver unknown or skipped guests. See the launcher roadmap for command-specific acceptance cases.

Build/run extraction wrappers may temporarily depend on an exact public launcher revision; they are not independent domain engines until dependency direction is reversed through a separately qualified extraction. Do not add a launcher dependency back to these wrappers while that cycle exists. The standalone doctor probe and launcher doctor command are not automatically equivalent. Keep replay's current saved-transcript comparison distinct from deterministic runtime capture and execution.

## Launcher catalog and dynamic installation

The launcher owns the complete command inventory and component route metadata. Its Rust command inventory must cover every actual top-level parser command, distinguish delegated executable names from repositories and planned components, and expose the built-in nested command tree. The component remains authoritative for its versioned subcommands and help; the launcher catalog must link to the exact released component's command documentation rather than silently freeze a stale parser copy. In particular, atto index delegates to atto-index, atto debug to atto-debug (distinct from offline atto-debugger), and atto test to atto-test. Preserve existing compatibility routes until qualified replacements are available. Format and replay follow the same canonical Rust component pattern. See [launcher catalog candidate](https://github.com/atto-lang/atto-cli/pull/42).

Install a trusted launcher through a qualified public Homebrew formula or verified release artifact. First invocation may install only catalog-admitted, exact-pinned components and declared dependencies; explicit toolchain install is equivalent. Curl downloads must use approved versioned HTTPS archives imported through the same verifying launcher, never arbitrary script execution. Missing packages, incorrect target or digest, and unverified release status must not silently become successful installation. No tap or release is implied by command metadata.
