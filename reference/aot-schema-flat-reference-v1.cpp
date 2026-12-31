// Host-only C++17 flat-schema reference. No Atto guest or compiler claim.
#include <array>
#include <cassert>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string_view>

namespace schema {
using Key = std::string_view;
enum class Tag { integer, string, none, unit, boolean };
enum class Kind { missing, optional_absent, extra, mismatch };
enum class Error { none, invalid_key, noncanonical, work_limit, report_limit };
struct Field { Key key; Tag tag; bool required; };
struct Entry { Key key; Tag tag; };
struct Issue { Key key; Kind kind; };
struct Result { Error error; std::size_t count; bool valid; };

// Compare unsigned UTF-8 bytes; no locale or normalization.
int compare(Key a, Key b) {
    const auto n = a.size() < b.size() ? a.size() : b.size();
    for (std::size_t i=0; i<n; ++i) {
        const auto x=static_cast<unsigned char>(a[i]);
        const auto y=static_cast<unsigned char>(b[i]);
        if (x != y) return x < y ? -1 : 1;
    }
    return a.size()==b.size() ? 0 : a.size()<b.size() ? -1 : 1;
}
bool utf8(Key k) {
    for (std::size_t i=0; i<k.size();) {
        auto a=static_cast<unsigned char>(k[i++]);
        if (a<0x80) continue;
        unsigned n=0, cp=0, min=0;
        if (a>=0xc2 && a<=0xdf) { n=1; cp=a&31; min=0x80; }
        else if (a>=0xe0 && a<=0xef) { n=2; cp=a&15; min=0x800; }
        else if (a>=0xf0 && a<=0xf4) { n=3; cp=a&7; min=0x10000; }
        else return false;
        if (n>k.size()-i) return false;
        for (unsigned j=0;j<n;++j) {
            auto b=static_cast<unsigned char>(k[i++]);
            if ((b&0xc0)!=0x80) return false;
            cp=(cp<<6)|(b&63);
        }
        if (cp<min || cp>0x10ffff || (cp>=0xd800 && cp<=0xdfff)) return false;
    }
    return true;
}
bool charge(std::size_t& work, std::size_t n) {
    if (n>work) return false;
    work-=n; return true;
}
template<class T> Error admit(const T* values, std::size_t n, std::size_t& work) {
    for (std::size_t i=0;i<n;++i) {
        auto k=values[i].key;
        if (!charge(work,1) || !charge(work,k.size())) return Error::work_limit;
        if (!utf8(k)) return Error::invalid_key;
        if (i) {
            auto prev=values[i-1].key;
            if (!charge(work,prev.size()<k.size()?prev.size():k.size())) return Error::work_limit;
            if (compare(prev,k)>=0) return Error::noncanonical;
        }
    }
    return Error::none;
}
// Inputs are stable, nonaliasing, normalized arrays with valid pointer/length
// pairs. Output capacity refers to caller-owned Issue slots, disjoint from input.
// Output is unchanged on failure: dry-run then replay an infallible traversal.
// Logical work includes admission and merge comparisons, not physical replay.
Result diff(const Field* f,std::size_t nf,const Entry* e,std::size_t ne,
            bool exact,std::size_t work,Issue* out,std::size_t cap) {
    auto err=admit(f,nf,work);
    if (err==Error::none) err=admit(e,ne,work);
    if (err!=Error::none) return {err,0,false};
    auto pass=[&](bool emit,std::size_t budget)->Result {
        std::size_t i=0,j=0,count=0; bool valid=true;
        while(i<nf || j<ne) {
            if (!charge(budget,1)) return {Error::work_limit,0,false};
            int order;
            if(i==nf) order=1;
            else if(j==ne) order=-1;
            else {
                auto a=f[i].key,b=e[j].key;
                if (!charge(budget,a.size()<b.size()?a.size():b.size())) return {Error::work_limit,0,false};
                order=compare(a,b);
            }
            Issue issue{}; bool report=true;
            if(order<0) { issue={f[i].key,f[i].required?Kind::missing:Kind::optional_absent}; ++i; }
            else if(order>0) { issue={e[j++].key,Kind::extra}; }
            else { issue={f[i].key,Kind::mismatch}; report=f[i].tag!=e[j].tag; ++i; ++j; }
            if(!report) continue;
            if(count==cap) return {Error::report_limit,0,false};
            if(emit) out[count]=issue;
            ++count;
            if(issue.kind==Kind::missing || issue.kind==Kind::mismatch || (exact&&issue.kind==Kind::extra)) valid=false;
        }
        return {Error::none,count,valid};
    };
    auto r=pass(false,work);
    if(r.error!=Error::none) return r;
    return pass(true,work);
}
} // namespace schema

