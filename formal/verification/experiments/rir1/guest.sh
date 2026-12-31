#!/bin/sh
# From this directory pass the JS and LLVM checkout roots, respectively.
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
node --jitless --test "$1"/tests/rir*.test.mjs
node --jitless --input-type=module - "$1" > "$d/from-frontend" <<'JS'
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=process.argv[2];
const {extract_rir1}=await import(pathToFileURL(resolve(root,'src/transpile-worker.mjs')));
process.stdout.write(extract_rir1(readFileSync(resolve(root,'tests/rir1.atto'),'utf8')).rir);
JS
# Hand-derived expectation, independent of both code generators.
printf 'RIR1\nx01\nx20\nx32\n' > "$d/intended"
cmp "$d/intended" "$d/from-frontend"
g++ -std=c++17 -O2 "$2/experiments/rir1.cpp" -o "$d/emit"
"$d/emit" < "$d/from-frontend" > "$d/body.c"
node "$1/src/rir1.mjs" "$d/from-frontend" module > "$d/body.mjs"
node "$1/src/rir1.mjs" "$d/from-frontend" certificate > "$d/body.inv"
gcc -std=c11 -Wall -Wextra -Werror -O2 check.c -o "$d/check"
"$d/check" "$d/intended" "$d/body.inv" "$d/body.c" "$d/body.mjs"
gcc -std=c11 -O2 -fsanitize=undefined -fno-sanitize-recover=all driver.c "$d/body.c" -o "$d/native"
printf '7 9223372036854775808 5 3\n' | "$d/native" > "$d/states"
cat > "$d/want" <<'STATES'
9223372036854775815 9223372036854775808 9223372036854775810 9223372036854775809
7 9223372036854775808 5 3
9223372036854775815 9223372036854775808 2 6
7 9223372036854775808 5 3
STATES
cmp "$d/want" "$d/states"
node --input-type=module - "$1" "$d/from-frontend" > "$d/body.wasm" <<'JS'
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {emitWasm}=await import(pathToFileURL(resolve(process.argv[2],'src/rir1-wasm.mjs')));
process.stdout.write(emitWasm(readFileSync(process.argv[3])));
JS
gcc -std=c11 -Wall -Wextra -Werror -O2 check-wasm.c -o "$d/check-wasm"
"$d/check-wasm" "$d/intended" "$d/body.wasm"
printf '7 9223372036854775808 5 3\n' | node wasm-driver.mjs "$d/body.wasm" > "$d/wasm-states"
cmp "$d/want" "$d/wasm-states"
# Validate the full emitted five-slot module against an independent expectation.
printf 'RIR2 64 05\nx0001\nx0200\nx0402\nx0304\n' > "$d/intended2"
mkdir "$d/rir2"
node --jitless --input-type=module - "$1" "$d" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const [root,out]=process.argv.slice(2);
const {extract_rir2}=await import(pathToFileURL(resolve(root,'src/transpile-worker.mjs')));
const result=extract_rir2(readFileSync(resolve(root,'tests/rir2.atto'),'utf8'));
writeFileSync(resolve(out,'extracted2'),result.rir);
writeFileSync(resolve(out,'rir2/step.inv'),result.certificate);
writeFileSync(resolve(out,'rir2/step.mjs'),result.module);
JS
cmp "$d/intended2" "$d/extracted2"
gcc -std=c11 -Wall -Wextra -Werror -O2 check-rir2.c -o "$d/check-rir2"
sh verify-bundle.sh rir2 "$d/intended2" "$d/rir2" "$d"
