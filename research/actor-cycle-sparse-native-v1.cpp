// Fixed three-slot host reference; adjacency construction and storage excluded.
#include <array>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <optional>
constexpr unsigned N=3, ALL=7;
constexpr unsigned bit(unsigned i){return 1u<<i;}
using Graph=std::array<unsigned,N>;
struct CSR {std::array<unsigned,N+1> off{};std::array<unsigned,N*N> dst{};};
CSR make(Graph g){CSR s;unsigned k=0;for(unsigned i=0;i<N;++i){s.off[i]=k;for(unsigned j=0;j<N;++j)if(g[i]&bit(j))s.dst[k++]=j;}s.off[N]=k;return s;}
struct Stamp {unsigned v,l;bool operator==(const Stamp&)const=default;};
struct Trial {
    const CSR& g;const unsigned roots,pins,candidate;const Stamp stamp;
    std::array<unsigned,N> refs{},q{};
    unsigned phase=0,i=0,j=0,head=0,tail=0,marked=0,dead=0;bool row=false;
    Trial(const CSR& graph,unsigned r,unsigned p,unsigned c,Stamp s):g(graph),roots(r),pins(p),candidate(c),stamp(s){}
    void shade(unsigned x){if((candidate&bit(x))&&!(marked&bit(x))){marked|=bit(x);assert(tail<N);q[tail++]=x;}}
    void advance(){++phase;i=0;row=false;}
    unsigned slice(unsigned budget,Stamp current){
        if(current!=stamp){phase=7;return 0;}
        unsigned used=0;
        while(used<budget&&phase<6){++used;
            if(phase==0){refs[i]=unsigned(bool(roots&bit(i)))+unsigned(bool(pins&bit(i)));if(++i==N)advance();}
            else if(phase==1||phase==2){
                if(!row){j=g.off[i];row=true;if(phase==2&&!(candidate&bit(i)))j=g.off[i+1];}
                else {const auto t=g.dst[j++];if(phase==1)++refs[t];else if(candidate&bit(t)){assert(refs[t]);--refs[t];}}
                if(j==g.off[i+1]){row=false;if(++i==N)advance();}
            }else if(phase==3){if(refs[i])shade(i);if(++i==N){advance();if(!tail)advance();}}
            else if(phase==4){const auto x=q[head];if(!row){j=g.off[x];row=true;}else shade(g.dst[j++]);if(j==g.off[x+1]){row=false;if(++head==tail)advance();}}
            else {if((candidate&bit(i))&&!(marked&bit(i)))dead|=bit(i);if(++i==N)advance();}
        }
        return used;
    }
    std::optional<unsigned> decision(Stamp s)const{if(phase!=6||s!=stamp)return {};return dead;}
};
unsigned closure(Graph g,unsigned r){for(;;){unsigned t=r;for(unsigned i=0;i<N;++i)if(r&bit(i))t|=g[i];if(t==r)return r;r=t;}}
int main(){constexpr Stamp id{1,1};std::uint64_t cases=0,work=0,slices=0;unsigned maximum=0;
    for(unsigned enc=0;enc<512;++enc){Graph g{enc&7,(enc>>3)&7,(enc>>6)&7};const auto csr=make(g);
        for(unsigned r=0;r<=ALL;++r)for(unsigned p=0;p<=ALL;++p)for(unsigned c=0;c<=ALL;++c){const auto expected=c&~closure(g,r|p|(ALL&~c));
            for(unsigned budget:{1u,2u,4u}){Trial t(csr,r,p,c,id);assert(t.slice(0,id)==0&&!t.decision(id));unsigned w=0;
                while(!t.decision(id)){auto n=t.slice(budget,id);assert(n&&n<=budget);w+=n;++slices;assert(w<=6*N+3*csr.off[N]);}
                assert(t.decision(id)==expected&&!t.decision({2,1})&&!t.decision({1,2}));assert(!t.slice(1,id));work+=w;if(w>maximum)maximum=w;++cases;
            }
        }
    }
    const auto csr=make({2,1,0});for(auto stale:{Stamp{2,1},Stamp{1,2}}){Trial t(csr,0,0,ALL,id);assert(t.slice(1,id)==1);assert(t.slice(1,stale)==0&&!t.decision(id));assert(!t.slice(100,id));}
    assert(cases==786432);std::cout<<"HOST_SPARSE_ONLY cases="<<cases<<" work="<<work<<" slices="<<slices<<" max="<<maximum<<" stale_abort=2\n";
}
