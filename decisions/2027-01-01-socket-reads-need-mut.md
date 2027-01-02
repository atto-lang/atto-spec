# Decision 2027-01-01: socket reads and writes, and file changes, need `mut`

**Status:** The language owner agreed on 2027-01-01 to all the rules below. This page
is a proposal until it is merged.

## Rule

```atto
pub async fnc pump(mut NioReader input): void {      // mut: the body reads
  val chunk = await input.read_owned_bytes_async(1024);
  await input.close_async();
  return;
}

pub async fnc drop_input(rebind NioReader input): void {
  await input.close_async();                         // no read, so no mut
  return;
}
```

1. The read and write methods of `NioConnection`, `NioReader` and `NioWriter`
   change their object. They count as methods declared with `(mut self)`.
2. Through a parameter they can be called only if the parameter is `mut`. In a
   plain or `rebind` parameter the call is a compile error, as it is for any other
   method that changes its object.
3. A local variable that owns the socket needs nothing new:
   `val socket = await listener.accept_async();` can be read and written.
4. `split()` and `close_async()` consume their object. They need a parameter that
   received ownership, `mut` or `rebind`.
5. As for any other object, the caller writes `take!` to hand the socket over to a
   `mut` or `rebind` parameter.
6. `BinaryFile` follows the same rules. `append_async` and `truncate_async` change the
   file, so through a parameter they need `mut`. `read_at_async`, `size_async` and
   `sync_async` do not change it and work through any parameter. `close_async`
   consumes the file.
7. `listener.accept_async()` does not need `mut`. It creates a new connection and
   takes nothing out of an existing one.

```atto
pub async fnc add_record(mut BinaryFile log, rebind Bytes record): int {  // mut: appends
  val at = await log.append_async(take! record);
  await log.sync_async();
  await log.close_async();
  return at;
}
```

## Why

A read takes bytes out of the stream, so the next read gives something else. A
function that reads from its parameter therefore changes the caller's object, and
its signature should say so. The shared library already does this:
`Reader.read` and `Writer.write` in `stdlib/core/io.atto` have `(mut self)`.

It also protects programs. A socket admits one pending read and one pending write.
With `mut`, a loan for reading is exclusive, so two functions cannot hold one at the
same time.

`BinaryFile.read_at_async` is different from a socket read: it names its offset, so
reading the same place twice gives the same bytes. Only the two methods that change
the content need `mut`.

## Consequences

- A function that reads from or writes to a plain socket parameter must add `mut`,
  and its callers must write `take!` if the function keeps or closes the socket.
- A function that appends to or truncates a plain `BinaryFile` parameter must add `mut`.
- The accept loop in [chapter 26](../spec/26-bytes-and-async-tcp.md) passes
  `take! socket`.

## Support

State of `main` on 2027-01-01.

| Backend | State |
| --- | --- |
| .NET | Supported, with a test (`OwnedNominalTcpSourceTests`) |
| Cranelift, LLVM, rs (shared nominal frontend) | Supported, with a unit test. A `mut` socket parameter always receives the socket, so it cannot be lent |
| Java, Graal | Supported, with guest tests (`AttoSocketParameterMutTest`). Lending is not possible here either |

`BinaryFile` exists only in Java and Graal. Both follow rule 6
(atto-source.java #4310, atto-source.graal #95).

The older C++ frontend of the LLVM compiler, which has its own socket handler for
actors, requires `mut` there too (atto-source.llvm #2915).
