# Portable scalar reference layouts

Run `node bin/oreslang-target.mjs targets describe thumb-freestanding-eabi`
to inspect the Clang probe triple, byte order and C alignment in bytes.
The reference IDs describe arithmetic fixtures. They cannot authorize a
compiler backend, hardware operation or permission.

Run `node bin/oreslang-target.mjs targets require thumb-freestanding-eabi atomic64`
to check a requirement. The CLI exits 2 with `E_TARGET_UNQUALIFIED` for all
current reference targets requesting atomic64 or simd. None has sufficient
execution evidence. The Cortex-M4 row calls for explicit synchronization or
rejection. The WASM32 fixture has no shared memory. Ordinary layout does
not establish atomicity.

Run `ATTO_CLANG=clang node --test tests/portable64.test.mjs` to check C11
layouts using the exact probe triples. These are compile-time checks.
The source review in [portable64-audit.json](portable64-audit.json) records
a separate sample of repository files and candidate lines at pinned revisions.

Run `node bin/oreslang-target.mjs targets narrow` for the separate AVR
ATmega328P and MSP430 small-model ABI probes. Both use 16-bit data pointers
and C int. Their register widths and alignment differ. CI compiles a C11
addition to a little-endian relocatable ELF and checks the machine ID.
The ELF32 container does not imply 32-bit pointers. Neither row grants
compiler support, atomic operations, runtime services or guest execution.
