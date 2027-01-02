# Decision 2026-12-31: a worker function may capture copyable values only

**Status:** Accepted by the language owner on 2026-12-31. Support is recorded
per backend below.

## Rule

A parameter of type `Sendable<fnc(T) -> U>` takes a function that several tasks may
call at once. It accepts a declared function, or a lambda that captures only
copyable, task-safe values. Class objects are refused, such as an HTTP client,
even when the lambda only reads them.

The full rule is in
[generic callables](../language/generic-callables-v1.md#sendable-functions-owner-decision-2026-12-31).

## Why

`map_limit` runs one worker in several tasks. Two tasks that share a class object
could change it at the same time. Copies cannot be shared by accident, and the
compiler can check the rule where the lambda is written.

With this type, `map_limit` and `parallel_limit` are ordinary `.atto` code in
`std/future`, shared by every backend.

## Consequences

- `|string url| -> client.fetch(url)` was listed as a valid worker. It is now
  refused. The worker creates its own client, or calls a function that does.
- Two cancellation rules are written down, because library code depends on them.
  Cancelling a task cancels the children of its open `task scope`. It also cancels
  a `task { }` that an awaited call started and returned.

## Alternatives not taken

- **Allow read-only class objects.** A class can hold state that changes behind a
  read-only view, so the compiler would need a deep immutability proof first.
- **Accept any function value.** Its captures are not part of its type, so the
  compiler could not reject an unsafe one.

## Support

| Backend | State |
| --- | --- |
| Java | Merged ([atto-source.java#4195](https://github.com/atto-lang/atto-source.java/pull/4195)) |
| Graal | Merged ([atto-source.graal#53](https://github.com/atto-lang/atto-source.graal/pull/53)) |
| LLVM, Cranelift, Rust, .NET | Not started |
