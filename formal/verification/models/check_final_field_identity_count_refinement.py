"""MODEL_ONLY: bounded identity-to-cardinality cleanup refinement, N=0..8."""
from collections import deque


def identity_step(state, event):
    phase, fields = state
    op, i = event
    valid = 0 <= i < len(fields)
    if phase == 0:
        if op == 'init' and valid and fields[i] == 0:
            return (0, fields[:i] + (1,) + fields[i+1:]), True
        if op == 'abort':
            return (1, fields), True
        if op == 'publish' and all(x == 1 for x in fields):
            return (3, fields), True
    elif phase == 1:
        if op == 'drop' and valid and fields[i] == 1:
            return (1, fields[:i] + (2,) + fields[i+1:]), True
        if op == 'finish' and 1 not in fields:
            return (2, fields), True
    return state, False


def projection(state):
    p, f = state
    return p, len(f) - f.count(0), f.count(2)


def count_step(state, n, op):
    p, a, d = state
    if p == 0 and op == 'init' and a < n:
        return p, a+1, d
    if p == 0 and op == 'abort':
        return 1, a, d
    if p == 0 and op == 'publish' and a == n:
        return 3, a, d
    if p == 1 and op == 'drop' and d < a:
        return p, a, d+1
    if p == 1 and op == 'finish' and a == d:
        return 2, a, d
    return state


def rank(s):
    p, a, d = s
    return a-d+1 if p == 1 else 0


def check(n):
    initial = (0, (0,)*n)
    seen, queue = {initial}, deque([initial])
    events = [(op, i) for op in ('init', 'drop') for i in range(-1, n+1)]
    events += [(op, -1) for op in ('abort', 'finish', 'publish')]
    edges = drops = finishes = denied_identity = 0
    while queue:
        state = queue.popleft()
        p, f = state
        a = projection(state)
        assert 0 <= a[2] <= a[1] <= n
        assert p != 0 or a[2] == 0
        assert p != 2 or a[1] == a[2]
        assert p != 3 or (a[1] == n and a[2] == 0)
        progress = False
        for op, i in events:
            nxt, accepted = identity_step(state, (op, i))
            # The abstract count transition requires independent field identity
            # admission. Invalid, duplicate or nonlive indices are stutters.
            identity_ok = (0 <= i < n and f[i] == (0 if op == 'init' else 1))
            effective = op if op not in ('init', 'drop') or identity_ok else 'reject'
            expected = count_step(a, n, effective)
            assert projection(nxt) == expected, (n, state, op, i, nxt, expected)
            assert accepted == (nxt != state)
            if op in ('init', 'drop') and not identity_ok:
                denied_identity += 1
                assert nxt == state
            if accepted and op in ('drop', 'finish'):
                progress = True
                assert rank(expected) == rank(a)-1
                drops += op == 'drop'
                finishes += op == 'finish'
            if p in (2, 3):
                assert nxt == state
            edges += 1
            if nxt not in seen:
                seen.add(nxt)
                queue.append(nxt)
        if p == 1:
            assert progress
    return len(seen), edges, drops, finishes, denied_identity


if __name__ == '__main__':
    totals = [0]*5
    for n in range(9):
        values = check(n)
        totals = [a+b for a,b in zip(totals, values)]
        print('N=%d states=%d transitions=%d drops=%d finishes=%d identity_denials=%d' % (n,*values))
    print('TOTAL states=%d transitions=%d drops=%d finishes=%d identity_denials=%d' % tuple(totals))
