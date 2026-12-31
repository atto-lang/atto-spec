// Reference only: mutex serializes snapshot validation and publication.
// Caller authentication and charge fit are abstract Boolean inputs.
#include <cstdint>
#include <limits>
#include <mutex>
#include <stdexcept>
#include <cstdlib>
#include <cstdio>
#include <barrier>
#include <thread>
using U=std::uint64_t;
struct State { U version,active; bool operator==(const State&) const=default; };
enum class Op {reserve,transfer,retire};
class Budget {
    const U limit_,slots_; State state_; std::mutex m_;
public:
    Budget(U limit,U slots,State s):limit_(limit),slots_(slots),state_(s){
        if(!limit||!slots||s.version>limit||s.active>slots||s.active>limit-s.version)throw std::invalid_argument("invalid state");
    }
    State read(){std::lock_guard lock(m_);return state_;}
    bool commit(State observed,Op op,bool auth,bool fits){
        std::lock_guard lock(m_);
        if(observed!=state_)return false;
        const U slack=limit_-state_.version-state_.active;
        switch(op){
        case Op::reserve: if(state_.active==slots_||!fits||slack<2)return false; ++state_.active;break;
        case Op::transfer: if(!state_.active||!auth||!fits||!slack)return false;break;
        case Op::retire: if(!state_.active||!auth)return false;--state_.active;break;
        default:return false;
        }
        ++state_.version;return true;
    }
};
static void check(bool b){if(!b)std::abort();}
int main(){
    unsigned long long cases=0,accepted=0,denied=0,drained=0;
    for(U limit=1;limit<=48;++limit)for(U slots=1;slots<=8;++slots)
    for(U v=0;v<=limit;++v)for(U n=0;n<=slots&&n<=limit-v;++n){
        State init{v,n};
        for(unsigned o=0;o<3;++o)for(unsigned auth=0;auth<2;++auth)for(unsigned fits=0;fits<2;++fits)for(unsigned stale=0;stale<2;++stale){
            Budget b(limit,slots,init);State observed=init;if(stale)observed.version^=1;
            const bool expected=!stale&&(o==0?(n<slots&&fits&&v+n+2<=limit):o==1?(n&&auth&&fits&&v+n+1<=limit):(n&&auth&&v<limit));
            bool got=b.commit(observed,static_cast<Op>(o),auth,fits);check(got==expected);++cases;
            State after=b.read();if(got){++accepted;check(after.version==v+1);check(after.active==(o==0?n+1:o==2?n-1:n));}else{++denied;check(after==init);}
            check(after.version<=limit&&after.active<=slots&&after.active<=limit-after.version);
        }
        Budget b(limit,slots,init);while(b.read().active){check(b.commit(b.read(),Op::retire,true,false));++drained;}check(b.read()==State{v+n,0});
    }
    constexpr U M=std::numeric_limits<U>::max();
    {Budget b(M,M,{0,M});check(!b.commit(b.read(),Op::reserve,true,true));check(!b.commit(b.read(),Op::transfer,true,true));check(b.commit(b.read(),Op::retire,true,false));check(b.read()==State{1,M-1});}
    {Budget b(M,2,{M-2,2});check(!b.commit(b.read(),Op::transfer,true,true));check(b.commit(b.read(),Op::retire,true,false));check(b.commit(b.read(),Op::retire,true,false));check(b.read()==State{M,0});check(!b.commit(b.read(),Op::reserve,true,true));}
    for(unsigned i=0;i<128;++i){
        Budget b(3,2,{0,0});auto s=b.read();std::barrier sync(3);bool a=false,c=false;
        std::thread t([&]{sync.arrive_and_wait();a=b.commit(s,Op::reserve,true,true);});
        std::thread u([&]{sync.arrive_and_wait();c=b.commit(s,Op::reserve,true,true);});sync.arrive_and_wait();t.join();u.join();
        check(a!=c);check(b.read()==State{1,1});check(b.commit(b.read(),Op::retire,true,false));check(b.read()==State{2,0});
    }
    std::printf("CBC_VERSION_BUDGET_PASS cases=%llu admitted=%llu denied=%llu drain_steps=%llu races=128\n",cases,accepted,denied,drained);
}
