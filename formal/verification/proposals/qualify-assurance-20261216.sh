#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
expected=$'unsat\nunsat\nsat\nsat'
for solver in z3 cvc5; do
 command -v "$solver" >/dev/null
 if [[ "$solver" == z3 ]]; then
  actual=$(z3 -smt2 assurance-transition-20261216.smt2)
 else
  actual=$(cvc5 --lang smt2 --incremental assurance-transition-20261216.smt2)
 fi
 [[ "$actual" == "$expected" ]] || { printf '%s unexpected output: %s\n' "$solver" "$actual" >&2; exit 1; }
 printf '%s PASS\n' "$solver"
done
