#!/usr/bin/env python3
"""Runs the models folded in from atto-formal-verification and atto-protocol-verification.

Their own workflows sit in nested .github folders, which GitHub does not run.

SMT files: every answer must match folded-models.json, and every "unsat" must
need its last assertion. If a query is unsat without its goal, it proves nothing
about the goal. Reference models (.mjs, .py) must exit with 0.

This checks that the models still say what was recorded and that no goal is idle.
It does not check that a model matches the language or any compiler.

  check-folded-models.py            check
  check-folded-models.py --record   rewrite folded-models.json from this run
"""
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
RECORD = HERE / 'folded-models.json'
ROOTS = [HERE / 'verification', HERE / 'protocols']
# Not models that run on their own: helper modules, tools that take arguments,
# and drivers for compiled programs.
SKIP = ('/experiments/rir1/', '/sqlite-authority-v3/', '.test.mjs')
# The default solver is slow on these. Bit-blasting answers in seconds.
TACTIC = '(check-sat-using (then simplify propagate-values solve-eqs bit-blast sat))'
BIT_BLAST = {'verification/models/queue-lease-aggregate-v1.smt2'}
# Unfinished after 50 seconds either way with Z3 5.4.2, so not checked here.
# Z3 4.8.12 finishes it in 18 seconds with the answers the file expects.
TOO_SLOW = '/physical-receipt-width-v1.smt2'


def forms(text):
    """Top-level s-expressions."""
    out, depth, start, i = [], 0, 0, 0
    while i < len(text):
        c = text[i]
        if c == ';':
            i = text.find('\n', i)
            if i < 0:
                break
        elif c in '"|':
            i = text.index(c, i + 1)
        elif c == '(':
            if depth == 0:
                start = i
            depth += 1
        elif c == ')':
            depth -= 1
            if depth == 0:
                out.append(text[start:i + 1])
        i += 1
    return out


def head(form):
    return re.match(r'\(\s*([^\s()]+)', form).group(1)


def solve(text, seconds):
    run = subprocess.run(['z3', '-in', f'-T:{seconds}'], input=text, capture_output=True, text=True)
    return re.findall(r'^(sat|unsat|unknown|timeout|\(error.*)', run.stdout, re.M)


def idle_goals(text, answers):
    """Numbers of the unsat checks that stay unsat without their last assertion."""
    idle, scopes, n = [], [[]], 0
    for form in forms(text):
        kind = head(form)
        if kind == 'push':
            scopes.append([])
        elif kind == 'pop':
            scopes.pop()
        elif kind == 'check-sat':
            n += 1
            if n <= len(answers) and answers[n - 1] == 'unsat':
                flat = [f for scope in scopes for f in scope]
                goal = max((i for i, f in enumerate(flat) if head(f) == 'assert'), default=None)
                if goal is None or solve('\n'.join(flat[:goal] + flat[goal + 1:]) + '(check-sat)', 3)[:1] == ['unsat']:
                    idle.append(n)
        elif kind.startswith(('declare', 'define', 'assert', 'set-logic')):
            scopes[-1].append(form)
    return idle


def smt(path):
    name, text = str(path.relative_to(HERE)), path.read_text()
    answers = solve(text.replace('(check-sat)', TACTIC) if name in BIT_BLAST else text, 90)
    return name, {'answers': ' '.join(answers), 'idle': idle_goals(text, answers)}


def script(path):
    root = next(r for r in ROOTS if r in path.parents)
    run = ['node'] if path.suffix == '.mjs' else [sys.executable]
    try:
        done = subprocess.run(run + [str(path.relative_to(root))], cwd=root, capture_output=True, text=True, timeout=90)
        return str(path.relative_to(HERE)), None if done.returncode == 0 else (done.stderr or done.stdout)[-400:]
    except subprocess.TimeoutExpired:
        return str(path.relative_to(HERE)), 'timed out'


files = sorted(p for r in ROOTS for p in r.rglob('*') if p.is_file() and not any(s in str(p) for s in (*SKIP, TOO_SLOW)))
with ThreadPoolExecutor(6) as pool:
    scripts = pool.map(script, [p for p in files if p.suffix in ('.mjs', '.py')])
    found = dict(pool.map(smt, [p for p in files if p.suffix == '.smt2']))
    scripts = dict(scripts)
if '--record' in sys.argv:
    RECORD.write_text(json.dumps(found, indent=1, sort_keys=True) + '\n')
want = json.loads(RECORD.read_text())
bad = [f'{n}: {e}' for n, e in scripts.items() if e]
bad += [f'{n}: expected {want.get(n)}, got {found.get(n)}' for n in sorted(want.keys() | found.keys()) if want.get(n) != found.get(n)]
print('\n'.join(bad))
print(f'{len(found)} SMT files, {len(scripts)} reference models, {len(bad)} problems')
sys.exit(bool(bad))
