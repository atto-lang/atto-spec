"""MODEL_ONLY: exhaustive two-field cleanup transition refinement."""
from collections import deque

# Phase, acquired mask, destroyed mask. Model permits either cleanup order.
OPS = ('init_a', 'init_b', 'abort', 'drop_a', 'drop_b', 'finish', 'publish')


def bits_step(s, op):
  p, a, d = s
  if p == 'building':
    if op in ('init_a', 'init_b'):
      bit = 1 if op == 'init_a' else 2
      if not a & bit:
        return p, a | bit, d
    if op == 'abort':
      return 'cleanup', a, d
    if op == 'publish' and a == 3:
      return 'published', a, d
  if p == 'cleanup':
    if op in ('drop_a', 'drop_b'):
      bit = 1 if op == 'drop_a' else 2
      if a & bit and not d & bit:
        return p, a, d | bit
    if op == 'finish' and a == d:
      return 'failed', a, d
  return s


def oracle(s, op):
  p, fields = s
  # Separate concrete object: absent, live, destroyed. No bitmask arithmetic.
  f = list(fields)
  if p == 'building':
    if op.startswith('init_'):
      i = 'ab'.index(op[-1])
      if f[i] == 'absent':
        f[i] = 'live'
    elif op == 'abort':
      p = 'cleanup'
    elif op == 'publish' and f == ['live', 'live']:
      p = 'published'
  elif p == 'cleanup':
    if op.startswith('drop_'):
      i = 'ab'.index(op[-1])
      if f[i] == 'live':
        f[i] = 'destroyed'
    elif op == 'finish' and 'live' not in f:
      p = 'failed'
  return p, tuple(f)


def encode(s):
  p, f = s
  return p, sum(1 << i for i, v in enumerate(f) if v != 'absent'), sum(1 << i for i, v in enumerate(f) if v == 'destroyed')


def main():
  initial = ('building', ('absent', 'absent'))
  todo = deque([initial])
  seen = {initial}
  edges = 0
  drop_edges = 0
  for_mutants = dict(early_finish=0, duplicate_drop=0, early_publish=0)
  while todo:
    s = todo.popleft()
    p, f = s
    a = encode(s)
    for op in OPS:
      t = oracle(s, op)
      b = bits_step(a, op)
      assert b == encode(t), (s, op, t, b)
      edges += 1
      if p in ('failed', 'published'):
        assert t == s
      if t[0] == 'failed':
        assert 'live' not in t[1]
      if t[0] == 'published':
        assert t[1] == ('live', 'live')
      if op.startswith('drop_') and t != s:
        assert f.count('live') == t[1].count('live') + 1
        drop_edges += 1
      if p == 'cleanup' and op == 'finish' and 'live' in f:
        for_mutants['early_finish'] += 1
        assert t == s
      if p == 'cleanup' and op.startswith('drop_') and f['ab'.index(op[-1])] == 'destroyed':
        for_mutants['duplicate_drop'] += 1
        assert t == s
      if p == 'building' and op == 'publish' and f != ('live', 'live'):
        for_mutants['early_publish'] += 1
        assert t == s
      if t not in seen:
        seen.add(t)
        todo.append(t)
  assert all(for_mutants.values())
  print(f'reachable states={len(seen)} transitions={edges} successful_drop_edges={drop_edges}')
  print('weakened guard witnesses=' + ','.join(f'{k}:{v}' for k, v in for_mutants.items()))
  # Every reachable cleanup state has an enabled rank-decreasing drop or finish.
  for s in seen:
    if s[0] == 'cleanup':
      assert any(oracle(s, op) != s for op in ('drop_a', 'drop_b', 'finish'))
  print('cleanup enabled-progress control passed; no scheduler fairness claim')


if __name__ == '__main__':
  main()
