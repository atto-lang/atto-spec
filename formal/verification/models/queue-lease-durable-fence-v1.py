"""SQLite host reference: durable generation/version fencing, not guest parity."""
import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

MAX = (1 << 64) - 1

def wire(n):
    return n.to_bytes(8, 'big')

def number(b):
    assert type(b) is bytes and len(b) == 8
    return int.from_bytes(b, 'big')

def connect(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=5)
    assert db.execute('PRAGMA journal_mode=WAL').fetchone()[0] == 'wal'
    db.execute('PRAGMA synchronous=FULL')
    return db

def initialize(db, g=1, v=0):
    db.execute('CREATE TABLE slots(id INTEGER PRIMARY KEY, g BLOB NOT NULL CHECK(typeof(g)=\'blob\' AND length(g)=8 AND g<>zeroblob(8)), v BLOB NOT NULL CHECK(typeof(v)=\'blob\' AND length(v)=8), payload INTEGER NOT NULL)')
    db.executemany('INSERT INTO slots VALUES(?,?,?,?)', [(1,wire(g),wire(v),7),(2,wire(1),wire(0),99)])

def snapshot(db, slot=1):
    g,v,p = db.execute('SELECT g,v,payload FROM slots WHERE id=?',(slot,)).fetchone()
    return number(g),number(v),p

def transition(db, op, expected, crash=None):
    # The transaction is the serialization boundary. Quiescence/eligibility
    # are assumed established externally; this is not a production lease API.
    db.execute('BEGIN IMMEDIATE')
    try:
        g,v,p = snapshot(db)
        if (g,v) != expected or (op=='publish' and v==MAX) or (op=='recycle' and g==MAX):
            db.execute('ROLLBACK')
            return False
        assert op in ('publish','recycle')
        nxt = (g,v+1,8) if op=='publish' else (g+1,0,0)
        cur = db.execute('UPDATE slots SET g=?,v=?,payload=? WHERE id=1 AND g=? AND v=?', (wire(nxt[0]),wire(nxt[1]),nxt[2],wire(g),wire(v)))
        assert cur.rowcount == 1
        if crash=='before': os._exit(91)
        db.execute('COMMIT')
        if crash=='after': os._exit(92)
        return True
    except BaseException:
        if db.in_transaction: db.execute('ROLLBACK')
        raise

def main():
    if len(sys.argv)>1:
        _,path,op,g,v,cut = sys.argv
        transition(connect(path),op,(int(g),int(v)),cut)
        raise AssertionError('crash point not reached')
    crashes=0
    with tempfile.TemporaryDirectory() as tmp:
        for i,(g,v) in enumerate([(1,0),(1,MAX-1),(MAX-1,0)]):
            for op in ('publish','recycle'):
                for cut in ('before','after'):
                    path=Path(tmp)/f'{i}-{op}-{cut}.db'
                    db=connect(path); initialize(db,g,v); db.close()
                    p=subprocess.run([sys.executable,__file__,str(path),op,str(g),str(v),cut],check=False)
                    assert p.returncode == (91 if cut=='before' else 92),p.returncode
                    db=connect(path)
                    want=(g,v,7) if cut=='before' else ((g,v+1,8) if op=='publish' else (g+1,0,0))
                    assert snapshot(db)==want
                    assert snapshot(db,2)==(1,0,99)
                    if cut=='after':
                        assert not transition(db,op,(g,v))
                        assert snapshot(db)==want
                    else:
                        assert transition(db,op,(g,v))
                        assert snapshot(db)==((g,v+1,8) if op=='publish' else (g+1,0,0))
                    assert db.execute('PRAGMA integrity_check').fetchone()==('ok',)
                    db.close(); crashes+=1
        # Check terminal exhaustion and independent connections with a stale snapshot.
        db=connect(Path(tmp)/'limits.db'); initialize(db,MAX,MAX)
        assert not transition(db,'publish',(MAX,MAX))
        assert not transition(db,'recycle',(MAX,MAX))
        assert snapshot(db)==(MAX,MAX,7); db.close()
        path=Path(tmp)/'peers.db'; a=connect(path); initialize(a); b=connect(path)
        stale=snapshot(b)[:2]; assert transition(a,'recycle',stale)
        assert not transition(b,'publish',stale)
        assert snapshot(b)==(2,0,0) and snapshot(b,2)==(1,0,99)
        a.close(); b.close()
    print(f'SQLITE_DURABLE_FENCE_PASS crash_cases={crashes} exhaustion=2 stale_peer=1 sqlite={sqlite3.sqlite_version}')

if __name__=='__main__': main()
