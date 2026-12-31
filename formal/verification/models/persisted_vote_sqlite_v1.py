"""Process-crash fixture for a single durable voter; not a Raft implementation."""
import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def connect(path):
    db = sqlite3.connect(path, timeout=10, isolation_level=None)
    require(db.execute('PRAGMA journal_mode=WAL').fetchone()[0] == 'wal', 'WAL required')
    db.execute('PRAGMA synchronous=FULL')
    require(db.execute('PRAGMA synchronous').fetchone()[0] == 2, 'FULL required')
    return db


def worker(path, term, candidate, fault):
    with connect(path) as db:
        db.execute('BEGIN IMMEDIATE')
        old_term, old_vote = db.execute('SELECT term, candidate FROM vote WHERE id=1').fetchone()
        yes = term > old_term or (term == old_term and candidate == old_vote)
        if yes and term > old_term:
            db.execute('UPDATE vote SET term=?, candidate=? WHERE id=1', (term, candidate))
        if fault == 'early-reply-mutant' and yes:
            print('YES', flush=True)
            os._exit(73)
        if fault == 'before-commit':
            os._exit(73)
        db.execute('COMMIT')
        if fault == 'after-commit':
            os._exit(73)
        print('YES' if yes else 'NO', flush=True)
        if fault == 'after-reply':
            os._exit(73)


def init(path):
    with connect(path) as db:
        db.execute('CREATE TABLE vote(id INTEGER PRIMARY KEY CHECK(id=1), term INTEGER NOT NULL, candidate TEXT NOT NULL)')
        db.execute("INSERT INTO vote VALUES(1, 0, '')")


def launch(path, term, candidate, fault='none'):
    return subprocess.Popen([sys.executable, '-I', __file__, 'worker', str(path), str(term), candidate, fault], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def finish(p, fault='none'):
    try:
        out, err = p.communicate(timeout=15)
    except subprocess.TimeoutExpired:
        p.kill()
        p.communicate()
        raise
    require(p.returncode == (0 if fault == 'none' else 73), f'worker exit {p.returncode}: {err}')
    return out.strip()


def request(path, term, candidate, fault='none'):
    return finish(launch(path, term, candidate, fault), fault)


def main():
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for fault, first, rival in [('before-commit', '', 'YES'), ('after-commit', '', 'NO'), ('after-reply', 'YES', 'NO')]:
            path = root / (fault + '.db')
            init(path)
            require(request(path, 1, 'a', fault) == first, 'incorrect reply boundary')
            require(request(path, 1, 'b') == rival, 'incorrect recovered vote')
            winner = 'b' if rival == 'YES' else 'a'
            require(request(path, 1, winner) == 'YES', 'retry lost durable vote')
            require(request(path, 2, 'c') == 'YES', 'higher term rejected')
            require(request(path, 1, winner) == 'NO', 'stale term accepted')
        for i in range(16):
            path = root / f'race-{i}.db'
            init(path)
            a, b = launch(path, 1, 'a'), launch(path, 1, 'b')
            replies = [finish(a), finish(b)]
            require(sorted(replies) == ['NO', 'YES'], 'competing same-term votes accepted')
            winner = 'a' if replies[0] == 'YES' else 'b'
            require(request(path, 1, winner) == 'YES', 'winner did not persist')
        # Negative control: one shared voter replies before commit, dies, then votes again.
        paths = [root / f'mutant-{i}.db' for i in range(3)]
        for path in paths:
            init(path)
        left = {0} if request(paths[0], 1, 'a', 'early-reply-mutant') == 'YES' else set()
        if request(paths[1], 1, 'a') == 'YES':
            left.add(1)
        right = {i for i in (0, 2) if request(paths[i], 1, 'b') == 'YES'}
        require(len(left) == len(right) == 2 and left & right == {0}, 'negative control did not produce two certificates')
    print(f'PASS sqlite={sqlite3.sqlite_version} crash_boundaries=3 competing_process_trials=16 negative_controls=1')


if __name__ == '__main__':
    if len(sys.argv) > 1:
        worker(sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5])
    else:
        main()
