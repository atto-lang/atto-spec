# Decision 2027-01-01: std.async is written once, in atto-common-source

**Status:** Accepted by the language owner on 2027-01-01. Rule 1 is the owner's
ruling. Rules 2 to 5 are its consequences.

## Rule

```atto
import module future from std.future;

val pages = await future.map_limit(urls, 4, fetch);
val outcomes = await future.all_settled([a, b]);
val one = await Future.settle(a);              // a primitive, no import
```

1. The std.async library is `.atto` code in
   [atto-common-source](https://github.com/atto-lang/atto-common-source). A
   compiler does not reimplement it.
2. A compiler supplies only the primitives that the library is built on. For
   Futures these are `task`, `task scope`, channels, `defer`, `Future.all`,
   `Future.race`, `Future.first`, `Future.settle`, `map`, `flat_map`, `on_success`
   and the `Sendable` checks.
3. `all_settled`, `any`, `map_limit` and `parallel_limit` are functions of the module
   `atto.std/future`. A program imports the module and calls `future.any(fs)`.
   `Future.any(fs)` and the three others are no longer members of `Future`.
4. A compiler that meets one of the four old spellings MUST reject it before it
   emits an artifact, and SHOULD name the import.
5. A worker returns a value. A `void` worker is rejected when the program is
   checked. Before, its result was a `null` slot.

## Why

Each compiler had, or needed, its own copy of the same algorithms. Copies differ
in small ways, and every fix has to be made in each of them.

## Alternatives not taken

- **Keep `Future.any(fs)` and let the compiler forward it to the module.** Every
  compiler would need a special case for each library function, and a program
  could not see where the function comes from.

## Support

| Backend | State |
| --- | --- |
| Java | Merged ([atto-source.java#4244](https://github.com/atto-lang/atto-source.java/pull/4244)) |
| Graal | Merged ([atto-source.graal#65](https://github.com/atto-lang/atto-source.graal/pull/65)) |
| rs, LLVM, Cranelift, .NET | They reject both spellings. They still lack some of the primitives |
