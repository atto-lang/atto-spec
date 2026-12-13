// Host-only mutable acyclic graph, live-fraction control. See v3 protocol.
#include <array>
#include <cassert>
#include <chrono>
#include <cstdint>
#include <iostream>
#include <limits>
#include <optional>
#include <string_view>
#ifndef KEEP
#define KEEP 64
#endif
constexpr std::size_t cap=72, keep=KEEP, churn=cap-keep;
static_assert(keep==8||keep==64);
struct H {std::size_t i=cap;std::uint32_t g=0;};
template<std::size_t Size,bool RC> struct Heap {
    struct Cell {std::array<std::uint64_t,Size/8> data{};std::array<H,2> edges{};std::uint32_t gen=0,refs=0;bool live=false,root=false;};
    std::array<Cell,cap> cells{};std::array<std::size_t,cap> free{};std::size_t n=cap;std::array<H,cap> work{};
    Heap(){for(std::size_t i=0;i<cap;++i)free[i]=cap-1-i;}
    Cell& get(H h){assert(h.i<cap&&cells[h.i].live&&cells[h.i].gen==h.g);return cells[h.i];}
    std::optional<H> alloc(){if(!n)return {};auto i=free[--n];auto& c=cells[i];assert(!c.live&&c.gen<std::numeric_limits<std::uint32_t>::max());++c.gen;c.live=c.root=true;c.refs=RC?1:0;return H{i,c.gen};}
    void link(H h,std::size_t field,H target){auto& c=get(h);assert(field<2&&c.edges[field].i==cap);auto& t=get(target);if constexpr(RC)++t.refs;c.edges[field]=target;}
    void replace(H h,std::size_t field,H target){auto& c=get(h);assert(field<2);auto old=c.edges[field];if(old.i==target.i&&old.g==target.g)return;auto& t=get(target);if constexpr(RC)++t.refs;c.edges[field]=target;if constexpr(RC){if(old.i!=cap)dec(old);}}
    void verify(){std::array<unsigned,cap> counts{};std::array<bool,cap> reached{};std::size_t k=0;auto shade=[&](H h){(void)get(h);if(!reached[h.i]){reached[h.i]=true;assert(k<cap);work[k++]=h;}};for(std::size_t i=0;i<cap;++i){auto& c=cells[i];if(c.root){assert(c.live);++counts[i];shade({i,c.gen});}if(c.live)for(auto t:c.edges)if(t.i!=cap){(void)get(t);++counts[t.i];}}while(k){auto h=work[--k];for(auto t:get(h).edges)if(t.i!=cap)shade(t);}for(std::size_t i=0;i<cap;++i){assert(cells[i].live==reached[i]);if constexpr(RC)assert(cells[i].refs==counts[i]);}}
    [[gnu::noinline]] void write(H h,std::uint64_t seed){auto& p=get(h).data;for(std::size_t i=0;i<p.size();++i)p[i]=seed+i;}
    [[gnu::noinline]] std::uint64_t read(H h){auto& c=get(h);for(auto t:c.edges)if(t.i!=cap)(void)get(t);std::uint64_t v=0;for(auto w:c.data)v+=w;return v;}
    void release(std::size_t i){auto& c=cells[i];assert(c.live&&!c.root);volatile std::uint64_t* p=c.data.data();for(std::size_t j=0;j<c.data.size();++j)p[j]=0;c.edges={};c.live=false;c.refs=0;if(c.gen<std::numeric_limits<std::uint32_t>::max())free[n++]=i;}
    void dec(H h){std::size_t k=0;auto push=[&](H a){auto& c=get(a);assert(c.refs);if(--c.refs==0){assert(k<cap);work[k++]=a;}};push(h);while(k){auto a=work[--k];auto edges=get(a).edges;release(a.i);for(auto t:edges)if(t.i!=cap)push(t);}}
    void drop(H h){auto& c=get(h);assert(c.root);c.root=false;if constexpr(RC)dec(h);}
    void collect(){if constexpr(!RC){std::array<std::uint64_t,2> marks{};std::size_t k=0;auto marked=[&](std::size_t i){return (marks[i/64]>>(i%64))&1;};auto shade=[&](H h){(void)get(h);if(!marked(h.i)){marks[h.i/64]|=std::uint64_t{1}<<(h.i%64);assert(k<cap);work[k++]=h;}};for(std::size_t i=0;i<cap;++i)if(cells[i].root)shade({i,cells[i].gen});while(k){auto h=work[--k];for(auto t:get(h).edges)if(t.i!=cap)shade(t);}for(std::size_t i=0;i<cap;++i)if(cells[i].live&&!marked(i))release(i);}}
};
template<std::size_t Size,bool RC> std::uint64_t run(unsigned turns,Heap<Size,RC>& h,bool check){
    std::array<H,keep> p{};for(std::size_t i=0;i<keep;++i){p[i]=h.alloc().value();h.write(p[i],i);if(i)h.link(p[i],0,p[i-1]);}
    std::uint64_t result=0;
    for(unsigned turn=0;turn<turns;++turn){std::array<H,churn> t{};for(std::size_t i=0;i<churn;++i){t[i]=h.alloc().value();assert(h.read(t[i])==0);h.write(t[i],std::uint64_t(turn)*churn+i);if(i)h.link(t[i],0,t[i-1]);h.link(t[i],1,p[i%keep]);}assert(!h.alloc());for(std::size_t i=2;i<keep;++i)h.replace(p[i],1,p[(turn%2)?i-1:i-2]);for(std::size_t i=2;i<churn;++i)h.replace(t[i],0,t[i-2]);if(check)h.verify();for(auto a:t)result+=h.read(a);for(std::size_t i=churn;i>0;--i)h.drop(t[i-1]);h.collect();assert(h.n==churn);if(check)h.verify();for(auto a:t)assert(!h.cells[a.i].live);for(auto a:p)result+=h.read(a);}
    for(auto a:p){h.drop(a);}h.collect();assert(h.n==cap);if(check)h.verify();return result;
}
template<std::size_t Size> std::uint64_t expected(unsigned turns){const std::uint64_t n=std::uint64_t(turns)*churn,w=Size/8,k=keep;return w*n*(n-1)/2+n*w*(w-1)/2+turns*(w*k*(k-1)/2+k*w*(w-1)/2);}
template<std::size_t Size,bool RC> void sample(unsigned rep,bool check){Heap<Size,RC> h;const unsigned warm=check?10:500,turns=check?100:5000;assert(run(warm,h,check)==expected<Size>(warm));auto start=std::chrono::steady_clock::now();auto value=run(turns,h,check);auto end=std::chrono::steady_clock::now();assert(value==expected<Size>(turns));if(!check)std::cout<<keep<<','<<Size<<','<<(RC?"rc":"bitmap")<<','<<rep<<','<<std::chrono::duration_cast<std::chrono::nanoseconds>(end-start).count()<<','<<value<<','<<sizeof(h)<<'\n';}
template<std::size_t Size> void measure(bool check){for(unsigned i=0;i<(check?1u:5u);++i){if(i%2){sample<Size,true>(i,check);sample<Size,false>(i,check);}else{sample<Size,false>(i,check);sample<Size,true>(i,check);}}}
int main(int argc,char** argv){bool check=argc==2&&std::string_view(argv[1])=="--check";assert(argc==1||check);if(!check)std::cout<<"keep,size,strategy,rep,ns,checksum,store_bytes\n";measure<32>(check);measure<128>(check);if(check)std::cout<<"CHECK_PASS\n";}
