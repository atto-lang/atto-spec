"""Bounded abstract fencing/dedup model; not a Raft implementation."""
from itertools import product

def step(s, op, broken=False):
    epoch, value, seen = s
    kind, token, request = op
    if kind == "elect":
        return (epoch + 1, value, seen) if token == epoch else s
    if kind == "write" and (broken or token == epoch) and request not in seen:
        return (epoch, value + 1, seen | {request})
    return s

def verify(broken=False):
    states = {(1, 0, frozenset())}
    checks = 0
    for _ in range(5):
        nxt = set()
        for s in states:
            for op in product(("elect", "write"), range(1, 7), range(3)):
                t = step(s, op, broken)
                assert t[0] >= s[0]
                assert t[1] == len(t[2])
                if op[0] == "write" and (op[1] != s[0] or op[2] in s[2]):
                    assert t == s, "stale or duplicate write changed state"
                nxt.add(t)
                checks += 1
        states = nxt
    return checks

if __name__ == "__main__":
    print("transition checks:", verify())
    try:
        verify(True)
    except AssertionError:
        print("negative control detected")
    else:
        raise AssertionError("negative control escaped")
