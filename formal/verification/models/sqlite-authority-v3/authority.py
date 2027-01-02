"""Bounded host reference. HMAC keys are trusted test inputs, NOT a production consensus protocol."""
import hashlib
import hmac
import json
import re
import sqlite3
from contextlib import closing

MAX = (1 << 63) - 1
MEMBERS = ('n1', 'n2', 'n3')
GENESIS = '0' * 64
CONFIG = 'fixed-three-v2'
TOKEN = re.compile(r'[A-Za-z0-9_.-]{1,64}\Z')
HEX = re.compile(r'[0-9a-f]{64}\Z')
COMMON = {'kind','scope','config','term','index','prior','owner','epoch'}
FIELDS = {'grant':COMMON|{'next_owner','next_epoch'}, 'command':COMMON|{'client','id','delta'}}


def token(x): return type(x) is str and TOKEN.fullmatch(x) is not None

def number(x, low=1): return type(x) is int and low <= x <= MAX

def scope_ok(x): return type(x) is list and len(x)==5 and all(token(t) for t in x)

def hex_ok(x): return type(x) is str and HEX.fullmatch(x) is not None

def encode(x): return json.dumps(x, separators=(',', ':'), ensure_ascii=True, allow_nan=False).encode('ascii')


def entry_bytes(e):
    if type(e) is not dict or type(e.get('kind')) is not str or e['kind'] not in FIELDS or set(e)!=FIELDS[e['kind']]:
        raise ValueError('entry shape')
    if not scope_ok(e['scope']) or e['config']!=CONFIG or not all(number(e[k]) for k in ('term','index','epoch')) or not hex_ok(e['prior']) or e['owner'] not in MEMBERS:
        raise ValueError('entry fields')
    common=[str(e[k]) if k in ('term','index','epoch') else e[k] for k in ('kind','scope','config','term','index','prior','owner','epoch')]
    if e['kind']=='grant':
        if not number(e['next_epoch']) or e['next_owner'] not in MEMBERS: raise ValueError('grant fields')
        common += [e['next_owner'],str(e['next_epoch'])]
    else:
        if not token(e['client']) or not token(e['id']) or type(e['delta']) is not int or e['delta'] not in (-1,1): raise ValueError('command fields')
        common += [e['client'],e['id'],str(e['delta'])]
    return encode(['atto.authority.entry.v2',*common])


def digest(e): return hashlib.sha256(entry_bytes(e)).hexdigest()


def verify(e, records, keys):
    # Trusted, independently provisioned test keys. Production requires reviewed
    # signer provenance, consensus, key custody/rotation, and anti-equivocation.
    try:
        b=entry_bytes(e)
        if type(records) is not list or not 2<=len(records)<=3 or type(keys) is not dict or set(keys)!=set(MEMBERS): return False
        if any(type(k) is not bytes or len(k)!=32 for k in keys.values()) or len(set(keys.values()))!=len(MEMBERS): return False
        seen=set()
        for r in records:
            if type(r) is not dict or set(r)!={'member','mac'} or type(r['member']) is not str or r['member'] not in MEMBERS or r['member'] in seen or not hex_ok(r['mac']): return False
            expected=hmac.digest(keys[r['member']], b'atto.authority.commit.v2\0'+b, 'sha256').hex()
            if not hmac.compare_digest(expected,r['mac']): return False
            seen.add(r['member'])
        return True
    except (ValueError,TypeError,KeyError,OverflowError): return False


def connect(path):
    db=sqlite3.connect(path, isolation_level=None,timeout=10)
    if db.execute('PRAGMA journal_mode=WAL').fetchone()[0]!='wal': db.close(); raise RuntimeError('WAL required')
    db.execute('PRAGMA synchronous=FULL')
    db.execute('PRAGMA foreign_keys=ON')
    return db


