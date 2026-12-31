"""MODEL_ONLY: finite relational CFG, one final field, no source lowering."""
from collections import deque
from itertools import product
from random import Random


def image(mask, rel):
  return ((rel & 3) if mask & 1 else 0) | ((rel >> 2) if mask & 2 else 0)


def worklist(entry, graph, reverse=False):
  n = len(graph)
  facts = list(entry)
  pending = deque(i for i, mask in enumerate(entry) if mask)
  queued = set(pending)
  changes = 0
  while pending:
    s = pending.pop() if reverse else pending.popleft()
    queued.remove(s)
    for t, rel in enumerate(graph[s]):
      new = facts[t] | image(facts[s], rel)
      if new == facts[t]:
        continue
      changes += (new ^ facts[t]).bit_count()
      facts[t] = new
      if t not in queued:
        pending.append(t)
        queued.add(t)
  assert changes <= 2 * n - sum(x.bit_count() for x in entry)
  return tuple(facts)


def oracle(entry, graph):
  seen = {(i, s) for i, mask in enumerate(entry) for s in range(2) if mask & (1 << s)}
  todo = list(seen)
  while todo:
    i, s = todo.pop()
    for j, rel in enumerate(graph[i]):
      for t in range(2):
        if rel & (1 << (2 * s + t)) and (j, t) not in seen:
          seen.add((j, t))
          todo.append((j, t))
  return tuple(sum(1 << s for s in range(2) if (i, s) in seen) for i in range(len(graph)))


def main():
  cases = 0
  for edges in product(range(16), repeat=4):
    graph = (edges[:2], edges[2:])
    for mask in range(4):
      entry = (mask, 0)
      expected = oracle(entry, graph)
      assert worklist(entry, graph) == expected
      assert worklist(entry, graph, True) == expected
      cases += 1
  print(f'exhaustive two-node CFGs: {cases} cases, {2 * cases} schedule comparisons')
  rng = Random(20261215)
  for _ in range(1000):
    n = rng.randrange(3, 9)
    graph = tuple(tuple(rng.randrange(16) for _ in range(n)) for _ in range(n))
    entry = tuple(rng.randrange(4) for _ in range(n))
    expected = oracle(entry, graph)
    assert worklist(entry, graph) == expected
    assert worklist(entry, graph, True) == expected
  print('larger seeded CFGs: 1000 cases, 2000 schedule comparisons')
  # Entry-only processing misses the initialized state returning along a cycle.
  graph = ((0, 2), (8, 0))
  assert oracle((1, 0), graph) == (3, 2)
  assert (1, image(1, 2)) != oracle((1, 0), graph)
  print('entry-only mutant rejected')


if __name__ == '__main__':
  main()
