#!/bin/sh
# Linux x86-64. No LLVM compiler, runtime or LLVM-produced object required.
set -eu
test "$(uname -sm)" = 'Linux x86_64' || exit 77
js=$1
forge=$2
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
flags='-O2 -Wall -Wextra -Werror -fsanitize=undefined -fno-sanitize-recover=all'
gcc -std=c11 $flags check-forge.c -o "$d/check"
g++ -std=c++20 $flags "$forge/experiments/rir2.cpp" -o "$d/emit"
printf 'RIR2 64 02\na0001\nx0001\n' > "$d/expected"
node --jitless --input-type=module - "$js" > "$d/actor.rir" <<'JS'
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.argv[2];
const {compile_reversible_counter}=await import(pathToFileURL(resolve(root,'src/transpile-worker.mjs')));
process.stdout.write(compile_reversible_counter(readFileSync(resolve(root,'tests/reversible-counter.atto'),'utf8')).rir);
JS
cmp "$d/expected" "$d/actor.rir"
"$d/emit" < "$d/actor.rir" > "$d/code"
offset=$("$d/check" "$d/expected" "$d/code")
test "$offset" = 15
cat > "$d/checked.s" <<'ASM'
.section .rir2,"ax",@progbits
.global forward, inverse
forward:
.incbin "code",0,15
inverse:
.incbin "code",15
.section .note.GNU-stack,"",@progbits
ASM
(cd "$d" && as --64 checked.s -o checked.o)
g++ -std=c++20 $flags -pthread -DFORGE_MAILBOX -I "$forge" -I "$forge/include" \
  mailbox-counter.cpp "$forge/runtime/actor.cpp" "$d/checked.o" -o "$d/run"
objcopy -O binary -j .rir2 "$d/run" "$d/linked"
cmp "$d/code" "$d/linked"
"$d/check" "$d/expected" "$d/linked" > "$d/offset"
test "$(cat "$d/offset")" = "$offset"
if [ "$#" = 3 ]; then
  "$d/run" "$3"
else
  "$d/run"
fi
