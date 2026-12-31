# CLI manifest and distribution v1

Baseline: the current launcher `zed-cli-manifest` example and component catalog. This document describes the accepted shape, not a replacement registry.

```toml
schema_version = "1"

[package]
name = "atto-build"
version = "0.1.0"
kind = "cli"
description = "AttoLang build command"
license = "MIT"

[package.repository]
vcs = "git"
url = "https://github.com/atto-lang/atto-cli"

[cli]
name = "atto-build"
```

## Validation

A reader MUST reject malformed TOML, duplicate keys and unknown fields at each level. The package and CLI tables and all illustrated fields are required, except that `schema_version` and `package.kind` are optional for compatibility with v1. If supplied, their values MUST be string "1" and "cli", respectively. New files SHOULD explicitly supply both. Package and CLI names are nonempty ASCII lowercase letters, digits, and hyphens, with a letter or digit first. Version MUST parse as SemVer. The existing projector requires `vcs = "git"` and an URL beginning with `https://github.com/atto-lang/`; this prefix check does not authenticate ownership or make the URL safe for arbitrary requests. Strengthening that check or admitting another owner requires a separately reviewed compatibility contract.

For file-based packaging, the basename MUST be `.atto.cli.toml`. A sibling `.atto.toml` or `.atto.pkg.toml` is ambiguous under the existing projector and MUST be rejected. This supersedes any informal suggestion that these three package-kind manifests may coexist in one packaging directory. The proposed MCP inventory is a distinct role and does not alter this rule.

## Projection

Zed projection produces a package with org = "atto-lang", preserves package name, version, description, license and repository, and maps the CLI name to `bin/<name>` on Unix or `bin/<name>.exe` on Windows. Bind the suffix to the selected release target; do not infer cross-compilation target from the build host. Unknown v1 fields MUST NOT be added silently. In particular, implementation paths, release readiness, permissions and registration data are not extra fields accepted by the current v1 projector.

## Distribution

The launcher catalog `atto.components.v1` binds exact launcher version and host target to component IDs, exact versions, archive/executable lengths and SHA-256, approved sources and required compiler/runtime IDs. A descriptor alone MUST NOT be accepted as release authorization. Only a reviewed catalog and the existing artifact-verification process can admit a managed release. Cache reuse and offline imports MUST preserve the same identity checks. A mismatch MUST stop the affected launch, not fall through to an unrelated binary.

See the launcher [component release contract](https://github.com/atto-lang/atto-cli/blob/7e09d18a458210896627ecb0efac2f2a845563e1/docs/COMPONENT_RELEASES.md) for the current catalog, packaging process and actual acceptance gates. This repository does not redefine archive formats, install algorithms or backend pinning.