def initialize(path,scope):
    if not scope_ok(scope): raise ValueError('scope')
    with closing(connect(path)) as db:
        db.executescript('''CREATE TABLE authority(scope TEXT PRIMARY KEY,term INTEGER NOT NULL CHECK(term>0),epoch INTEGER NOT NULL CHECK(epoch>0),owner TEXT NOT NULL,idx INTEGER NOT NULL CHECK(idx>=0),prefix TEXT NOT NULL,value INTEGER NOT NULL) STRICT;
        CREATE TABLE receipt(scope TEXT NOT NULL REFERENCES authority(scope),client TEXT NOT NULL,op TEXT NOT NULL,delta INTEGER NOT NULL CHECK(delta IN(-1,1)),result INTEGER NOT NULL,PRIMARY KEY(scope,client,op)) STRICT;
        CREATE TABLE outbox(scope TEXT NOT NULL,client TEXT NOT NULL,op TEXT NOT NULL,result INTEGER NOT NULL,PRIMARY KEY(scope,client,op),FOREIGN KEY(scope,client,op) REFERENCES receipt(scope,client,op)) STRICT;
        CREATE TABLE journal(scope TEXT NOT NULL REFERENCES authority(scope),idx INTEGER NOT NULL,entry TEXT NOT NULL,certificate TEXT NOT NULL,PRIMARY KEY(scope,idx)) STRICT;''')
        db.execute('INSERT INTO authority VALUES(?,1,1,?,0,?,0)',(encode(scope).decode(),'n1',GENESIS))


def apply(path,e,certificate,keys, fault=None):
    # Fault hooks are fixture-only. No remote API exposes them.
    if not verify(e,certificate,keys): return ('reject','certificate')
    sk=encode(e['scope']).decode(); d=digest(e)
    import os
    def crash(at):
        if fault==at: os._exit(73)
    with closing(connect(path)) as db:
        db.execute('BEGIN IMMEDIATE')
        try:
            def reject(reason): db.execute('ROLLBACK'); return ('reject',reason)
            row=db.execute('SELECT term,epoch,owner,idx,prefix,value FROM authority WHERE scope=?',(sk,)).fetchone()
            if row is None: return reject('scope')
            term,epoch,owner,idx,prefix,value=row
            if e['epoch']!=epoch or e['owner']!=owner: return reject('fence')
            if idx==MAX or e['index']!=idx+1 or e['prior']!=prefix: return reject('prefix')
            if e['kind']=='grant':
                if e['term']<=term or epoch==MAX or e['next_epoch']!=epoch+1: return reject('grant')
                term,epoch,owner=e['term'],e['next_epoch'],e['next_owner']; result='grant'
            else:
                if e['term']!=term: return reject('term')
                key=(sk,e['client'],e['id']); old=db.execute('SELECT delta,result FROM receipt WHERE scope=? AND client=? AND op=?',key).fetchone()
                if old and old[0]!=e['delta']: return reject('conflict')
                if not old:
                    value+=e['delta']
                    if not -MAX-1<=value<=MAX: return reject('overflow')
                result=old[1] if old else value
            db.execute('UPDATE authority SET term=?,epoch=?,owner=?,idx=?,prefix=?,value=? WHERE scope=?',(term,epoch,owner,e['index'],d,value,sk))
            crash('state')
            if e['kind']=='command' and not old:
                db.execute('INSERT INTO receipt VALUES(?,?,?,?,?)',(*key,e['delta'],result)); crash('receipt')
                db.execute('INSERT INTO outbox VALUES(?,?,?,?)',(*key,result)); crash('outbox')
            db.execute('INSERT INTO journal VALUES(?,?,?,?)',(sk,e['index'],encode(e).decode(),encode(certificate).decode())); crash('journal')
            db.execute('COMMIT'); crash('commit')
            return ('ok',result)
        except BaseException:
            if db.in_transaction: db.execute('ROLLBACK')
            raise


def snapshot(path):
    with closing(connect(path)) as db:
        db.execute('BEGIN')
        return tuple(db.execute('SELECT * FROM '+t+' ORDER BY 1,2,3').fetchall() for t in ('authority','receipt','outbox','journal'))


def next_entry(path,kind,**fields):
    s=snapshot(path)[0][0]; scope,term,epoch,owner,idx,prefix,_=s
    return dict(kind=kind,scope=json.loads(scope),config=CONFIG,term=term,epoch=epoch,owner=owner,index=idx+1,prior=prefix) | fields
