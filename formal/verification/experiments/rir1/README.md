# RIR1 translation validation

PARTIAL host experiment under atto-spec#1042. Use an independent checkout of each
backend. From this directory, with Node 24, G++17 and GCC C11 plus UBSan, run

    node --jitless qualify.mjs /path/to/atto-source.js /path/to/atto-source.llvm

Tested inputs are atto-source.js 755aa1e8a5dcba97c89822d10bca23b627389540 and
atto-source.llvm 0520f88a506f658235c2fc0d8c8f038e243d10eb. Use trusted build
tools and checkouts. The test runs the build tools themselves. No cross-repo
credentials are required. Run the checker alone with

    cc -std=c11 -O2 -Wall -Wextra -Werror check.c -o check
    ./check step.rir step.inv step.c step.mjs

Only status zero accepts. Supply the intended RIR independently, then the exact
certificate and both complete source artifacts. Use immutable regular files and
compile only the checked bytes. Do not replace the expected RIR with an emitter
output. The checker consumes at most 256 fixed-width instructions, with no solver,
recursive proof terms, guest code execution or dependence on either emitter.

Each row is a permutation on four u64 slots. An unchanged second operand lets
subtraction cancel addition modulo 2^64 and conversely. XOR cancels itself, as
does exchange. The checker pops the source stack to validate the unique
canonical inverse derivation and both renderings. Induction on the stack then
gives both round trips. This reasoning assumes exclusive disjoint ordinary
storage, initialized uint64_t[4] on the tested C target or a private four-entry
BigUint64Array with trusted JS intrinsics. Inputs have to satisfy this ABI.
This is a syntactic proof rule for a restricted IR. Trust includes the checker,
its build and host semantics. The native machine binary, full Atto frontend, CPU and JS
engine remain outside the proof boundary. The existing RUP experiment is separate.

Local run covered four programs (2, 4, 48 and 256 steps), 1,024 deterministic
vectors each, both composition orders and 627 invalid bundles. The 48-row
program covers every legal opcode/ordered operand pair. Each ESM module also ran
10,000 forward then 10,000 inverse calls on one state. The wrong-program test
substitutes a coherent alternative certificate and both alternative renderings.
The independent RIR must reject even though that pair would round-trip.
Printed SHA-256 values identify RIR, certificate, C and ESM in that order.

Run the typed XOR integration test separately from this directory with

    sh guest.sh /path/to/atto-source.js /path/to/atto-source.llvm

The JS checkout adds typed extraction and a worker execution test to the original
differential emitter revision acaa383c97e1ec9642c278fd04d9688664445411.
The checked region begins after initialization and ends before return.
The hand-derived RIR for tests/rir1.atto is compared before validation. The
signed worker return of -9223372036854775807 is the bit pattern
9223372036854775809 at slot 3. The native driver tests all four slots after
each call. This is one frontend example with signed XOR, not general proof
of source lowering or independent parsing by the LLVM frontend.

## Canonical Wasm executable check

    cc -std=c11 -O2 -Wall -Wextra -Werror check-wasm.c -o check-wasm
    ./check-wasm step.rir step.wasm

This separate validator reads an independently supplied RIR and checks every
byte of a restricted module including both functions, section and body sizes,
ABI, operand order and end of file. One type accepts and returns four i64
values. Functions 0 and 1 are forward and inverse. No imports, start function,
custom sections, linear memory, globals or additional locals are admitted.
For exchange, the two reads precede either write. For arithmetic, Wasm i64
wraps naturally. Each emitted body is at most 2,058 bytes, so even the largest
code section uses two unsigned LEB128 length bytes. Noncanonical encodings
are rejected. Only exit zero accepts. Check and run the same immutable bytes.

The differential harness covers 136 negative Wasm cases including a bit flip
at every byte offset of the 133-byte fixture, truncation, an extra custom
section and a valid module for a different source. It compares all four
intermediate states per vector against native C. Both drivers require four
canonical unsigned decimal u64 fields with LF. The guest script checks the
typed XOR fixture through the same Wasm path. Node executes Wasm in a child
with WebAssembly enabled. Only the JS parent uses --jitless. The checker
does not validate a Wasm engine's machine code, certify sealed AOT or qualify
the separate Atto Wasm runtime.

## Linux x86-64, RIR2 and saved artifacts

Run from this directory with GNU binutils and the two pinned checkouts.

    node --jitless qualify.mjs /path/to/atto-source.js /path/to/atto-source.llvm --x86-64
    node --jitless check-rir2.test.mjs /path/to/atto-source.js
    sh bundle.test.sh /path/to/atto-source.js /path/to/atto-source.llvm

