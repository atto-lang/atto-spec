// Host-only comparison: one pool per run, serialized use, logical payload quota.
#include <array>
#include <cassert>
#include <chrono>
#include <cstdint>
#include <iostream>
#include <limits>
#include <memory>
#include <optional>
#include <string_view>
#include <type_traits>
constexpr std::size_t capacity=72, persistent=8, transient=64;
template<std::size_t Size> using Payload=std::array<std::uint64_t,Size/8>;
struct Handle {std::size_t index;std::uint32_t gen;};
template<std::size_t Size,bool Fixed> class Store {
    using P=Payload<Size>;
    using Backing=std::conditional_t<Fixed,P,std::unique_ptr<P>>;
    struct Cell {Backing data{};std::uint32_t gen=0;bool live=false,pinned=false;};
    std::array<Cell,capacity> cells{};std::array<std::size_t,capacity> free{};
    std::size_t n=capacity,charge=0;
    P& data(Cell& c){if constexpr(Fixed)return c.data;else return *c.data;}
    Cell* valid(Handle h){if(h.index>=capacity)return nullptr;auto& c=cells[h.index];return c.live&&c.gen==h.gen?&c:nullptr;}
public:
    Store(){for(std::size_t i=0;i<capacity;++i)free[i]=capacity-1-i;}
    std::optional<Handle> alloc(){
        if(!n||charge>capacity-1)return {};
        auto i=free[n-1];auto& c=cells[i];assert(!c.live&&!c.pinned&&c.gen<std::numeric_limits<std::uint32_t>::max());
        if constexpr(!Fixed)c.data=std::make_unique<P>(); // throws before changing admission state
        --n;++c.gen;c.live=true;++charge;return Handle{i,c.gen};
    }
    [[gnu::noinline]] bool write(Handle h,std::uint64_t seed){auto c=valid(h);if(!c)return false;auto& p=data(*c);for(std::size_t i=0;i<p.size();++i)p[i]=seed+i;return true;}
    [[gnu::noinline]] std::optional<std::uint64_t> read(Handle h){auto c=valid(h);if(!c)return {};std::uint64_t v=0;for(auto w:data(*c))v+=w;return v;}
    bool pin(Handle h){auto c=valid(h);if(!c||c->pinned)return false;c->pinned=true;return true;}
    bool unpin(Handle h){auto c=valid(h);if(!c||!c->pinned)return false;c->pinned=false;return true;}
    [[gnu::noinline]] bool release(Handle h){auto c=valid(h);if(!c||c->pinned)return false;
        auto& p=data(*c);volatile std::uint64_t* v=p.data();for(std::size_t j=0;j<p.size();++j)v[j]=0; // explicit stores, not a secure erase guarantee
        if constexpr(!Fixed)c->data.reset();
        c->live=false;--charge;if(c->gen<std::numeric_limits<std::uint32_t>::max())free[n++]=h.index;return true;
    }
    std::size_t charged()const{return charge;}
};
template<std::size_t Size,bool Fixed> std::uint64_t run(unsigned turns, Store<Size,Fixed>& s){
    std::array<Handle,persistent> keep{};for(std::size_t i=0;i<persistent;++i){keep[i]=s.alloc().value();assert(s.write(keep[i],i));}
    std::uint64_t result=0;
    for(unsigned turn=0;turn<turns;++turn){
        std::array<Handle,transient> h{};
        for(std::size_t i=0;i<transient;++i){h[i]=s.alloc().value();assert(s.read(h[i])==0);assert(s.write(h[i],std::uint64_t(turn)*transient+i));}
        assert(!s.alloc()&&s.charged()==capacity);assert(s.pin(h[0]));assert(!s.release(h[0]));assert(s.unpin(h[0]));
        for(auto x:h){result+=s.read(x).value();assert(s.release(x));}
        assert(!s.read(h[0])&&!s.release(h[0]));assert(s.charged()==persistent);
        for(auto x:keep)result+=s.read(x).value();
    }
    for(auto x:keep)assert(s.release(x));
    assert(s.charged()==0);return result;
}
template<std::size_t Size> std::uint64_t expected(unsigned turns){
    const std::uint64_t n=std::uint64_t(turns)*transient,w=Size/8,k=persistent;
    return w*n*(n-1)/2+n*w*(w-1)/2+turns*(w*k*(k-1)/2+k*w*(w-1)/2);
}
template<std::size_t Size,bool Fixed> void sample(unsigned rep,bool check){
    Store<Size,Fixed> s;const unsigned warm=check?10:1000,turns=check?100:10000;
    assert(run(warm,s)==expected<Size>(warm));const auto start=std::chrono::steady_clock::now();
    const auto result=run(turns,s);const auto end=std::chrono::steady_clock::now();assert(result==expected<Size>(turns));
    if(!check)std::cout<<Size<<','<<(Fixed?"pool":"ownership")<<','<<rep<<','<<std::chrono::duration_cast<std::chrono::nanoseconds>(end-start).count()<<','<<result<<','<<sizeof(s)<<'\n';
}
template<std::size_t Size> void measure(bool check){for(unsigned rep=0;rep<(check?1u:5u);++rep){if(rep%2){sample<Size,true>(rep,check);sample<Size,false>(rep,check);}else{sample<Size,false>(rep,check);sample<Size,true>(rep,check);}}}
int main(int argc,char** argv){bool check=argc==2&&std::string_view(argv[1])=="--check";assert(argc==1||check);if(!check)std::cout<<"size,strategy,rep,ns,checksum,store_bytes\n";measure<32>(check);measure<128>(check);if(check)std::cout<<"CHECK_PASS\n";}
