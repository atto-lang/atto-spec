# MCP inventory proposal (not normative)

Existing projects have experimental root `.atto.mcp.toml` files. This is an inventory convention only, not a registered MCP server, installer, authentication or authorization mechanism.

```toml
schema_version = "1"
status = "unimplemented"

[mcp]
name = "atto-example"
```

An experimental existing stdio implementation may additionally declare `transport = "stdio"`, `entrypoint` and `args`. These keys describe the existing launch route, not permission to execute it. A reserved interface MUST remain explicit and MUST NOT be auto-discovered or launched as an operational server. Do not put secrets in descriptors. MCP operations must use the existing component core, and release qualification must check initialization, tool schemas, output framing, errors and side effects. Any tool authorization, transport, protocol version and compatibility rules require a separate reviewed specification before registration.
