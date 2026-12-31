"""Generate public test-only vectors and an exhaustive registry oracle."""
import hashlib,hmac,json,itertools
import authority as a
import rotation as r
from test_rotation import key,entry

e=entry(index=a.MAX,term=a.MAX,epoch=a.MAX)
registry={m:(i+1,key(m,i+1)) for i,m in enumerate(a.MEMBERS)}
records=[dict(member=m,generation=g,mac=hmac.digest(key(m,g),r.signing_bytes(m,g,e),'sha256').hex()) for m in a.MEMBERS for g in range(1,4)]
checks=[]
for n in range(4):
    for rs in itertools.product(records,repeat=n):
        want=n>=2 and len({v['member'] for v in rs})==n and all(registry[v['member']][0]==v['generation'] for v in rs)
        if r.verify(e,list(rs),registry)!=want: raise AssertionError('Python verifier mismatch')
        checks.append([list(rs),want])
# Strings prevent JSON number precision loss in transport.
wire={k:str(v) if type(v) is int else v for k,v in e.items()}
with open('rotation-vectors.json','w') as f:
    json.dump(dict(entry=wire,registry={m:[g,k.hex()] for m,(g,k) in registry.items()},records=records,checks=checks),f,separators=(',',':'))
print(json.dumps(dict(status='PASS',cases=len(checks),valid=sum(w for _,w in checks))))
