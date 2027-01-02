# Independent Forge RIR2 qualification

Run in this directory on Linux x86-64 with GNU binutils, GCC/G++ and Node 24.
Use atto-source.js 86c3d22944f297f60023487aaadfb116d000175e and
atto-source.forge 3d12356c3c4a989c78881b57851412037d8c5859.

    node --jitless check-forge.test.mjs /path/to/forge
    node --jitless forge-rir2.test.mjs /path/to/js /path/to/forge
    sh forge-mailbox.sh /path/to/js /path/to/forge

The trusted driver supplies an independent expected RIR2 file. The C checker
requires exact packed SysV instruction bytes for both directions and prints
the inverse offset on success. Check exit status before using the offset.
Load only the verified immutable bytes and separately validate the linked
section. The checks do not cover arbitrary machine code, the ELF loader,
the source frontend, or side effects outside the isolated two-function ABI.

The mailbox script reuses the driver from #171 with an independent Forge
object instead of the LLVM object. The JS frontend contributes only the
counter RIR. No LLVM library is needed. The expected forward state is
769974851575993129 after one million typed deliveries. The private branch
must recover one after one million inverse deliveries. The driver retains
an independent oracle history. UBSan covers the C++ code, not raw text.
The separate comparison harness exercises 60 slot and width profiles
with 128 vectors each against JS and an independent arithmetic calculation.