The x86-64 SysV lane assembles the trusted build tool's output, extracts raw
.text and checks every byte against the expected RIR1 program. It discards
the object, wraps checked bytes with labels at the independently computed
offsets and checks the linked .rir1 section before running the driver. This
assumes a trusted assembler, linker, extraction tools, test harness and private
immutable inputs. It cannot establish ELF, loader or complete process safety.
Only a four-slot, exclusively owned u64 buffer is admitted at the call boundary.
The sample rejected 80 negative x86 cases. The differential suite compared
4,096 program/input pairs including both round-trip orders.

For RIR2 the independent C validator admits only the specified modular profile,
inverse rows and canonical ESM text. Local tests accepted 9 triples, rejected
381 invalid triples and checked 3 operational failures. Caller-side ownership
and JS runtime behavior are outside this checker.

For offline checking compile check.c, check-wasm.c, check-x86.c and check-rir2.c
into a separate trusted directory with the corresponding extensionless names.
Use an independent expected IR and immutable, readable regular-file inputs.
The verifier does not run the supplied artifacts or build tools.

    sh verify-bundle.sh rir1-x86 expected.rir /path/to/bundle /path/to/checkers

Select the profile externally. The rir1 directory contains exactly step.inv,
step.c, step.mjs and step.wasm. The rir1-x86 variant additionally requires
step.x86 (raw code bytes). The rir2 profile takes only step.inv and step.mjs.
Never load unverified surrounding files or replace checked bytes before use.
Exit zero alone indicates acceptance. This format has no provenance signature
and no claim about compilation from arbitrary Atto source.

## Cross assembly and typed RIR2 admission

On Linux with GNU binutils and libLLVM-19 containing the AArch64 and RISCV
integrated assemblers, run from this directory with the pinned checkouts.

    node risc.test.mjs /path/to/atto-source.llvm
    sh bundle.test.sh /path/to/atto-source.js /path/to/atto-source.llvm --risc
    sh guest.sh /path/to/atto-source.js /path/to/atto-source.llvm

The host adapter assembles trusted generated source, rejects text relocation
sections and extracts raw .text. Each target accepted the 1, 4, 48 and 256
row cases and rejected 143 invalid cases. No target emulator or device was
used. The independent C checker needs no LLVM installation.

    cc -std=c11 -O2 check-risc.c -o check-risc
    ./check-risc aarch64 expected.rir step.aarch64
    ./check-risc rv64 expected.rir step.rv64

Exit zero prints the inverse entry offset. Keep check-risc alongside the
other trusted tools for the optional rir1-aarch64 and rir1-rv64 offline
profiles. Each takes all ordinary rir1 files plus exactly step.aarch64 or
step.rv64 respectively. Supply only immutable regular files. These checks
exclude ELF metadata, the caller, linking, engine behavior and execution.

The guest script also compares the five-slot typed XOR fixture against
an independent RIR2 byte sequence before checking both the inverse and ESM.
Only 64-bit signed integer XOR is extracted. No proof of general Atto
lowering is implied by this example.

## Composite RIR2 and direct LLVM lowering

For this section use atto-source.js 30e1e9552a331ed55acc9037d1e8a3908a24e11c and
atto-source.llvm abea2484a36a15d5a5e453c9d18bc249902904e0. Run in this directory on
Linux x86-64 with Node 24, GCC/G++ and libLLVM-19.

    node --jitless guarded-rir2.test.mjs /path/to/atto-source.js
    node --jitless check-rir2-llvm.test.mjs /path/to/atto-source.llvm
    node --jitless native-rir2.test.mjs /path/to/atto-source.js /path/to/atto-source.llvm

Run node --jitless --test tests/rir2*.test.mjs in the JS checkout as well.
Layout paths and repeat counts are trusted compiler inputs subject to structural
checks. The guarded acceptance fixture fixes independent expected rows for
both branches, checks each inverse and ESM, and compares the complete dispatch
wrapper for a single known immutable guard. It rejects six altered artifacts.
This is a fixture, not general translation validation of the source frontend.

The separate C validator takes the intended RIR2 file and emitted .ll file.
Only exit zero accepts. It rederives all instruction text for both directions
before the host test adapter parses, verifies and compiles that IR. Trust still
includes the assembler, LLVM, linker, execution host and private test files.
The RIR1 raw text verifier does not apply to LLVM-generated RIR2 machine code.

The native test covers 60 programs (all widths and slot counts) with 128
vectors per program. It compares forward results with a modular arithmetic
model and compares all four states in both composition orders with ESM. A
17-byte prefix places native words at deliberately unaligned addresses.
Sentinels check writes outside the active packed array after each step.
All 7,680 pairs passed locally. The LLVM validator suite accepted 9 valid
cases, rejected 35 malformed or mismatched inputs and checked 2 operational
failures. These results cover straight-line RIR2 only.
