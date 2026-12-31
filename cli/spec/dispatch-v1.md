# Generic extension dispatch v1

Scope: generic launcher extensions at the recorded baseline. Built-ins, compiler launch, test legacy aliases, and individual command verdicts have separate contracts.

## Selection

| Recursion marker | Override | Managed entry | Decision |
|---|---|---|---|
| present | any | any | reject |
| absent | empty | any | reject |
| absent | configured | any | explicit |
| absent | absent | present | managed |
| absent | absent | absent | local |

The explicit override is an operator-selected executable and is not equivalent to a verified managed package. A configured empty override is an error, not absence. Managed admission failure is terminal; never silently substitute a local executable. Unmanaged lookup tries the sibling executable and then PATH; only a spawn NotFound permits trying the next local candidate. Other failures and a started child's nonzero outcome terminate selection. The generic extension's active marker prevents recursive dispatch; this is a process convention, not a sandbox.

## Process and output

The launcher MUST forward native OS argument values without converting to a shell command or reinterpreting component-specific flags. The component owns help, version and operation parsing. Preserve stdio for protocol consumers (notably MCP and LSP), and keep launcher provisioning messages on stderr. In structured output modes stdout is reserved for the declared response stream; failures MUST NOT masquerade as successful structured results.

Generic extension return normalization: actual exit 0 maps to 0; nonzero reported exit codes clamp to 1..255; absence of a normal exit code maps to 2. Dispatch failures map to 2. These conventions are not a global compiler/test result enumeration; command-specific meanings MUST be documented and preserved.

A dry-run, planning, check, diagnostic or read-only operation MUST NOT imply a mutating action. Tool activation does not grant guest permissions. Existing guest permission enforcement and flags remain in the owning compiler/runtime; this spec does not provide a new permission model.
