"""Conservative durable signer fixture; no consensus, liveness or rollback proof."""
import hashlib
import hmac
import os
import sqlite3
from contextlib import closing
from pathlib import Path
import authority as a


def validate_keys(keys):
    return (type(keys) is dict and set(keys)==set(a.MEMBERS)
            and all(type(k) is bytes and len(k)==32 for k in keys.values())
            and len(set(keys.values()))==len(a.MEMBERS))


def connect(path):
    db=sqlite3.connect(Path(path).resolve().as_uri()+'?mode=rw',uri=True,isolation_level=None,timeout=10)
    if db.execute('PRAGMA journal_mode=WAL').fetchone()[0]!='wal':
        db.close(); raise RuntimeError('WAL required')
    db.execute('PRAGMA synchronous=FULL')
    return db


def provision(path,member,key):
    if member not in a.MEMBERS or type(key) is not bytes or len(key)!=32:
        raise ValueError('signer identity')
    # Never silently recreate an existing signer database.
    fd=os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600); os.close(fd)
    with closing(connect(path)) as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE identity(member TEXT PRIMARY KEY,key_hash TEXT NOT NULL) STRICT')
        db.execute('CREATE TABLE decision(scope TEXT NOT NULL,config TEXT NOT NULL,idx INTEGER NOT NULL,binding BLOB NOT NULL,PRIMARY KEY(scope,config,idx)) STRICT')
        db.execute('INSERT INTO identity VALUES(?,?)',(member,hashlib.sha256(key).hexdigest()))
        db.execute('COMMIT')


def sign(path,member,key,entry,fault=None):
    # Conservative: never sign two distinct entries for a scope/config/index,
    # even in different terms. May sacrifice progress after an abandoned vote.
    if member not in a.MEMBERS or type(key) is not bytes or len(key)!=32:
        return None
    try: b=a.entry_bytes(entry)
    except (ValueError,TypeError,KeyError): return None
    def crash(point):
        if fault==point: os._exit(73)
    with closing(connect(path)) as db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT member,key_hash FROM identity').fetchall()!=[(member,hashlib.sha256(key).hexdigest())]:
            db.execute('ROLLBACK'); return None
        k=(a.encode(entry['scope']).decode(),entry['config'],entry['index'])
        old=db.execute('SELECT binding FROM decision WHERE scope=? AND config=? AND idx=?',k).fetchone()
        if old and old[0]!=b:
            db.execute('ROLLBACK'); return None
        if not old: db.execute('INSERT INTO decision VALUES(?,?,?,?)',(*k,b))
        crash('before_commit')
        db.execute('COMMIT')
        crash('after_commit')
        return {'member':member,'mac':hmac.digest(key,b'atto.authority.commit.v2\0'+b,'sha256').hex()}
