// Host-only candidate trial deletion on a stable, exclusive heap snapshot.
#include <array>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <optional>
#include <bit>
constexpr unsigned N=3, ALL=(1u<<N)-1;
constexpr unsigned bit(unsigned i){return 1u<<i;}
using Graph=std::array<unsigned,N>;
struct Cell {unsigned edges=0, refs=0; std::uint64_t payload=0;};
struct Heap {
    std::array<std::optional<Cell>,N> cells{};
    unsigned roots, pins, occupied=ALL;
    Heap(Graph edges,unsigned r,unsigned p):roots(r),pins(p){
        for(unsigned i=0;i<N;++i)cells[i].emplace(Cell{edges[i],unsigned(bool(r&bit(i)))+unsigned(bool(p&bit(i))),100+i});
        for(auto e:edges)for(unsigned j=0;j<N;++j)if(e&bit(j))++cells[j]->refs;
    }
    unsigned trial(unsigned candidate)const{
        assert(!(candidate&~occupied));std::array<unsigned,N> residual{};
        for(unsigned i=0;i<N;++i)if(candidate&bit(i))residual[i]=cells[i]->refs;
        for(unsigned i=0;i<N;++i)if(candidate&bit(i))for(unsigned j=0;j<N;++j)
            if((candidate&bit(j))&&(cells[i]->edges&bit(j))){assert(residual[j]);--residual[j];}
        std::array<unsigned,N> work{};unsigned k=0,marked=0;
        auto shade=[&](unsigned i){if((candidate&bit(i))&&!(marked&bit(i))){marked|=bit(i);assert(k<N);work[k++]=i;}};
        for(unsigned i=0;i<N;++i)if(residual[i])shade(i);
        while(k){auto i=work[--k];for(unsigned j=0;j<N;++j)if(cells[i]->edges&bit(j))shade(j);}
        return candidate&~marked;
    }
    void retire(unsigned dead){
        assert(!(dead&~occupied)&&!(dead&(roots|pins)));
        // Preflight retained edges before modifying any state.
        for(unsigned i=0;i<N;++i)if((occupied&~dead)&bit(i))assert(!(cells[i]->edges&dead));
        // Debit outgoing edges to retained cells once; internal edges vanish as a batch.
        for(unsigned i=0;i<N;++i)if(dead&bit(i))for(unsigned j=0;j<N;++j)
            if((cells[i]->edges&bit(j))&&!(dead&bit(j))){assert(cells[j]->refs);--cells[j]->refs;}
        for(unsigned i=0;i<N;++i)if(dead&bit(i))cells[i].reset();
        occupied&=~dead;
    }
    void verify()const{
        std::array<unsigned,N> expected{};
        for(unsigned i=0;i<N;++i){assert(cells[i].has_value()==bool(occupied&bit(i)));if(!cells[i])continue;
            assert(cells[i]->payload==100+i);assert(!(cells[i]->edges&~occupied));
            expected[i]+=unsigned(bool(roots&bit(i)))+unsigned(bool(pins&bit(i)));
            for(unsigned j=0;j<N;++j)if(cells[i]->edges&bit(j))++expected[j];}
        for(unsigned i=0;i<N;++i)if(cells[i])assert(cells[i]->refs==expected[i]);
    }
};
// Independent fixed-point oracle; outside candidate nodes treated as roots.
unsigned closure(const Graph& e,unsigned r){for(;;){unsigned next=r;for(unsigned i=0;i<N;++i)if(r&bit(i))next|=e[i];if(next==r)return r;r=next;}}
int main(){
    std::uint64_t cases=0,full=0,removed=0,external_debits=0,conservative=0;
    for(unsigned encoding=0;encoding<(1u<<(N*N));++encoding){Graph e{};for(unsigned i=0;i<N;++i)e[i]=(encoding>>(N*i))&ALL;
        for(unsigned roots=0;roots<=ALL;++roots)for(unsigned pins=0;pins<=ALL;++pins)for(unsigned c=0;c<=ALL;++c){
            Heap h(e,roots,pins);h.verify();const auto live=closure(e,roots|pins);
            const auto expected=c&~closure(e,roots|pins|(ALL&~c));const auto dead=h.trial(c);
            assert(dead==expected&&!(dead&live));if(c==ALL){assert(dead==(ALL&~live));++full;}
            if(dead!=(c&~live))++conservative;
            for(unsigned i=0;i<N;++i)if(dead&bit(i))external_debits+=std::popcount(e[i]&~dead);
            h.retire(dead);h.verify();assert(h.occupied==(ALL&~dead));removed+=std::popcount(dead);++cases;
        }
    }
    assert(cases==262144&&full==32768&&removed&&external_debits&&conservative);
    std::cout<<"NATIVE_HOST_MODEL_ONLY cases="<<cases<<" full="<<full<<" retired_slots="<<removed<<" external_debits="<<external_debits<<" conservative="<<conservative<<'\n';
}
