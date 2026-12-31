# Counter trace comparison

From experiments/rir1 on Linux x86-64, run the following with paths to the six checkouts. Use GCC and G++, binutils, LLVM 19 with its link library, Node 24, Java 21 with jdk.compiler, Rust 1.90 or later, and the .NET 10 SDK and runtime. The original three-argument command in mailbox-counter.md remains available.

```sh
sh mailbox-counter.sh "$js" "$llvm" "$forge" "$java" "$rs" "$net"
```

| Input | Pinned revision | What runs |
| --- | --- | --- |
| atto-source.js | ef9e6846bafd19c6732ea937e7e44e48f6603ec0 | Compiled ESM under Node without JIT, then a separately checked Wasm binary on the JS mailbox |
| atto-source.llvm | 964b7a9e4b46eed300cf7c332b034f738c3e80b1 | LLVM object on the native LLVM mailbox |
| atto-source.forge | a549e762c48396c046ce5bbccf497c1b2d6046c0 | Both the shared LLVM object and independently emitted x86-64 code on the Forge mailbox |
| atto-source.java | 193486266d519025ce3702c9c9a69e8c51e9e99b | Generated Java methods compiled with javac and invoked directly |
| atto-source.rs | 808fad45a621b9fe699776142ae72b8e73a0251d | Fixed actor arenas and bounded host mailbox from PR #2383, with reference Rust arithmetic |
| atto-source.net | 4732c4ddc1fd0e894060b2b5e4eb0da19455f75f | Generated C# methods in checked Release builds on the CLR |

The counter fixture must lower to the exact two-instruction RIR2 program checked by the shell driver. The Java and C# emitters consume those fixed instructions directly. The Wasm checker validates the emitted binary before instantiation. The Rust fixture uses independently allocated 8-byte buffers under the trusted host transfer contract. It retires the sending arena before accepting each batch, attempts delivery to the wrong incarnation and checks FIFO order and charge conservation. It does not authorize moving guest memory between isolated actors.

Each trace contains one million forward states followed by one million recovery states. Compare every little-endian word against the JS trace with cmp. Missing or extra bytes fail. Expected length is 16,000,000 bytes. The final live value is 769974851575993129 and the recovered value is 1.

This is a single deterministic transition and input schedule. Java and .NET omit mailbox dispatch. The Wasm module uses the JS host, and the Rust code uses the host reference arithmetic. Native AOT for managed backends, general guest lowering, scheduler equivalence, cross-process routing and live rollback remain outside this experiment.