int main() {
    using namespace schema;
    std::size_t cases=0, failures=0;
    const std::array<Key,3> keys={"a","\xee\x80\x80","\xf0\x90\x80\x80"}; // U+E000 before U+10000
    assert(compare(keys[1],keys[2])<0);
    assert(compare("e\xcc\x81","\xc3\xa9")<0); // no normalization
    for (auto bad : {Key("\xc0\x80"),Key("\xed\xa0\x80"),Key("\xf4\x90\x80\x80"),Key("\xe2\x82"),Key("\x80")}) assert(!utf8(bad));
    for (auto good : {Key(""),Key("\x7f"),Key("\xc2\x80"),Key("\xf4\x8f\xbf\xbf"),Key("\0",1)}) assert(utf8(good));
    for(unsigned s=0;s<27;++s) for(unsigned v=0;v<27;++v) for(bool exact:{false,true}) {
        std::array<Field,3> fields{}; std::array<Entry,3> entries{};
        std::array<Issue,3> expected{}; std::size_t nf=0,ne=0,n=0; bool valid=true;
        unsigned sd=s,vd=v;
        for(auto k:keys) {
            auto a=sd%3,b=vd%3; sd/=3;vd/=3;
            if(a) fields[nf++]={k,Tag::integer,a==2};
            if(b) entries[ne++]={k,b==1?Tag::integer:Tag::none};
            if(!a && b) {expected[n++]={k,Kind::extra};if(exact)valid=false;}
            else if(a && !b) {expected[n++]={k,a==2?Kind::missing:Kind::optional_absent};if(a==2)valid=false;}
            else if(a && b==2) {expected[n++]={k,Kind::mismatch};valid=false;}
        }
        for(std::size_t work:{0u,1u,5u,15u,1000u}) for(std::size_t cap=0;cap<=3;++cap) {
            std::array<Issue,3> out; out.fill({"sentinel",Kind::extra});
            auto r=diff(fields.data(),nf,entries.data(),ne,exact,work,out.data(),cap);
            if(r.error==Error::none) {
                assert(r.count==n && r.valid==valid);
                for(std::size_t i=0;i<n;++i) assert(out[i].key==expected[i].key && out[i].kind==expected[i].kind);
                for(std::size_t i=n;i<3;++i) assert(out[i].key=="sentinel");
            } else {
                assert(r.count==0 && !r.valid);
                for(auto x:out) assert(x.key=="sentinel");
                ++failures;
            }
            if(work==1000) assert(r.error==(cap<n?Error::report_limit:Error::none));
            ++cases;
        }
    }
    const Field dup[]={{"a",Tag::integer,true},{"a",Tag::integer,false}};
    const Entry bad[]={{"\xed\xa0\x80",Tag::none}};
    const Entry unsorted[]={{keys[2],Tag::integer},{keys[1],Tag::integer}};
    Issue out={"sentinel",Kind::extra};
    assert(diff(dup,2,nullptr,0,true,100,&out,1).error==Error::noncanonical);
    assert(diff(nullptr,0,bad,1,true,100,&out,1).error==Error::invalid_key);
    assert(diff(nullptr,0,unsorted,2,true,100,&out,1).error==Error::noncanonical);
    assert(out.key=="sentinel");
    std::printf("HOST_ONLY cases=%zu transactional_errors=%zu\n",cases,failures);
}
