# Qualification and conformance v1

## Required acceptance evidence

A layout or manifest check is not an operation test. Every component claiming support MUST exercise its real executable directly and through the launcher with identical frozen inputs and relevant backend/target identity. Compare meaningful stdout/stderr contracts, exit outcome and declared side effects, not just --help. Negative cases include unknown flags, malformed requests, unavailable dependencies and unsupported backend features. Protocol tests MUST ensure diagnostic/progress messages do not corrupt stdout.

For manifest v1 test existing launcher descriptors, omitted legacy optional fields, invalid names and versions, duplicate/unknown keys, ambiguous package kinds, Unix and Windows projections. For generic routing cover every 2 × 3 × 2 recursion/override/catalog combination, local NotFound versus other errors, managed failure without fallback, native argument preservation and actual child exits. The shared core reference tests cover the pure decisions; subprocess, installer, platform and backend behavior require independent executed checks.

## Release qualification

Require exact source commit/tree, resolved toolchain and dependency identities, executed test steps and recorded outcomes. A zero-step, no-runner, skipped or queued job is NOT_EXECUTED, not a pass. When alternate authorized private runners are needed, retain exact tree provenance and preserve required source gates; no public exposure or credentials copied. Do not infer authorization from repository accessibility.

Run the existing release suite against clean caches, first use, offline reuse, corrupt artifacts, concurrent installation and the actual backend operations. A scaffold with help/version only cannot be qualified as its functional command. Do not label an unsupported backend as passing.

## Evidence classes

| Class | What it establishes |
|---|---|
| Layout inspection | Required paths and metadata shape |
| Host contract test | Behavior of the tested library/reference |
| End-to-end CLI | Executed command behavior on the selected environment |
| Backend parity | Equivalent declared outcomes on the tested actual backends |
| Formal evidence | Stated property under explicit model assumptions, with tool result |

These classes do not substitute for each other. Record scope and missing evidence. A future conformance repository SHOULD pin both spec revision and component commits, and use versioned positive/negative fixtures.

## Check-specific evidence

Use [check verdicts](check-verdict-v1.md) and qualify the actual compiler adapter with an accepted fixture, a demonstrated source rejection, and missing or abnormal backend evidence. A valid source plus a rejected unsupported profile is not a source-rejection parity result. A check transport is not execution of a compiled guest.

## Full interface layout profile

The companion layout gate checks repository paths, Cargo manifest shape, canonical CLI target, strict inventory fields, and absence of flat CLI source paths. Tests cover missing paths, empty manifests, mismatched binary names, unknown metadata keys and executable declarations for reserved interfaces. It takes an explicit local checkout and does not discover or execute components. An interface inventory pass is not an operation test.

For build, run, gen and test, use the public launcher candidate [shared command gate](https://github.com/atto-lang/atto-cli/pull/67) to exercise existing command regression suites and managed clean-cache fixtures. This host/fixture evidence must remain distinct from real component release and backend guest execution. The expanded diagnostic matrix [candidate](https://github.com/atto-lang/atto-cli-conformance/pull/2) requires all selected backend jobs; a compiler build failure is not a passed diagnostic case or an unsupported profile.

The full-profile gate is implemented in Rust in conformance #3. Command catalog tests must verify actual parser membership, executable mapping and literal argument forwarding, including --help, --, empty and space-containing arguments. Independently qualify managed installation, explicit override failure, missing component and actual child status; fixture process evidence remains distinct from a real release or backend operation. The launcher command catalog candidate #42 and Python doctor retirement #69 require exact-head qualification before adoption.

## Mandatory Rust-only CLI qualification

This gate applies to the canonical launcher, every official user-facing command and subcommand, standalone component binaries, compatibility aliases, installers and every shipped helper required to perform those operations. A Rust entrypoint that delegates its actual CLI implementation to Python (including embedded interpreters, Python extensions that require the interpreter, shell-mediated Python, pip/pipx/uv execution of Python CLI packages or a required virtual environment) is nonconforming. An optional user-selected workload written in Python is not an Atto CLI implementation. Do not remove historical prototypes until equivalent Rust behavior has been qualified; do not ship them as fallback routes.

For each supported release target, require both:

1. Source and packaging inspection tied to the exact commit/tree and release artifact: identify the Cargo binary target, CLI implementation and required helper closure; inspect distribution recipes, entrypoints, interpreter dependencies and dispatch/fallback paths. Do not infer compliance from a .rs filename, Cargo manifest, binary header or language statistic.
2. Run real direct and launcher-mediated operations in a clean environment without Python/pip/pipx/uv or preinstalled CLI components. Exercise first installation, cached/offline operation, aliases, success and meaningful failures with exact release artifacts; record process dependency evidence, stdout/stderr, exit status and expected effects. A deliberately Python-dependent fixture must fail the qualification gate even when its outer launcher is Rust. A Rust-only positive fixture must pass. Missing evidence, a scaffold, or an unexercised supported route is NOT_EXECUTED, never a pass. Report unsupported operations explicitly.

Maintain coverage for build, deploy, run, debug, debugger, index, profile, coverage, check, test, gen, format, lsp, doctor, env, venv, replay, borrow-check, toolchain and every additional catalog entry. Preserve command names and existing aliases. Inspect both backend-neutral CLI behavior and separately declared backend operation evidence. This is a release requirement, not a claim of implementation or an authorization to relax any broader organization-wide Rust tooling policy.
