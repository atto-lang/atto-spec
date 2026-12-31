#!/usr/bin/env bash
set -euo pipefail
src=$(cd -- "$(dirname -- "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
for opt in 0 2; do
  clang -O"$opt" -shared -fPIC -fsanitize=undefined -fno-sanitize-recover=all "$src/checked.c" -o "$work/checked-O$opt.so"
  clang --target=wasm32 -O"$opt" -S -emit-llvm "$src/checked.c" -o "$work/checked-O$opt.ll"
  if grep -En '(^|[[:space:]])(sdiv|udiv|srem|urem|mul) i[0-9]+' "$work/checked-O$opt.ll"; then exit 1; fi
  echo "Wasm-target LLVM IR O$opt: zero integer multiply/divide/remainder instructions"
  clang --target=wasm32 -O"$opt" -nostdlib -Wl,--no-entry -Wl,--export=status -Wl,--export=value "$src/checked.c" -o "$work/checked-O$opt.wasm"
done
python "$src/verify.py" "$work/checked-O0.so" "$work/checked-O2.so"
node "$src/verify.cjs" "$work/checked-O0.wasm" "$work/checked-O2.wasm"
# Mutation: exact accumulator limit must be allowed; >= erroneously rejects it.
sed 's/x>limit-product/x>=limit-product/' "$src/checked.c" > "$work/mutated.c"
clang --target=wasm32 -O2 -nostdlib -Wl,--no-entry -Wl,--export=status -Wl,--export=value "$work/mutated.c" -o "$work/mutated.wasm"
node - "$work/mutated.wasm" "$work/checked-O2.wasm" <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict');
function load(p){return new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(p))).exports;}
const m=load(process.argv[2]),c=load(process.argv[3]);
assert.equal(c.status(2,9223372036854775807n,1n),1);assert.equal(m.status(2,9223372036854775807n,1n),0);
assert.equal(c.status(2,-9223372036854775808n,1n),1);assert.equal(m.status(2,-9223372036854775808n,1n),0);
console.log('mutation detected at both exact signed magnitude limits');
JS
python "$src/replay.py"
