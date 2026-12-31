// Linux x86-64 host qualification. Both mailboxes dispatch the same LLVM object.
#include <cstdint>
#include <cstring>
#include <iostream>
#include <fstream>
#include <memory>
#include <stdexcept>
#include <variant>
#include <vector>
#ifdef FORGE_MAILBOX
#include "runtime/ActorAdtMailboxV1.hpp"
using Box=oresforge::runtime::ActorAdtMailboxV1;
#else
#include "oreslang/runtime/TrustedActorAdtMailboxV1.hpp"
using namespace oreslang::runtime;
using Box=TrustedActorAdtMailboxV1;
#endif
using Wire=Box::Wire;
using Status=Box::PollStatus;
extern "C" void forward(void*);
extern "C" void inverse(void*);

static void require(bool ok) {
    if (!ok) throw std::logic_error("counter invariant failed");
}
constexpr unsigned capacity=32;
struct Lane {
#ifdef FORGE_MAILBOX
    Box box;
    const oresforge::runtime::ActorRef receiver;
    explicit Lane(unsigned id):box(id,capacity,15*capacity),receiver(box.ref()) {}
    bool send(std::int64_t msg) { return box.try_send(receiver,Wire::SomeOk{msg}); }
    void check_size(unsigned n) { require(box.queued()==n); }
#else
    // Keep one staging allocation so a full queue exercises ticket cleanup.
    const TrustedBufferActor sender{1,1},receiver;
    std::shared_ptr<TrustedActorBufferPool> pool=
        std::make_shared<TrustedActorBufferPool>(1,15*(capacity+1),capacity+1);
    Box box;
    explicit Lane(unsigned id):receiver{id,1},box(pool,receiver,capacity) {}
    bool send(std::int64_t msg) {
        try { box.send(sender,Wire::SomeOk{msg}); return true; }
        catch (const std::logic_error& e) {
            if (std::strcmp(e.what(),"buffer mailbox full")) throw;
            return false;
        }
    }
    void check_size(unsigned n) {
        require(box.pending()==n && pool->used_bytes()==15*n && !pool->has_active_loans());
    }
#endif
    std::uint64_t state=1, delivered=0;
    void dispatch(std::uint64_t expectedMessage,void (*step)(void*)) {
        auto out=box.poll(receiver);
        auto msg=std::get<Wire::SomeOk>(std::get<Box::Value>(out)).value;
        std::uint64_t candidate[]={state,static_cast<std::uint64_t>(msg)};
        if (candidate[1]!=expectedMessage) {
            box.abort();
            throw std::runtime_error("unexpected replay input");
        }
        step(candidate);
        require(candidate[1]==expectedMessage);
        state=candidate[0];
        ++delivered;
    }
    void finish() {
        check_size(0);
        require(std::get<Status>(box.poll(receiver))==Status::OpenEmpty);
        box.close_graceful();
        require(std::get<Status>(box.poll(receiver))==Status::Closed);
    }
};

static std::uint64_t amount(std::uint64_t i) {
    auto x=i*UINT64_C(0x9e3779b97f4a7c15);
    return (x<<17)|(x>>47);
}
static std::int64_t wire(std::uint64_t bits) {
    return bits<=INT64_MAX ? std::int64_t(bits) : -1-std::int64_t(~bits);
}
static void controls() {
    Lane a(2),b(3);
    for(unsigned i=0;i<capacity;i++) require(a.send(i));
    require(!a.send(0));
#ifdef FORGE_MAILBOX
    require(std::get<Status>(a.box.poll(b.receiver))==Status::Stale);
#else
    try { (void)a.box.poll(b.receiver); throw std::runtime_error("wrong recipient"); }
    catch(const std::logic_error& e) { require(!std::strcmp(e.what(),"incorrect mailbox recipient")); }
#endif
    a.check_size(capacity);
    require(a.box.abort()==capacity);
    a.check_size(0);
    require(a.state==1 && !a.delivered);
#ifdef FORGE_MAILBOX
    const auto next=a.box.restart_drained();
    require(a.box.try_send(next,Wire::SomeOk{12}));
    require(std::get<Status>(a.box.poll(a.receiver))==Status::Stale);
    a.check_size(1);
    require(std::get<Wire::SomeOk>(std::get<Box::Value>(a.box.poll(next))).value==12);
    a.box.close_graceful();
    require(std::get<Status>(a.box.poll(next))==Status::Closed);
#else
    const TrustedBufferActor next{a.receiver.id,a.receiver.incarnation+1};
    Box restarted(a.pool,next,capacity);
    restarted.send(a.sender,Wire::SomeOk{12});
    try { (void)restarted.poll(a.receiver); throw std::runtime_error("stale poll"); }
    catch(const std::logic_error& e) { require(!std::strcmp(e.what(),"incorrect mailbox recipient")); }
    require(restarted.pending()==1 && a.pool->used_bytes()==15);
    require(std::get<Wire::SomeOk>(std::get<Box::Value>(restarted.poll(next))).value==12);
    restarted.close_graceful();
    require(std::get<Status>(restarted.poll(next))==Status::Closed);
#endif
    a.check_size(0);
    require(b.send(9) && b.send(8));
    try { b.dispatch(8,inverse); throw std::logic_error("wrong order accepted"); }
    catch(const std::runtime_error& e) { require(!std::strcmp(e.what(),"unexpected replay input")); }
    b.check_size(0);
    require(!b.delivered && b.state==1);
    require(std::get<Status>(b.box.poll(b.receiver))==Status::Closed);
}
int main(int argc, char** argv) {
    require(argc==1 || argc==2);
    std::ofstream trace;
    if(argc==2) {
        trace.exceptions(std::ios::failbit | std::ios::badbit);
        trace.open(argv[1],std::ios::binary);
    }
    auto record=[&](std::uint64_t state) {
        // Linux x86-64 fixture, little endian. Record observed state only.
        if(argc==2) trace.write(reinterpret_cast<const char*>(&state),sizeof state);
    };
    controls();
    constexpr unsigned count=1000000;
    static_assert(count%capacity==0);
    // Only the independent test oracle stores a history.
    std::vector<std::uint64_t> oracle(count+1);
    oracle[0]=1;
    Lane live(2);
    for(unsigned base=0;base<count;base+=capacity) {
        for(unsigned i=base+1;i<=base+capacity;i++) {
            auto m=amount(i);
            require(live.send(wire(m)));
            oracle[i]=(oracle[i-1]+m)^m;
        }
        live.check_size(capacity);
        for(unsigned i=base+1;i<=base+capacity;i++) {
            live.dispatch(amount(i),forward);
            require(live.state==oracle[i]);
            record(live.state);
        }
        live.check_size(0);
    }
    const auto mid=live.state;
    require(mid==UINT64_C(769974851575993129) && live.delivered==count);
    Lane branch(3);
    branch.state=mid;
    for(unsigned base=count;base;base-=capacity) {
        for(unsigned j=0;j<capacity;j++) require(branch.send(wire(amount(base-j))));
        branch.check_size(capacity);
        for(unsigned j=0;j<capacity;j++) {
            branch.dispatch(amount(base-j),inverse);
            require(branch.state==oracle[base-j-1]);
            record(branch.state);
        }
        branch.check_size(0);
    }
    branch.finish();
    require(branch.delivered==count && branch.state==1 && live.state==mid);
    live.finish();
    if(argc==2) trace.close();
    std::cout<<"deliveries="<<live.delivered<<" inverse="<<branch.delivered
             <<" live="<<live.state<<" recovered="<<branch.state<<"\n";
}
