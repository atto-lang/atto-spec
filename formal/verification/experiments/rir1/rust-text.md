# Direct Rust x86-64 counter qualification

From this directory use Linux x86-64, GNU binutils, Rust 1.90 and Python 3.
Set RUST_ROOT to the atto-source.rust checkout containing PR #45.
Use trusted build tools and isolate untrusted assembly input.

```sh
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
rustc --edition 2021 -D warnings "$RUST_ROOT/experiments/rir2/emit.rs" -o "$d/emit"
python3 test-rust-text.py "$d/emit"
printf 'RIR2 64 02\na0001\nx0001\n' > "$d/source"
"$d/emit" < "$d/source" > "$d/code.s"
as --64 "$d/code.s" -o "$d/code.o"
objcopy -j .text -O binary "$d/code.o" "$d/text"
python3 check-rust-text.py "$d/source" "$d/text"
cc -std=c11 -O2 -Wall -Wextra -Werror bench-rust-counter.c "$d/code.o" -o "$d/run"
"$d/run"
```

The checker compares the entire raw instruction stream with the specified
encoding of the trusted program. Exit 0 means match, 1 means invalid or mismatch,
and 2 means usage or I/O error. This does not validate ELF symbols, relocations,
other sections, the linker, the caller's private buffer or the source frontend.
Do not use this check alone to authorize arbitrary native code.

Each benchmark mode executes 50 independent rounds of one million forward
steps followed by one million inverse steps or restores. Messages are regenerated
from the global index. Every round starts and ends at 1. Both modes share a
process and alternate order. The restore baseline saves one 64-bit value per
event in a reused 8,000,000-byte buffer. Inverse uses zero history entries.
These are logical history bytes, not process memory measurements. CPU time
includes message regeneration and excludes buffer allocation. Compare every
state separately using the counter-trace.c driver and the parity repository.
