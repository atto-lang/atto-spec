from itertools import product
M=7
# state is (generation, version, data). Two slot values are enough to expose ABA.
def step(s,sg,sv,payload,eligible,quiescent,recycle,mut=None):
    g,v,d=s
    if recycle:
        if (quiescent or mut=='ignore-quiescence') and (g<M or mut=='wrap-generation'):
            return ((g+1)&M,0,0),True
    elif (sg==g or mut=='ignore-generation') and (sv==v or mut=='ignore-version') and eligible and (v<M or mut=='wrap-version'):
        return (g,(v+1)&M,payload),True
    return s,False

def oracle(s,sg,sv,payload,eligible,quiescent,recycle):
    g,v,d=s
    if recycle and quiescent and g+1<=M:
        return (g+1,0,0),True
    if not recycle and eligible and (sg,sv)==(g,v) and v+1<=M:
        return (g,v+1,payload),True
    return s,False

counts={'transitions':0,'publish':0,'recycle':0,'denied':0}
mutants={m:0 for m in ['ignore-quiescence','wrap-generation','ignore-generation','ignore-version','wrap-version']}
for g,v,d,sg,sv,payload,eligible,quiescent,recycle in product(range(1,M+1),range(M+1),range(2),range(M+1),range(M+1),range(2),range(2),range(2),range(2)):
    s=(g,v,d); args=(s,sg,sv,payload,eligible,quiescent,recycle)
    expected=oracle(*args); actual=step(*args)
    assert actual==expected,(args,actual,expected)
    ns,ok=actual
    counts['transitions']+=1
    if not ok:
        counts['denied']+=1; assert ns==s
    elif recycle:
        counts['recycle']+=1; assert ns[0]>g and ns[1:]==(0,0)
        # Any old-incarnation snapshot is rejected, including matching reset version.
        for oldv in range(M+1):
            assert step(ns,g,oldv,1,True,False,False)==(ns,False)
    else:
        counts['publish']+=1; assert ns[0]==g and ns[1]>v
        assert step(ns,sg,sv,1,True,False,False)==(ns,False)
    for m in mutants:
        mutants[m]+=step(*args,mut=m)!=expected
assert all(mutants.values())
print(counts,mutants)
