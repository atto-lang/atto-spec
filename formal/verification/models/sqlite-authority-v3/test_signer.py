import json, pathlib, subprocess, sys, tempfile, itertools, hmac
import authority as a
import signer as s
import hashlib
KEYS={m:hashlib.sha256(('TEST-ONLY:'+m).encode()).digest() for m in a.MEMBERS}
SCOPE=['tenant','cluster','namespace','actor','incarnation']
def require(x,msg):
    if not x: raise AssertionError(msg)


def entry(**extra):
    return dict(kind='command',scope=SCOPE,config=a.CONFIG,term=1,index=1,prior=a.GENESIS,owner='n1',epoch=1,client='c',id='x',delta=1)|extra


def launch(p,m,e,fault='-'):
    return subprocess.Popen([sys.executable,__file__,'worker',str(p),m,json.dumps(e),fault],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)


def finish(p,code=0):
    try: out,err=p.communicate(timeout=20)
    except subprocess.TimeoutExpired: p.kill();p.communicate();raise
    require(p.returncode==code,err);return json.loads(out) if out else None


def run():
    x,y=entry(),entry(term=2,delta=-1)
    with tempfile.TemporaryDirectory() as tmp:
        root=pathlib.Path(tmp)
        for fault in ('before_commit','after_commit','after_reply'):
            p=root/fault;s.provision(p,'n1',KEYS['n1'])
            out=finish(launch(p,'n1',x,fault),73)
            if fault=='before_commit': require(out is None and s.sign(p,'n1',KEYS['n1'],y) is not None,'rollback')
            else:
                require((out is not None)==(fault=='after_reply'),'reply boundary')
                require(s.sign(p,'n1',KEYS['n1'],y) is None,'equivocation after restart')
                require(s.sign(p,'n1',KEYS['n1'],x) is not None,'retry')
        for i in range(16):
            p=root/f'race{i}';s.provision(p,'n1',KEYS['n1'])
            left,right=launch(p,'n1',x),launch(p,'n1',y)
            got=[finish(left),finish(right)]
            require(sum(z is not None for z in got)==1,'two signed bindings')
        p=root/'identity';s.provision(p,'n1',KEYS['n1'])
        require(s.sign(p,'n2',KEYS['n2'],x) is None,'wrong signer')
        require(s.sign(p,'n1',KEYS['n2'],x) is None,'wrong key')
        try: s.provision(p,'n1',KEYS['n1'])
        except FileExistsError: pass
        else: raise AssertionError('reprovision')
        try: s.sign(root/'missing','n1',KEYS['n1'],x)
        except a.sqlite3.OperationalError: pass
        else: raise AssertionError('missing database silently created')
        # Every assignment of each of three durable signers to no decision/A/B.
        assignments=0
        for choices in itertools.product(range(3),repeat=3):
            records=[[],[]]
            for i,(m,choice) in enumerate(zip(a.MEMBERS,choices)):
                db=root/f'assign-{assignments}-{i}';s.provision(db,m,KEYS[m])
                if choice:
                    e=(x,y)[choice-1];records[choice-1].append(s.sign(db,m,KEYS[m],e))
                    require(s.sign(db,m,KEYS[m],(y,x)[choice-1]) is None,'second binding')
            require(not (a.verify(x,records[0],KEYS) and a.verify(y,records[1],KEYS)),'competing quorums')
            assignments+=1
        shared={m:KEYS['n1'] for m in a.MEMBERS}
        mac=hmac.digest(KEYS['n1'],b'atto.authority.commit.v2\0'+a.entry_bytes(x),'sha256').hex()
        require(not a.verify(x,[{'member':m,'mac':mac} for m in ('n1','n2')],shared),'aliased keys')
        # Negative control: two stores provisioned with the same identity/key
        # invalidate the single-authoritative-store assumption.
        records=[]
        for i,(e,m) in enumerate(((x,'n2'),(y,'n3'))):
            p1=root/f'fork-shared-{i}'; p2=root/f'fork-peer-{i}'
            s.provision(p1,'n1',KEYS['n1']); s.provision(p2,m,KEYS[m])
            records.append([s.sign(p1,'n1',KEYS['n1'],e),s.sign(p2,m,KEYS[m],e)])
        require(a.verify(x,records[0],KEYS) and a.verify(y,records[1],KEYS),'expected split-store witness')
    print(json.dumps(dict(status='PASS',crash_boundaries=3,process_races=16,signer_assignments=assignments,identity_controls=4,aliased_key_control=1,split_store_mutant=1)))


if __name__=='__main__':
    if len(sys.argv)>1:
        _,_,p,m,raw,fault=sys.argv
        r=s.sign(p,m,KEYS[m],json.loads(raw),fault)
        print(json.dumps(r),flush=True)
        if fault=='after_reply': raise SystemExit(73)
    else: run()
