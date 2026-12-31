import ctypes as c, itertools, random, struct, sys
from pathlib import Path
lo,hi=-(1<<63),(1<<63)-1
edges=[lo,lo+1,lo+2,-(1<<32),-(1<<31)-1,-(1<<31),-2,-1,0,1,2,(1<<31)-1,1<<31,(1<<32)-1,1<<32,hi-2,hi-1,hi]
r=random.Random(90127)
pairs=list(itertools.product(range(-128,128),repeat=2))+list(itertools.product(edges,repeat=2))+[(r.randint(lo,hi),r.randint(lo,hi)) for _ in range(12000)]+[(r.randint(lo,hi),r.randint(-3,3)) for _ in range(12000)]
try: c.CDLL('libubsan.so.1',mode=c.RTLD_GLOBAL)
except OSError: pass
libs=[]
for path in sys.argv[1:]:
    lib=c.CDLL(path)
    for f in [lib.status,lib.value]: f.argtypes=[c.c_int,c.c_int64,c.c_int64]
    lib.status.restype=c.c_int;lib.value.restype=c.c_int64;libs.append(lib)
counts=[0]*4; overflow=[0]*4
with Path('vectors.bin').open('wb') as out:
    for a,b in pairs:
        for op,v in enumerate((a+b,a-b,a*b,a^b)):
            ok=lo<=v<=hi; result=v if ok else 0
            out.write(struct.pack('<BqqBq',op,a,b,ok,result)); counts[op]+=1; overflow[op]+=not ok
            for lib in libs:
                assert lib.status(op,a,b)==ok,(op,a,b,'status')
                assert lib.value(op,a,b)==result,(op,a,b,'value')
print(f'native: {len(libs)} configurations; pairs={len(pairs)} per-op={counts} overflow={overflow} total per config={sum(counts)} mismatches=0')
