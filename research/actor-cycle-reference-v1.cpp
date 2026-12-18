// Portable host reference. Output canonical dead-set bytes, not guest evidence.
#include <array>
#include <cassert>
#include <cstdio>
#include <cstdint>
constexpr unsigned N=3, ALL=7;
using Graph=std::array<unsigned,N>;
unsigned trial(const Graph& e,unsigned roots,unsigned pins,unsigned candidate){
    std::array<unsigned,N> incoming{};
    for(unsigned j=0;j<N;++j){unsigned b=1u<<j;
        incoming[j]=unsigned(bool(roots&b))+unsigned(bool(pins&b));
        for(unsigned i=0;i<N;++i)if(e[i]&b)++incoming[j];
    }
    for(unsigned i=0;i<N;++i)if(candidate&(1u<<i))
        for(unsigned j=0;j<N;++j)if((candidate&e[i])&(1u<<j)){assert(incoming[j]);--incoming[j];}
    unsigned protected_nodes=0;std::array<unsigned,N> queue{};unsigned head=0,tail=0;
    auto mark=[&](unsigned j){unsigned b=1u<<j;if((candidate&b)&&!(protected_nodes&b)){protected_nodes|=b;assert(tail<N);queue[tail++]=j;}};
    for(unsigned j=0;j<N;++j)if(incoming[j])mark(j);
    while(head<tail){unsigned i=queue[head++];for(unsigned j=0;j<N;++j)if(e[i]&(1u<<j))mark(j);}
    return candidate&~protected_nodes;
}
unsigned oracle(const Graph& e,unsigned roots){
    for(;;){unsigned next=roots;for(unsigned i=0;i<N;++i)if(roots&(1u<<i))next|=e[i];if(next==roots)return roots;roots=next;}
}
int main(){
    std::array<unsigned char,512*8*8*8> output{};std::size_t n=0;
    for(unsigned enc=0;enc<512;++enc){Graph e{enc&7,(enc>>3)&7,(enc>>6)&7};
        for(unsigned r=0;r<=7;++r)for(unsigned p=0;p<=7;++p)for(unsigned c=0;c<=7;++c){
            const unsigned dead=trial(e,r,p,c);assert(dead==(c&~oracle(e,r|p|(ALL&~c))));
            output[n++]=static_cast<unsigned char>(dead);
        }
    }
    assert(n==output.size());return std::fwrite(output.data(),1,n,stdout)==n&&std::fflush(stdout)==0?0:1;
}
