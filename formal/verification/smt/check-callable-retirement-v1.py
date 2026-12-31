#!/usr/bin/env python3
"""Check callable-retirement-v1.smt2 with z3. Safety queries must be UNSAT,
legal witnesses and mutants SAT. UNKNOWN / missing z3 fails closed."""
import shutil, subprocess, sys
from pathlib import Path

if not shutil.which("z3"):
    raise SystemExit("z3 not found: NOT_EXECUTED (fail closed)")
p = Path(__file__).with_name("callable-retirement-v1.smt2")
run = subprocess.run(["z3", str(p)], check=True, text=True, capture_output=True, timeout=60)
actual = [x.strip() for x in run.stdout.splitlines() if x.strip()]
names = [
    "no-admission-after-close", "no-drop-with-active-lease", "no-double-drop",
    "no-drop-before-close", "permission-bound", "legal-admit-witness",
    "legal-drop-after-close-witness", "mutant-drop-without-fence",
    "mutant-admit-after-close",
]
expected = [item for i, name in enumerate(names) for item in (name, "unsat" if i < 5 else "sat")]
if actual != expected:
    raise SystemExit(f"SMT mismatch:\nactual={actual!r}\nexpected={expected!r}")
print("CALLABLE_RETIREMENT_SMT_SAFETY_UNSAT=5 LEGAL_SAT=2 MUTANT_SAT=2")
