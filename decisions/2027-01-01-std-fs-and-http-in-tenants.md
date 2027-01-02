# Decision 2027-01-01 — `std.fs` and `std.http` work inside a TenantVM

**Status:** Normative from 2027-01-01, not implemented. The language owner was asked
S-79, whether `std.fs` and `std.http` should work inside a tenant, and agreed with the
recommendation. The details below were chosen to complete the answer, and the owner can
change them. Resolves S-79.

## Rule

A program uses [`std.fs` and `std.http`](../language/hosted-async-http-fs-v1.md) inside
a [TenantVM](../spec/tenant-vm-terminology.md) as it does outside. The same source runs
in both places.

```atto
val text = await fs.read_text(path);
```

## Why

Without this rule, a program has to be written for a tenant or for a normal process,
because inside a tenant it would have to send the host's messages itself.

## Details

- Inside a TenantVM these functions compile to messages to an actor that the host runs,
  as in [host services for a TenantVM](../proposals/tenant-host-services-v1.md). Those
  messages are still a proposal. A program may also send them itself.
- The import gives no permission. Nothing is reachable unless the host grants it, by
  [host permissions v1](../language/host-permissions-v1.md). A call without the
  permission gives the `permission_denied` error of its module. It does not trap.
- While the actor waits for an answer, it does not hold a thread of the host. The rules
  for state around an `await` are those of
  [chapter 18](../spec/18-runtime-guarantees.md#commit).
- Until a compiler can do this, it refuses `std.fs` and `std.http` in a program for a
  TenantVM, and names the module. It must not build a function that does nothing.

## Conformance obligations

- One program that reads and writes a file, and one that calls a web server, gives the
  same output inside a TenantVM and outside.
- The same program without the permission gets `permission_denied` in both places.
- Another actor of the tenant goes on while one waits for an answer.

Host-only models are not guest evidence. This decision does not allow any backend to
run untrusted code.
