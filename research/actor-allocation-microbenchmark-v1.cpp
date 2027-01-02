// Exploratory host microbenchmark: see preregistered protocol; no GC ranking.
#include <array>
#include <cassert>
#include <chrono>
#include <cstdint>
#include <iostream>
#include <memory>
#include <memory_resource>
#include <string_view>
constexpr std::size_t count=64;
template<std::size_t Size> struct Payload {std::array<std::uint64_t,Size/8> words{};};
template<std::size_t Size> [[gnu::noinline]] void fill(Payload<Size>& p,std::uint64_t seed){
    for(std::size_t i=0;i<p.words.size();++i)p.words[i]=seed+3*i;
}
template<std::size_t Size> [[gnu::noinline]] std::uint64_t sum(const Payload<Size>& p){
    std::uint64_t r=0;for(auto w:p.words)r+=w;return r;
}
template<std::size_t Size> struct Pool {
    std::array<Payload<Size>,count> cells{};std::array<std::size_t,count> free{};std::size_t n=count;
    Pool(){for(std::size_t i=0;i<count;++i)free[i]=count-1-i;}
    std::size_t get(){assert(n);return free[--n];}
    void put(std::size_t i){assert(n<count);free[n++]=i;}
};
template<std::size_t Size> std::uint64_t run(unsigned kind,unsigned turns,Pool<Size>& pool){
    std::uint64_t checksum=0;
    for(unsigned turn=0;turn<turns;++turn){
        if(kind==0){
            std::array<std::unique_ptr<Payload<Size>>,count> ptr{};
            for(std::size_t j=0;j<count;++j){ptr[j]=std::make_unique<Payload<Size>>();fill(*ptr[j],turn*count+j);}
            for(auto& p:ptr)checksum+=sum(*p);
        }else if(kind==1){
            std::array<std::size_t,count> slots{};
            for(std::size_t j=0;j<count;++j){slots[j]=pool.get();fill(pool.cells[slots[j]],turn*count+j);}
            for(auto i:slots)checksum+=sum(pool.cells[i]);
            for(auto i:slots)pool.put(i);
            assert(pool.n==count);
        }else{
            std::pmr::monotonic_buffer_resource scratch;
            std::pmr::polymorphic_allocator<Payload<Size>> a(&scratch);
            std::array<Payload<Size>*,count> ptr{};
            for(std::size_t j=0;j<count;++j){ptr[j]=a.allocate(1);std::construct_at(ptr[j]);fill(*ptr[j],turn*count+j);}
            for(auto p:ptr){checksum+=sum(*p);std::destroy_at(p);}scratch.release();
        }
    }
    return checksum;
}
template<std::size_t Size> std::uint64_t expected(unsigned turns){
    const std::uint64_t n=std::uint64_t(turns)*count,w=Size/8;
    return w*n*(n-1)/2+n*3*w*(w-1)/2;
}
template<std::size_t Size> void measure(bool check){
    Pool<Size> pool;const unsigned turns=check?200:20000,warm=check?20:2000,reps=check?1:7;
    std::cout<<"pool_bytes,"<<Size<<','<<sizeof(pool)<<'\n';
    constexpr std::array<std::string_view,3> names{"ownership","pool","region"};
    for(unsigned rep=0;rep<reps;++rep)for(unsigned offset=0;offset<3;++offset){
        auto kind=(rep+offset)%3;assert(run<Size>(kind,warm,pool)==expected<Size>(warm));
        const auto start=std::chrono::steady_clock::now();auto result=run<Size>(kind,turns,pool);
        const auto end=std::chrono::steady_clock::now();assert(result==expected<Size>(turns));
        if(!check)std::cout<<"sample,"<<Size<<','<<names[kind]<<','<<rep<<','<<std::chrono::duration_cast<std::chrono::nanoseconds>(end-start).count()<<','<<result<<'\n';
    }
}
int main(int argc,char** argv){const bool check=argc==2&&std::string_view(argv[1])=="--check";assert(argc==1||check);measure<32>(check);measure<128>(check);if(check)std::cout<<"CHECK_PASS\n";}
