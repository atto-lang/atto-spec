"""MODEL_ONLY: exhaustive three-node DATA effect graph decision refinement."""
from itertools import product

N = 3
MASK = (1 << N) - 1
UNKNOWN = 1 << N


def worklist(edges, roots, labels, allowed, initializer=0):
    if initializer and initializer != allowed:
        return False
    seen = 0
    work = roots
    while work:
        bit = work & -work
        work ^= bit
        if bit == UNKNOWN:
            return False
        if seen & bit:
            continue
        seen |= bit
        i = bit.bit_length() - 1
        if labels[i] and labels[i] != allowed:
            return False
        work |= edges[i] & ~seen
    return True


def closure(edges):
    # Independent Floyd-Warshall closure, including a distinct unknown node.
    rows = [((1 << i) | edges[i]) for i in range(N)] + [UNKNOWN]
    for k in range(N + 1):
        for i in range(N + 1):
            if rows[i] & (1 << k):
                rows[i] |= rows[k]
    return rows


def oracle(rows, roots, labels, allowed, initializer=0):
    reachable = 0
    for i in range(N + 1):
        if roots & (1 << i):
            reachable |= rows[i]
    forbidden = UNKNOWN
    for i, label in enumerate(labels):
        if label and label != allowed:
            forbidden |= 1 << i
    return not (reachable & forbidden or initializer and initializer != allowed)


def main():
    checked = accepted = denied = 0
    for edges in product(range(1 << (N + 1)), repeat=N):
        rows = closure(edges)
        for roots in range(1 << (N + 1)):
            for labels in product(range(3), repeat=N):
                for allowed in range(3):
                    actual = worklist(edges, roots, labels, allowed)
                    assert actual == oracle(rows, roots, labels, allowed)
                    checked += 1
                    accepted += actual
                    denied += not actual
    # Direct initializer effects, initializer call roots, cycles, unreachable
    # offending functions and opaque edges are independent positive/negative controls.
    assert not worklist((0, 0, 0), 0, (0, 0, 0), 0, 1)
    assert worklist((0, 0, 0), 0, (0, 0, 0), 1, 1)
    assert not worklist((2, 4, 0), 1, (0, 0, 1), 0)
    assert worklist((2, 1, 0), 1, (1, 1, 2), 1)
    assert not worklist((2, UNKNOWN, 0), 1, (0, 0, 0), 0)
    assert worklist((0, UNKNOWN, 0), 1, (0, 0, 0), 0)
    assert not worklist((0, 0, 0), UNKNOWN, (0, 0, 0), 0)
    assert worklist((0, 0, 0), 0, (1, 2, 1), 0)
    print(f'ACTOR_DATA_EFFECT_MODEL cases={checked} accepted={accepted} denied={denied} controls=8')


if __name__ == '__main__':
    main()
