#!/bin/sh
set -eu
js=$1
llvm=$2
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
b=$d/bundle
mkdir "$b"
for name in check check-wasm check-x86 check-risc check-rir2; do
  gcc -std=c11 -Wall -Wextra -Werror -O2 "$name.c" -o "$d/$name"
done
g++ -std=c++17 -O2 "$llvm/experiments/rir1.cpp" -o "$d/emit"
"$d/emit" < step.rir > "$b/step.c"
node "$js/src/rir1.mjs" step.rir module > "$b/step.mjs"
node "$js/src/rir1.mjs" step.rir certificate > "$b/step.inv"
node --input-type=module - "$js" > "$b/step.wasm" <<'JS'
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {emitWasm}=await import(pathToFileURL(resolve(process.argv[2],'src/rir1-wasm.mjs')));
process.stdout.write(emitWasm(readFileSync('step.rir')));
JS
verify() { sh verify-bundle.sh "$1" "$2" "$b" "$d"; }
reject() { if verify "$@"; then exit 1; else test "$?" = 1; fi; }
verify rir1 step.rir
if [ "${3:-}" = --risc ]; then
  gcc -std=c11 -Wall -Wextra -Werror -O2 assemble-risc.c -lLLVM-19 -o "$d/asm"
  for arch in aarch64 rv64; do
    "$d/emit" "--$arch" < step.rir > "$d/target.s"
    "$d/asm" "$arch" < "$d/target.s" > "$b/step.$arch"
    verify "rir1-$arch" step.rir
    printf X >> "$b/step.$arch"
    reject "rir1-$arch" step.rir
    rm "$b/step.$arch"
  done
  echo '2 rejected RISC bundles'
fi
"$d/emit" --x86-64 < step.rir > "$d/step.s"
as --64 "$d/step.s" -o "$d/step.o"
objcopy -O binary -j .text "$d/step.o" "$b/step.x86"
verify rir1-x86 step.rir
reject rir1 step.rir
touch "$b/.unexpected"
reject rir1-x86 step.rir
rm "$b/.unexpected"
mv "$b/step.inv" "$d/original"
reject rir1-x86 step.rir
ln -s "$d/original" "$b/step.inv"
reject rir1-x86 step.rir
rm "$b/step.inv"
mv "$d/original" "$b/step.inv"
printf 'RIR1\ns01\n' > "$d/other"
reject rir1-x86 "$d/other"
printf X >> "$b/step.x86"
reject rir1-x86 step.rir
rm "$b/step.c" "$b/step.x86" "$b/step.wasm"
printf 'RIR2 08 03\ns0001\nx0200\n' > "$d/second"
node "$js/src/rir2.mjs" "$d/second" module > "$b/step.mjs"
node "$js/src/rir2.mjs" "$d/second" certificate > "$b/step.inv"
verify rir2 "$d/second"
printf X >> "$b/step.mjs"
reject rir2 "$d/second"
echo '7 rejected bundles'
