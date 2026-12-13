// Host-only, serialized pool lifetime model. Not a production allocator or ABI.
#include <array>
#include <cassert>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <limits>
#include <memory>
#include <optional>
#include <stdexcept>

// One authority for the modeled domain; no reset or copy. No concurrent calls.
class Issuer {
    std::uint64_t last;
public:
    explicit Issuer(std::uint64_t seed=0):last(seed){}
    Issuer(const Issuer&)=delete;
    Issuer& operator=(const Issuer&)=delete;
    std::optional<std::uint64_t> issue(){
        if(last==std::numeric_limits<std::uint64_t>::max())return {};
        return ++last;
    }
};

template<std::size_t Size, std::size_t Count> class Pool {
public:
    struct Handle { std::uint64_t incarnation; std::size_t slot; std::uint32_t generation; };
private:
    struct Cell { std::array<unsigned char,Size> bytes{}; std::uint32_t generation=0; bool live=false; };
    const std::uint64_t incarnation;
    std::array<Cell,Count> cells{};
    std::array<std::size_t,Count> free{};
    std::size_t available=Count, live=0;
    static std::uint64_t require_id(Issuer& issuer){
        auto id=issuer.issue();if(!id)throw std::overflow_error("pool incarnation exhausted");return *id;
    }
public:
    explicit Pool(Issuer& issuer):incarnation(require_id(issuer)){for(std::size_t i=0;i<Count;++i)free[i]=Count-1-i;}
    Pool(const Pool&)=delete;
    Pool& operator=(const Pool&)=delete;
    std::optional<Handle> allocate(){
        if(!available)return {};
        auto i=free[--available];auto& c=cells[i];
        assert(!c.live&&c.generation<std::numeric_limits<std::uint32_t>::max());
        ++c.generation;c.live=true;++live;return Handle{incarnation,i,c.generation};
    }
    bool valid(Handle h)const{return h.incarnation==incarnation&&h.slot<Count&&cells[h.slot].live&&cells[h.slot].generation==h.generation;}
    bool write(Handle h,unsigned char value){if(!valid(h))return false;cells[h.slot].bytes.fill(value);return true;}
    std::optional<unsigned char> read(Handle h)const{if(!valid(h))return {};return cells[h.slot].bytes[0];}
    bool release(Handle h){
        if(!valid(h))return false;
        auto& c=cells[h.slot];c.bytes.fill(0);c.live=false;--live;
        if(c.generation!=std::numeric_limits<std::uint32_t>::max())free[available++]=h.slot;
        return true;
    }
    std::size_t live_count()const{return live;}
};

template<std::size_t Size> void address_reuse(Issuer& issuer){
    using P=Pool<Size,2>;
    alignas(P) std::byte storage[sizeof(P)];
    auto* p=std::construct_at(reinterpret_cast<P*>(storage),issuer);
    auto old=p->allocate().value();assert(p->write(old,42));assert(p->release(old));
    std::destroy_at(p);
    std::size_t rejected=0;
    for(unsigned i=0;i<1000;++i){
        p=std::construct_at(reinterpret_cast<P*>(storage),issuer);
        auto current=p->allocate().value();
        assert(old.slot==current.slot&&old.generation==current.generation);
        assert(old.incarnation!=current.incarnation);
        assert(!p->read(old));assert(!p->write(old,99));assert(!p->release(old));rejected+=3;
        assert(p->read(current)==0);assert(p->write(current,7));assert(p->read(current)==7);
        assert(p->release(current)&&p->live_count()==0);
        old=current;std::destroy_at(p);
    }
    std::cout<<"address_reuse,size="<<Size<<",lifetimes=1000,rejected="<<rejected<<'\n';
}
int main(){
    Issuer domain;address_reuse<32>(domain);address_reuse<128>(domain);
    Issuer boundary(std::numeric_limits<std::uint64_t>::max()-1);
    {Pool<32,2> p(boundary);auto h=p.allocate().value();assert(h.incarnation==std::numeric_limits<std::uint64_t>::max());assert(p.release(h));}
    bool rejected=false;try{Pool<32,2> p(boundary);(void)p;}catch(const std::overflow_error&){rejected=true;}
    assert(rejected);assert(!boundary.issue());std::cout<<"issuer_exhaustion,rejected=1\n";
}
