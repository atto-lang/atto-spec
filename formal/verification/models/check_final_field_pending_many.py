"""MODEL_ONLY: exhaustive identity/count correspondence for bounded pending cleanup."""
from collections import deque


def counts(fields):
    # 0 absent, 1 live, 2 pending, 3 destroyed
    return sum(x != 0 for x in fields), fields.count(3), fields.count(2)


def step(state, event, cap):
    phase, fields = state
    op, i = event
    if op == 'abort' and phase == 0:
        return 1, fields
    if op == 'cancel' and phase == 0:
        return 1, fields
    if op == 'publish' and phase == 0 and all(x == 1 for x in fields):
        return 3, fields
    if op == 'finish' and phase == 1 and all(x in (0, 3) for x in fields):
        return 2, fields
    if 0 <= i < len(fields):
        old = fields[i]
        target = None
        if phase == 0 and op == 'init' and old == 0:
            target = 1
        elif phase == 1 and op == 'start' and old == 1 and fields.count(2) < cap:
            target = 2
        elif phase == 1 and op == 'ack' and old == 2:
            target = 3
        if target is not None:
            return phase, fields[:i] + (target,) + fields[i+1:]
    return state


def abstract_step(state, event, cap, n, identity):
    q, a, d, p = state
    op, _ = event
    if q == 0 and op == 'init' and identity and a < n:
        return q, a+1, d, p
    if q == 0 and op in ('abort', 'cancel'):
        return 1, a, d, p
    if q == 1 and op == 'start' and identity and d+p < a and p < cap:
        return q, a, d, p+1
    if q == 1 and op == 'ack' and identity and p > 0:
        return q, a, d+1, p-1
    if q == 1 and op == 'finish' and a == d and p == 0:
        return 2, a, d, p
    if q == 0 and op == 'publish' and a == n:
        return 3, a, d, p
    return state


def check(n, cap):
    initial = (0, (0,)*n)
    seen, queue = {initial}, deque([initial])
    events = [(op, i) for op in ('init', 'start', 'ack') for i in range(-1, n+1)]
    events += [(op, -1) for op in ('abort', 'cancel', 'finish', 'publish')]
    edges = multi = starts = acks = 0
    while queue:
        state = queue.popleft()
        q, f = state
        a, d, p = counts(f)
        assert 0 <= d+p <= a <= n and 0 <= p <= cap
        multi += p > 1
        for op, i in events:
            required = {'init': 0, 'start': 1, 'ack': 2}.get(op)
            identity = required is not None and 0 <= i < n and f[i] == required
            nxt = step(state, (op, i), cap)
            expected = abstract_step((q, a, d, p), (op, i), cap, n, identity)
            assert (nxt[0], *counts(nxt[1])) == expected
            if nxt != state and op in ('start', 'ack', 'finish'):
                _, na, nd, np = expected
                before = 2*(a-d)+1-p
                after = 2*(na-nd)+1-np if nxt[0] == 1 else 0
                assert after == before-1
                starts += op == 'start'
                acks += op == 'ack'
            if nxt not in seen:
                seen.add(nxt)
                queue.append(nxt)
            edges += 1
    return len(seen), edges, multi, starts, acks


if __name__ == '__main__':
    total = [0]*5
    for n in range(7):
        for cap in range(1, 4):
            total = [a+b for a,b in zip(total, check(n, cap))]
    assert total[2] > 0
    print('TOTAL states=%d transitions=%d multi_pending_states=%d starts=%d acks=%d' % tuple(total))
