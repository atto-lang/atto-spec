# Repository layout and ownership v1

## Naming

- The launcher repository MUST remain `atto-cli`.
- Rust component repositories use `atto-<domain>.rs`, not `*.cli.rs`.
- The CLI interface is part of the component's repository. A pure library such as `atto-cli-core.rs` need not have a CLI or CLI descriptor.
- Atto Stack is independently owned by the `atto-stack` organization; this standard does not rename it.
- Compiler backends keep their existing `atto-source.*` naming.

## Rust component layout

```text
atto-<domain>.rs/
├── src/
│   └── lib.rs
├── cli/
│   ├── Cargo.toml
│   └── src/
│       └── main.rs
├── mcp/
├── agent/
├── web/
├── proto/
├── formal/
├── tests/
├── .atto.cli.toml
├── .atto.mcp.toml
└── Cargo.toml
```

A component providing a CLI MUST have `cli/Cargo.toml`, `cli/src/main.rs`, and a root `.atto.cli.toml`. Additional binaries MAY use `cli/src/bin/`. The flat `cli/main.rs` and `cli/src/Cargo.toml` layouts are invalid for the standard CLI crate. The root manifest describes the shared library/workspace; a pure CLI without reusable code MAY use a virtual workspace. A compatibility root binary target MAY refer to the same CLI source during migration; it MUST NOT duplicate the implementation. A normal workspace is preferred; separate workspaces require an explicit compatibility reason and CI for both build paths.

Other interface directories are optional for a generic component, but when requested they SHOULD contain real implementation or an explicit reserved-boundary README. Empty placeholders MUST NOT claim feature support. MCP metadata is draft until its separate schema is approved. A root `.atto.cli.toml` is packaging metadata, not a release registration.

Core domain behavior belongs in the shared library; CLI, web, MCP and agent interfaces reuse it where applicable. A layout migration preserves existing commands, flags, stdio, outputs, exit behavior, tests, dependency pins and executable names unless a separately reviewed compatibility change is intended. The launcher owns dispatch and provisioning; the component owns its domain parser and operation. Compiler-specific facts and runtime enforcement remain in the owning backend.

## Mechanical layout gate

For the full interface layout profile requested by the owner, the required directories are src, cli, mcp, agent, web, proto, formal and tests. A reserved directory must contain a README and must not claim an implementation. A CLI-only root virtual workspace may reserve src instead of inventing a library. A compatibility root package must point each retained executable to the canonical CLI entrypoint or alias under cli/src; do not keep src/main.rs as a second implementation. Legacy library paths are migration candidates, not proof of a valid standardized full profile.

The descriptor's cli.name must match a standalone Cargo binary target whose path is cli/src/main.rs or an entry under cli/src/bin. The root Cargo manifest must be nonempty and declare a package or a workspace; the CLI Cargo manifest must declare a package and a usable binary target. Full-profile components must supply root .atto.mcp.toml as reserved or experimental inventory, with its separate schema and registration policy. For source-only extraction candidates, unresolved Cargo dependencies or reserved interfaces remain visibly unqualified.

Run the companion layout gate in [atto-cli-conformance](https://github.com/atto-lang/atto-cli-conformance/pull/3) against an explicitly selected checkout. Layout checks are structural only; Cargo acceptance, manifest SemVer and release identity, behavior, interface authorization and real guest execution have distinct gates. A layout pass cannot admit a release.

## Rust executable rule

The canonical launcher and all official user-facing CLI component executables MUST be implemented in Rust. Python, shell and JavaScript are allowed as build/test/CI tooling, not as the user-facing implementation or a required interpreter for a shipped Rust CLI. Retire historical executable prototypes after preserving their real behavioral contracts. The companion full-profile layout validator is also Rust: cargo run --locked --bin atto-cli-layout -- COMPONENT_CHECKOUT, not a Python CLI.
