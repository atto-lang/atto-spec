# MCP inventory manifest v1 (candidate)

Root .atto.mcp.toml identifies an optional component interface. It does not install, discover executable paths, authorize tools, start processes, bind sockets or grant database access. Registration is an explicit reviewed client action, not a consequence of discovering a descriptor.

Reserved interface:

```toml
schema_version = "1"
status = "unimplemented"

[mcp]
name = "atto-format"
```

Experimental existing stdio interface:

```toml
schema_version = "1"
status = "experimental"

[mcp]
name = "atto-coverage"
transport = "stdio"
entrypoint = "atto-coverage"
args = ["mcp"]
required_arguments = ["database"]
```

Parse TOML strictly, reject duplicate and unknown fields, and validate against [the schema](../schema/mcp-manifest-v1.schema.json). Identifiers and executable names are bounded ASCII identifiers, not paths or shell fragments. Arguments are literal native argument elements; never interpolate them into a shell. Reject control characters. An unimplemented interface cannot declare an executable route. An experimental interface must declare stdio, entrypoint and args. required_arguments is an optional ordered list of operator-supplied positional argument names, not values or defaults. Existing draft descriptors without this field are incomplete inventories, not permission to launch. Coverage requires an explicit database path.

## Registration boundary

A registration consumer independently establishes package/release identity and executable resolution, checks client approval and tool-specific authority, obtains required arguments, and refuses missing data or unsupported transports. Never source project scripts, infer permissions, expose secrets in descriptors or automatically start a server on discovery. This initial v1 covers inventory only. Existing local MCP implementations retain their authorization and lifecycle contracts.

Conformance requires schema validation, positive and negative manifest cases, actual initialization, tool listing and tool operations, error framing and declared side-effect checks before promotion. A scaffold cannot claim operational MCP support.
