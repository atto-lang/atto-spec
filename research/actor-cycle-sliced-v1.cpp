// Host-only bounded work accounting for a stable trial-deletion snapshot.
#include <array>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <optional>
constexpr unsigned N=3, ALL=7;
constexpr unsigned bit(unsigned i){return 1u<<i;}
using Graph=std::array<unsigned,N>;
struct Stamp {unsigned version,lease; bool operator==(const Stamp&)const=default;};
struct Snapshot {Graph edges;std::array<unsigned,N> refs{};unsigned candidate;};
Snapshot make(Graph e,unsigned roots,unsigned pins,unsigned candidate){
    Snapshot s{e,{},candidate};
    for(unsigned i=0;i<N;++i){s.refs[i]=unsigned(bool(roots&bit(i)))+unsigned(bool(pins&bit(i)));for(auto x:e)if(x&bit(i))++s.refs[i];}
    return s;
}
struct Trial {
    enum class Phase {subtract,seed,scan,done,aborted};
    Snapshot snap;Stamp stamp;Phase phase=Phase::subtract;
    std::array<unsigned,N> residual{},queue{};
    unsigned cursor=0,head=0,tail=0,edge=0,marked=0;
    Trial(Snapshot s,Stamp id):snap(s),stamp(id),residual(s.refs){}
    void shade(unsigned i){if((snap.candidate&bit(i))&&!(marked&bit(i))){marked|=bit(i);assert(tail<N);queue[tail++]=i;}}
    unsigned slice(unsigned budget,Stamp current){
        if(!(current==stamp)){phase=Phase::aborted;return 0;}
        unsigned used=0;
        while(used<budget&&phase!=Phase::done&&phase!=Phase::aborted){
            ++used;
            if(phase==Phase::subtract){unsigned i=cursor/N,j=cursor%N;
                if((snap.candidate&bit(i))&&(snap.candidate&snap.edges[i]&bit(j))){assert(residual[j]);--residual[j];}
                if(++cursor==N*N){cursor=0;phase=Phase::seed;}
            }else if(phase==Phase::seed){if(residual[cursor])shade(cursor);
                if(++cursor==N)phase=tail?Phase::scan:Phase::done;
            }else{
                assert(head<tail);if(snap.edges[queue[head]]&bit(edge))shade(edge);
                if(++edge==N){edge=0;if(++head==tail)phase=Phase::done;}
            }
        }
        return used;
    }
    std::optional<unsigned> decision(Stamp current)const{
        if(phase!=Phase::done||!(current==stamp))return {};
        return snap.candidate&~marked;
    }
};
unsigned closure(Graph e,unsigned r){for(;;){unsigned next=r;for(unsigned i=0;i<N;++i)if(r&bit(i))next|=e[i];if(next==r)return r;r=next;}}
int main(){
    constexpr Stamp current{1,1};std::uint64_t cases=0,slices=0,units=0;unsigned max_units=0;
    for(unsigned enc=0;enc<512;++enc){Graph e{enc&7,(enc>>3)&7,(enc>>6)&7};
        for(unsigned r=0;r<=ALL;++r)for(unsigned p=0;p<=ALL;++p)for(unsigned c=0;c<=ALL;++c){
            auto s=make(e,r,p,c);auto expected=c&~closure(e,r|p|(ALL&~c));
            for(unsigned budget:{1u,2u,4u}){Trial t(s,current);assert(!t.decision(current));assert(t.slice(0,current)==0);
                unsigned work=0;while(!t.decision(current)){auto used=t.slice(budget,current);assert(used>0&&used<=budget);work+=used;++slices;assert(work<=2*N*N+N);}
                assert(t.decision(current)==expected);assert(!t.decision({2,1}));assert(!t.decision({1,2}));assert(t.slice(1,current)==0);
                units+=work;if(work>max_units)max_units=work;++cases;
            }
        }
    }
    auto s=make({2,1,0},0,0,ALL);
    for(Stamp stale: {Stamp{2,1},Stamp{1,2}}){Trial t(s,current);assert(t.slice(1,current)==1);assert(t.slice(1,stale)==0);assert(!t.decision(current));assert(t.slice(100,current)==0);}
    assert(cases==786432);std::cout<<"HOST_MODEL_ONLY cases="<<cases<<" slices="<<slices<<" units="<<units<<" max_units="<<max_units<<" stale_abort=2\n";
}
