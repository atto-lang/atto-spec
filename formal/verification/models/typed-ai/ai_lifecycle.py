"""Exhaustive finite abstraction of one request. Provider progress not assumed."""
from collections import deque
from dataclasses import dataclass, replace

@dataclass(frozen=True)
class State:
    status: str = "open"
    budget: int = 2
    attempts: int = 2
    epoch: int = 0
    lease: int = 1
    complete: bool = False

def transitions(s, mutant=False):
    if s.status != "open":
        if mutant and s.status == "cancelled":
            yield replace(s,status="committed")
        return
    yield replace(s,status="cancelled",lease=0)
    yield replace(s,status="deadline",lease=0)
    if s.budget:
        yield replace(s,budget=s.budget-1,complete=True)
    if s.attempts>1:
        yield replace(s,attempts=s.attempts-1,epoch=s.epoch+1,complete=False)
    if s.complete:
        yield replace(s,status="committed",lease=0)

def explore(mutant):
    seen={State()}
    queue=deque(seen)
    edges=0
    while queue:
        s=queue.popleft()
        if not (0<=s.budget<=2 and 1<=s.attempts<=2 and s.lease==int(s.status=="open")):
            return False,len(seen),edges
        for t in transitions(s,mutant):
            edges+=1
            if (s.status!="open" and t!=s) or t.budget>s.budget or t.attempts>s.attempts:
                return False,len(seen),edges
            if t not in seen:
                seen.add(t)
                queue.append(t)
    return True,len(seen),edges

if __name__=="__main__":
    good=explore(False)
    bad=explore(True)
    if not good[0] or bad[0]:
        raise SystemExit("unexpected model results")
    print(f"PASS {good[1]} states, {good[2]} edges; mutant rejected")
