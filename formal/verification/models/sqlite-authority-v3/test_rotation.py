import hashlib,itertools,json,pathlib,subprocess,sys,tempfile
import authority as a
import rotation as r

def key(m,g): return hashlib.sha256(f'PUBLIC-TEST-ONLY:{m}:{g}'.encode()).digest()
def require(v,msg):
    if not v: raise AssertionError(msg)
def entry(**extra): return dict(kind='command',scope=['t','c','ns','a','i'],config=a.CONFIG,term=1,index=1,prior=a.GENESIS,owner='n1',epoch=1,client='c',id='x',delta=1)|extra

def launch(path,op,fault='none'):
    return subprocess.Popen([sys.executable,__file__,'worker',str(path),op,fault],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
def finish(p,code=0):
    try: out,err=p.communicate(timeout=15)
    except subprocess.TimeoutExpired: p.kill();p.communicate();raise
    require(p.returncode==code,err);return json.loads(out) if out else None

def run():
    x,y=entry(),entry(term=2,delta=-1)
    with tempfile.TemporaryDirectory() as tmp:
        root=pathlib.Path(tmp)
        for fault in ('before_commit','after_commit','after_reply'):
            p=root/fault;r.provision(p,'n1',key('n1',1));require(r.sign(p,'n1',1,key('n1',1),x),'initial lock')
            out=finish(launch(p,'rotate',fault),73)
            require((out is True)==(fault=='after_reply'),'reply boundary')
            g=1 if fault=='before_commit' else 2
            require(r.sign(p,'n1',g,key('n1',g),x),'retained lock')
            require(r.sign(p,'n1',g,key('n1',g),y) is None,'conflicting binding')
            require(r.sign(p,'n1',3-g,key('n1',3-g),x) is None,'wrong generation')
        for i in range(16):
            p=root/f'race{i}';r.provision(p,'n1',key('n1',1))
            s,t=launch(p,'sign'),launch(p,'rotate');sig,rot=finish(s),finish(t)
            require(rot is True,'rotation lost')
            new=r.sign(p,'n1',2,key('n1',2),y)
            require(not(sig and new),'conflicting signatures across rotation')
            require(r.sign(p,'n1',1,key('n1',1),x) is None,'retired key accepted')
        p=root/'replay';r.provision(p,'n1',key('n1',1));require(r.rotate(p,'n1',1,key('n1',1),key('n1',2)),'rotate')
        require(not r.rotate(p,'n1',1,key('n1',1),key('n1',3)),'stale rotation')
        require(not r.rotate(p,'n1',2,key('n1',2),key('n1',1)),'reused key')
        require(not r.rotate(p,'n2',2,key('n1',2),key('n1',3)),'wrong member')
        require(not r.rotate(p,'n1',2,key('n1',2),key('n1',2)),'same key')
        # Mixed per-member generations are permitted only against an independent registry.
        registry={'n1':(2,key('n1',2)),'n2':(1,key('n2',1)),'n3':(1,key('n3',1))}
        p2=root/'peer';r.provision(p2,'n2',key('n2',1));v1=r.sign(p,'n1',2,key('n1',2),x);v2=r.sign(p2,'n2',1,key('n2',1),x)
        require(r.verify(x,[v1,v2],registry),'valid registry certificate')
        bads=[[v1,v1],[dict(v1,generation=1),v2],[dict(v1,member='n3'),v2],[dict(v1,mac='0'*64),v2],[dict(v1,extra=True),v2],[None,v2]]
        for b in bads: require(not r.verify(x,b,registry),'malformed certificate')
        require(not r.verify(y,[v1,v2],registry),'entry substitution')
        require(not r.verify(x,[v1,v2],dict(registry,n1=(3,key('n1',3)))),'stale registry generation')
        require(not r.verify(x,[v1,v2],dict(registry,n3=(1,key('n2',1)))),'aliased key')
    print(json.dumps(dict(status='PASS',sqlite=a.sqlite3.sqlite_version,rotation_crash_boundaries=3,rotation_sign_races=16,rotation_denials=4,certificate_denials=9)))

if __name__=='__main__':
    if len(sys.argv)>1:
        _,_,path,op,fault=sys.argv
        result=r.rotate(path,'n1',1,key('n1',1),key('n1',2),fault) if op=='rotate' else r.sign(path,'n1',1,key('n1',1),entry(),fault)
        print(json.dumps(result),flush=True)
        if fault=='after_reply': raise SystemExit(73)
    else: run()
