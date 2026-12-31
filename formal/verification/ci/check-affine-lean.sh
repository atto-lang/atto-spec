#!/usr/bin/env bash
set -euo pipefail
lean_bin="${LEAN_BIN:-lean}"
src=lean/CbcAffineV1.lean
"$lean_bin" --version | grep -F 'version 4.19.0'
if grep -En '\b(sorry|admit|axiom)\b' "$src"; then exit 1; fi
"$lean_bin" "$src"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
sed '/  | _, _ => none/i\  | .consumed, .borrow => some .borrowed' "$src" > "$work/Mutant.lean"
if cmp -s "$src" "$work/Mutant.lean"; then exit 1; fi
if "$lean_bin" "$work/Mutant.lean" > "$work/mutant.log" 2>&1; then
  echo 'consumed-to-borrow mutation survived' >&2
  exit 1
fi
cat "$work/mutant.log"
grep -F "tactic 'rfl' failed" "$work/mutant.log"
echo AFFINE_LEAN_KERNEL_MUTATION_PASS
