# Decision 2026-12-31: `Future.settle` reports how one Future ended

**Status:** Accepted by the language owner on 2026-12-31. Support is recorded
per backend below.

## Rule

`Future.settle(f)` gives `Future<Result<T, Error>>`: `Ok(value)`, `Err(error)` or
`Err(#cancelled)`. A panic is never turned into a value. The full rule is in
[std.async Future composition](../language/std-async-composition-v1.md#settle).

A Future made with `map` or `flat_map` ends cancelled when the Future it waited
for was cancelled. This is a consequence, recorded in the
[same contract](../language/std-async-composition-v1.md#chained-futures).

## Why

`trap` deliberately does not catch cancellation, so `.atto` code had no way to
see that an input was cancelled. That kept `all_settled` and `any` inside
each compiler. With one small primitive, both are shared library code.

## Alternatives not taken

- **Let `trap await f` catch the cancellation of `f`.** It would change `trap`
  everywhere, and chapter 07 says that cancellation bypasses it.
- **Keep `all_settled` as the primitive.** It is a whole algorithm for each
  backend to write, where `settle` is one observation.

## Support

| Backend | State |
| --- | --- |
| Java | Merged ([atto-source.java#4189](https://github.com/atto-lang/atto-source.java/pull/4189)) |
| Graal | Merged ([atto-source.graal#52](https://github.com/atto-lang/atto-source.graal/pull/52)) |
| LLVM, Cranelift, Rust, .NET | Not started |
