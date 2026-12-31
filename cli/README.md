# Atto CLI Specification

Status: initial candidate v1. This is the specification for command-line tooling; language semantics remain in [atto-spec](https://github.com/atto-lang/atto-spec). The canonical launcher is [atto-cli](https://github.com/atto-lang/atto-cli). The corresponding shared Rust implementation is [atto-cli-core.rs](https://github.com/atto-lang/atto-cli-core.rs).

## Documents

- [Repository layout and ownership](spec/repository-layout-v1.md)
- [CLI manifest and distribution](spec/cli-manifest-v1.md)
- [Command routing and process contracts](spec/dispatch-v1.md)
- [Command inventory and extraction](spec/commands-v1.md)
- [Check verdicts and compiler adapters](spec/check-verdict-v1.md)
- [Qualification and conformance](spec/conformance-v1.md)
- [MCP manifest proposal](proposals/mcp-manifest-v0.md)

Requirements labeled MUST describe the candidate contract, not evidence of adoption. The manifest/projector and generic extension behavior are grounded in launcher commit [7e09d18](https://github.com/atto-lang/atto-cli/commit/7e09d18a458210896627ecb0efac2f2a845563e1). New conventions reflect the owner-requested layout. Unknown or unimplemented functionality remains explicit. Repository descriptions and manifests are not proof of release qualification.

Follow [organization governance](https://github.com/atto-lang/.github/blob/main/AGENTS.md).

## Candidate MCP inventory v1

[Manifest v1](spec/mcp-manifest-v1.md) and [JSON Schema](schema/mcp-manifest-v1.schema.json) standardize non-authorizing repository inventory. The older proposal is retained as historical context.
