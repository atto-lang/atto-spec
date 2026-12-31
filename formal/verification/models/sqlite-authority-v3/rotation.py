"""Test-only signer rotation reference; trusted supervisor and unique nonrollbackable store assumed."""
import hashlib, hmac, os, sqlite3
from contextlib import closing
from pathlib import Path
import authority as a


def connect(path):
    db = sqlite3.connect(Path(path).resolve().as_uri()+'?mode=rw', uri=True, isolation_level=None, timeout=10)
    if db.execute('PRAGMA journal_mode=WAL').fetchone()[0] != 'wal':
        db.close(); raise RuntimeError('WAL required')
    db.execute('PRAGMA synchronous=FULL')
    return db


def key_ok(k): return type(k) is bytes and len(k)==32

def key_hash(k): return hashlib.sha256(k).hexdigest()

def provision(path, member, key):
    if member not in a.MEMBERS or not key_ok(key): raise ValueError('identity')
    fd=os.open(path, os.O_CREAT|os.O_EXCL|os.O_WRONLY, 0o600); os.close(fd)
    with closing(connect(path)) as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE identity(member TEXT PRIMARY KEY,generation INTEGER NOT NULL CHECK(generation>0),key_hash TEXT NOT NULL) STRICT')
        db.execute('CREATE TABLE used_key(key_hash TEXT PRIMARY KEY) STRICT')
        db.execute('CREATE TABLE decision(scope TEXT NOT NULL,config TEXT NOT NULL,idx INTEGER NOT NULL,binding BLOB NOT NULL,PRIMARY KEY(scope,config,idx)) STRICT')
        db.execute('INSERT INTO identity VALUES(?,1,?)',(member,key_hash(key)))
        db.execute('INSERT INTO used_key VALUES(?)',(key_hash(key),))
        db.execute('COMMIT')


def crash(fault, point):
    if fault==point: os._exit(73)


def rotate(path, member, old_generation, old_key, new_key, fault=None):
    # This function is a trusted supervisor fixture, NOT authorization by possession of an old key.
    if member not in a.MEMBERS or not a.number(old_generation) or old_generation==a.MAX or not key_ok(old_key) or not key_ok(new_key): return False
    with closing(connect(path)) as db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT * FROM identity').fetchall()!=[(member,old_generation,key_hash(old_key))] or db.execute('SELECT 1 FROM used_key WHERE key_hash=?',(key_hash(new_key),)).fetchone():
            db.execute('ROLLBACK'); return False
        db.execute('INSERT INTO used_key VALUES(?)',(key_hash(new_key),))
        db.execute('UPDATE identity SET generation=?,key_hash=?',(old_generation+1,key_hash(new_key)))
        crash(fault,'before_commit')
        db.execute('COMMIT'); crash(fault,'after_commit')
        return True


def signing_bytes(member,generation,entry):
    return b'atto.authority.rotating-commit.v1\0'+a.encode([member,str(generation)])+b'\0'+a.entry_bytes(entry)


def sign(path, member, generation, key, entry, fault=None):
    if member not in a.MEMBERS or not a.number(generation) or not key_ok(key): return None
    try: b=a.entry_bytes(entry)
    except (ValueError,TypeError,KeyError): return None
    with closing(connect(path)) as db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT * FROM identity').fetchall()!=[(member,generation,key_hash(key))]:
            db.execute('ROLLBACK'); return None
        slot=(a.encode(entry['scope']).decode(),entry['config'],entry['index'])
        old=db.execute('SELECT binding FROM decision WHERE scope=? AND config=? AND idx=?',slot).fetchone()
        if old and old[0]!=b:
            db.execute('ROLLBACK'); return None
        if not old: db.execute('INSERT INTO decision VALUES(?,?,?,?)',(*slot,b))
        crash(fault,'before_commit')
        db.execute('COMMIT'); crash(fault,'after_commit')
        return dict(member=member,generation=generation,mac=hmac.digest(key,signing_bytes(member,generation,entry),'sha256').hex())


def verify(entry,records,registry):
    """Registry is independently trusted current member -> (generation, key). No historical validation."""
    try:
        if type(registry) is not dict or set(registry)!=set(a.MEMBERS): return False
        if any(type(v) is not tuple or len(v)!=2 or not a.number(v[0]) or not key_ok(v[1]) for v in registry.values()): return False
        if len({v[1] for v in registry.values()})!=len(a.MEMBERS): return False
        if type(records) is not list or not 2<=len(records)<=3: return False
        seen=set()
        for r in records:
            if type(r) is not dict or set(r)!={'member','generation','mac'}: return False
            m,g=r['member'],r['generation']
            if type(m) is not str or m not in registry or m in seen or not a.number(g) or g!=registry[m][0] or not a.hex_ok(r['mac']): return False
            if not hmac.compare_digest(r['mac'],hmac.digest(registry[m][1],signing_bytes(m,g,entry),'sha256').hex()): return False
            seen.add(m)
        return True
    except (ValueError,TypeError,KeyError,OverflowError): return False
