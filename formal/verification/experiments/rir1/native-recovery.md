# Native counter recovery contract

Link native-recovery.c against exactly one trusted implementation of the
64-bit two-slot counter (add slot 1 to 0, then XOR slot 1 into 0).
The default ABI accepts a pointer to two words. For the checked C11
backend use -DCHECKED_C to pass the length and require success.
Generate the counter objects with the respective RIR2 emitters.

```sh
set -eu
for obj in c.o gcc.o rust.o cranelift.o; do
  flag=
  if [ "$obj" = c.o ]; then flag=-DCHECKED_C; fi
  gcc -std=c11 -O1 -Wall -Wextra -Werror -g -no-pie \
    -fsanitize=address,undefined -fno-sanitize-recover=all \
    $flag native-recovery.c "$obj" -o recovery
  ./recovery
done
```

The harness runs serialized, trusted calls. It uses distinct, live ticket
addresses to model one-use local checkpoint identity. It tests empty and
full histories, a foreign instance with identical state, copied and stale
tickets, tampered lengths, bounded admission, reverse-order replay and
closure. It checks every forward state and verifies that recovery leaves
the live state and delivery count intact. Messages occupy 8 KiB per
instance. The recovery branch owns two local words.

This is a host contract test. Real mailbox admission, untrusted callers,
ticket lifetime management, distributed fencing and durable recovery remain
outside its scope. Sanitizer instrumentation applies to compiled C code,
not previously generated machine instructions. In ptrace environments
where LeakSanitizer cannot start, set ASAN_OPTIONS=detect_leaks=0 for the
allocation-free harness and record that limitation.
