# Decision 2026-12-31: `T: Sendable` lets generic code start tasks

**Status:** Accepted by the language owner on 2026-12-31. Support is recorded
per backend below.

## Rule

A function type parameter may be written `T: Sendable`. Every call proves that
the concrete type is safe to hand to a task. Inside the function, `T` may then
be captured by a task and returned from one.

The full rule is in
[generic callables](../language/generic-callables-v1.md#the-sendable-bound-owner-decision-2026-12-31).

## Why

`std.async` operations such as `all_settled` have to start tasks for any element
type. Without a bound, a generic function could not do that, so those operations
could only be written inside each compiler. With it, they can be ordinary
`.atto` code shared by every backend.

## Alternatives not taken

- **Accept unbounded `T` and check each use of the function.** A caller would
  see errors from inside a library body it did not write.
- **Let classes declare that they are sendable.** A wrong declaration would be a
  data race. `Sendable` stays a compiler proof.

## Support

| Backend | State |
| --- | --- |
| Java | Merged ([atto-source.java#4178](https://github.com/atto-lang/atto-source.java/pull/4178)) |
| Graal | Merged ([atto-source.graal#45](https://github.com/atto-lang/atto-source.graal/pull/45)) |
| LLVM, Cranelift, Rust, .NET | Not started |
