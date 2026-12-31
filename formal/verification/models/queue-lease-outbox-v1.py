"""Local SQLite transactional outbox reference; not a broker/guest implementation."""
import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path


def connect(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=10)
    db.execute('PRAGMA foreign_keys=ON')
    assert db.execute('PRAGMA journal_mode=WAL').fetchone()[0] == 'wal'
    db.execute('PRAGMA synchronous=FULL')
    return db


def initialize(db):
    db.executescript('''
    CREATE TABLE delivery(id INTEGER PRIMARY KEY, epoch INTEGER NOT NULL,
      deadline INTEGER NOT NULL, done INTEGER NOT NULL CHECK(done IN (0,1)));
    CREATE TABLE outbox(id INTEGER PRIMARY KEY REFERENCES delivery(id),
      epoch INTEGER NOT NULL, payload TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0 CHECK(sent IN (0,1)));
    INSERT INTO delivery VALUES(1,2,10,0),(2,1,20,0);
    ''')


def state(db):
    return (db.execute('SELECT * FROM delivery ORDER BY id').fetchall(),
            db.execute('SELECT * FROM outbox ORDER BY id').fetchall())


def complete(db, ident, epoch, now, cut='', mutant=''):
    db.execute('BEGIN IMMEDIATE')
    try:
        row = db.execute('SELECT epoch,deadline,done FROM delivery WHERE id=?',(ident,)).fetchone()
        if row is None or row[2] or (epoch != row[0] and mutant != 'ignore_epoch') or now >= row[1] or now < 0:
            db.execute('ROLLBACK')
            return False
        db.execute('UPDATE delivery SET done=1 WHERE id=?',(ident,))
        if cut == 'between': os._exit(91)
        if mutant != 'omit_outbox':
            db.execute('INSERT INTO outbox(id,epoch,payload) VALUES(?,?,?)',(ident,epoch,'result'))
        if cut == 'before': os._exit(92)
        db.execute('COMMIT')
        if cut == 'after': os._exit(93)
        return True
    except BaseException:
        if db.in_transaction: db.execute('ROLLBACK')
        raise


def ack(db, ident, epoch, cut='', mutant=''):
    db.execute('BEGIN IMMEDIATE')
    try:
        if mutant == 'ignore_ack_epoch':
            cur = db.execute('UPDATE outbox SET sent=1 WHERE id=? AND sent=0',(ident,))
        else:
            cur = db.execute('UPDATE outbox SET sent=1 WHERE id=? AND epoch=? AND sent=0',(ident,epoch))
        if cut == 'before': os._exit(92)
        db.execute('COMMIT')
        if cut == 'after': os._exit(93)
        return cur.rowcount == 1
    except BaseException:
        if db.in_transaction: db.execute('ROLLBACK')
        raise


def invariant(db):
    deliveries, outbox = state(db)
    assert {(i,e) for i,e,_,done in deliveries if done} == {(i,e) for i,e,_,_ in outbox}
    assert db.execute('PRAGMA integrity_check').fetchone() == ('ok',)
    assert db.execute('PRAGMA foreign_key_check').fetchall() == []


def child(path, op, ident, epoch, cut=''):
    return subprocess.Popen([sys.executable,__file__,str(path),op,str(ident),str(epoch),cut],
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def finish(proc):
    out,err = proc.communicate(timeout=15)
    assert not err,err
    return proc.returncode,out.strip()


def main():
    if len(sys.argv) > 1:
        _,path,op,ident,epoch,cut = sys.argv
        with connect(path) as db:
            result = complete(db,int(ident),int(epoch),5,cut) if op=='complete' else ack(db,int(ident),int(epoch),cut)
            print(int(result))
        return
    crash=0; contests=0; rejects=0; mutants=0
    with tempfile.TemporaryDirectory() as tmp:
        def fresh(name):
            path=Path(tmp)/(name+'.db'); db=connect(path); initialize(db); return path,db
        for ident,epoch in ((1,2),(2,1)):
            for cut,code in (('between',91),('before',92),('after',93)):
                path,db=fresh(f'complete-{ident}-{cut}'); old=state(db); db.close()
                assert finish(child(path,'complete',ident,epoch,cut))==(code,'')
                db=connect(path); invariant(db)
                if cut=='after':
                    assert not complete(db,ident,epoch,5)
                else:
                    assert state(db)==old and complete(db,ident,epoch,5)
                assert state(db)[1]==[(ident,epoch,'result',0)]
                assert next(x for x in state(db)[0] if x[0]!=ident)==next(x for x in old[0] if x[0]!=ident)
                invariant(db); db.close(); crash+=1
            for cut,code in (('before',92),('after',93)):
                path,db=fresh(f'ack-{ident}-{cut}'); assert complete(db,ident,epoch,5); db.close()
                assert finish(child(path,'ack',ident,epoch,cut))==(code,'')
                db=connect(path); invariant(db)
                assert state(db)[1]==[(ident,epoch,'result',int(cut=='after'))]
                assert ack(db,ident,epoch)==(cut=='before')
                assert not ack(db,ident,epoch)
                invariant(db); db.close(); crash+=1
        for i in range(16):
            path,db=fresh(f'contest-{i}'); db.close()
            a,b=child(path,'complete',1,2),child(path,'complete',1,2)
            assert sorted([finish(a),finish(b)])==[(0,'0'),(0,'1')]
            db=connect(path); invariant(db); assert state(db)[1]==[(1,2,'result',0)]; db.close(); contests+=1
        path,db=fresh('denials'); old=state(db)
        for args in ((1,1,5),(1,2,10),(1,2,11),(1,2,-1),(3,2,5)):
            assert not complete(db,*args) and state(db)==old; rejects+=1
        assert not ack(db,1,2) and state(db)==old; rejects+=1
        assert complete(db,1,2,5); old=state(db)
        assert not ack(db,1,1) and state(db)==old; rejects+=1
        assert not complete(db,1,2,5) and state(db)==old; rejects+=1
        invariant(db); db.close()
        for defect in ('omit_outbox','ignore_epoch','ignore_ack_epoch'):
            path,db=fresh(defect)
            if defect=='ignore_ack_epoch':
                assert complete(db,1,2,5); old=state(db)
                assert ack(db,1,1,mutant=defect) and state(db)!=old
            else:
                assert complete(db,1,1 if defect=='ignore_epoch' else 2,5,mutant=defect)
                try: invariant(db)
                except AssertionError: pass
                else: raise AssertionError('mutant survived: '+defect)
            db.close(); mutants+=1
    assert (crash,contests,rejects,mutants)==(10,16,8,3)
    print(f'OUTBOX_REFERENCE_PASS crash={crash} contests={contests} denials={rejects} mutants={mutants} sqlite={sqlite3.sqlite_version}')

if __name__=='__main__': main()
