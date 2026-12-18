// Host-only stable snapshot decision comparison. No retirement or allocator timing.
#include <array>
#include <cassert>
#include <bit>
#include <chrono>
#include <cstdint>
#include <iostream>
#include <string_view>
constexpr unsigned N=256, C=32, S=64;
using Mask=std::array<std::uint64_t,N/64>;
bool has(const Mask& m,unsigned i){return (m[i/64]>>(i%64))&1;}
void set(Mask& m,unsigned i){m[i/64]|=std::uint64_t{1}<<(i%64);}
Mask full(){Mask m{};m.fill(~std::uint64_t{0});return m;}
Mask minus(Mask a,const Mask& b){for(unsigned i=0;i<a.size();++i)a[i]&=~b[i];return a;}
unsigned count(const Mask& a){unsigned n=0;for(auto w:a)n+=std::popcount(w);return n;}
struct Graph {std::array<std::array<unsigned,2>,N> edges{};std::array<unsigned,N> refs{};Mask roots{};};
Graph make(unsigned seed,unsigned rooted){Graph g;for(unsigned c=0;c<C;++c){unsigned base=c*8;for(unsigned i=0;i<8;++i){auto a=base+i;g.edges[a]={base+(i+1)%8,base+(i+3+seed%5)%8};for(auto j:g.edges[a])++g.refs[j];}if((c+seed)%C<rooted){auto r=base+(seed+c)%8;set(g.roots,r);++g.refs[r];}}return g;}
Mask closure(const Graph& g,Mask live){for(;;){auto next=live;for(unsigned i=0;i<N;++i)if(has(live,i))for(auto j:g.edges[i])set(next,j);if(next==live)return live;live=next;}}
[[gnu::noinline]] Mask bitmap(const Graph& g){Mask marked{};std::array<unsigned,N> work;unsigned k=0;auto shade=[&](unsigned i){if(!has(marked,i)){set(marked,i);assert(k<N);work[k++]=i;}};for(unsigned i=0;i<N;++i)if(has(g.roots,i))shade(i);while(k){auto i=work[--k];for(auto j:g.edges[i])shade(j);}return minus(full(),marked);}
[[gnu::noinline]] Mask trial(const Graph& g,const Mask& cand){auto residual=g.refs;for(unsigned i=0;i<N;++i)if(has(cand,i))for(auto j:g.edges[i])if(has(cand,j)){assert(residual[j]);--residual[j];}Mask marked{};std::array<unsigned,N> work;unsigned k=0;auto shade=[&](unsigned i){if(has(cand,i)&&!has(marked,i)){set(marked,i);assert(k<N);work[k++]=i;}};for(unsigned i=0;i<N;++i)if(residual[i])shade(i);while(k){auto i=work[--k];for(auto j:g.edges[i])shade(j);}return minus(cand,marked);}
void run(unsigned rooted,bool check){std::array<Graph,S> graphs;Mask cand=full();Mask partial{};for(unsigned i=0;i<N;i+=2)set(partial,i);for(unsigned i=0;i<S;++i){auto& g=graphs[i];g=make(i,rooted);auto expected=minus(cand,closure(g,g.roots));assert(count(expected)==N-rooted*8);assert(bitmap(g)==expected&&trial(g,cand)==expected);auto outside=minus(cand,partial);for(unsigned k=0;k<N;++k)if(has(g.roots,k))set(outside,k);assert(trial(g,partial)==minus(partial,closure(g,outside)));}
    if(check)return;
    const auto sample=[&](unsigned rep,bool rc){auto loop=[&](unsigned passes){std::uint64_t sum=0;for(unsigned p=0;p<passes;++p)for(const auto& g:graphs){auto d=rc?trial(g,cand):bitmap(g);sum+=count(d);}return sum;};assert(loop(2)==2*S*(N-rooted*8));auto begin=std::chrono::steady_clock::now();auto sum=loop(100);auto end=std::chrono::steady_clock::now();assert(sum==100*S*(N-rooted*8));std::cout<<rooted<<','<<(rc?"trial":"bitmap")<<','<<rep<<','<<std::chrono::duration_cast<std::chrono::nanoseconds>(end-begin).count()<<','<<sum<<'\n';};for(unsigned rep=0;rep<5;++rep){sample(rep,rep%2!=0);sample(rep,rep%2==0);}}
int main(int argc,char** argv){bool check=argc==2&&std::string_view(argv[1])=="--check";assert(argc==1||check);if(!check)std::cout<<"rooted_components,strategy,rep,ns,checksum\n";run(8,check);run(24,check);if(check)std::cout<<"CHECK_PASS snapshots=128 partial_controls=128\n";}
