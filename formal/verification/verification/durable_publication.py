"""Exhaustive safety check for two writers, two epochs and two immutable chunks.

A durable manifest is a bitset of committed operations. Each writer captures
the manifest and epoch before uploading one distinct chunk. A lost reply
can be resolved against durable history. A crash drops volatile requests and
replies. Collection protects both manifest roots and staged uploads. Single
atomic authority, no provider data loss, no epoch reuse, no liveness claim.
"""
from collections import deque
from typing import NamedTuple


class State(NamedTuple):
    epoch: int = 0
    manifest: int = 0
    chunks: int = 0
    acknowledged: int = 0
    pending: tuple = (None, None)
    replies: int = 0


def edges(s, bug):
    if not s.epoch:
        yield 'handoff', s._replace(epoch=1)
    yield 'crash', s._replace(pending=(None, None), replies=0)
    pinned = s.manifest
    for i, request in enumerate(s.pending):
        bit = 1 << i
        pending = list(s.pending)
        if request is None and not s.manifest & bit:
            pending[i] = (s.epoch, s.manifest)
            yield f'upload{i}', s._replace(chunks=s.chunks | bit, pending=tuple(pending))
        elif request is not None:
            pinned |= bit
            epoch, base = request
            pending[i] = None
            if (epoch == s.epoch or bug == 'no fence') and (
                    base == s.manifest or bug == 'no CAS'):
                yield f'publish{i}', s._replace(manifest=base | bit,
                    pending=tuple(pending), replies=s.replies | bit)
            yield f'abort{i}', s._replace(pending=tuple(pending))
            if bug == 'early ack':
                yield f'ack{i}', s._replace(acknowledged=s.acknowledged | bit)
        if s.replies & bit:
            yield f'ack{i}', s._replace(acknowledged=s.acknowledged | bit,
                                        replies=s.replies & ~bit)
        if s.manifest & bit:
            yield f'resolve{i}', s._replace(acknowledged=s.acknowledged | bit)
    yield 'collect', s._replace(chunks=s.chunks & (s.manifest if bug == 'no pin' else pinned))


def explore(bug=None):
    todo = deque([(State(), ())])
    seen = {State()}
    while todo:
        s, trace = todo.popleft()
        for event, t in edges(s, bug):
            path = trace + (event,)
            if event.startswith('publish') and s.pending[int(event[-1])][0] != s.epoch:
                return 'stale writer', path
            if s.manifest & ~t.manifest:
                return 'lost commit', path
            if t.acknowledged & ~t.manifest:
                return 'missing acknowledgement root', path
            if t.manifest & ~t.chunks:
                return 'missing chunk', path
            if t not in seen:
                seen.add(t)
                todo.append((t, path))
    return 'safe', len(seen)


if __name__ == '__main__':
    for bug, expected in [(None, 'safe'), ('no fence', 'stale writer'),
                          ('no CAS', 'lost commit'), ('no pin', 'missing chunk'),
                          ('early ack', 'missing acknowledgement root')]:
        outcome, witness = explore(bug)
        print(bug, outcome, witness)
        if outcome != expected:
            raise SystemExit(1)
