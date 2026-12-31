/* HOST_ONLY: atomic sequential reservation arithmetic; no compiler claim. */
#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <inttypes.h>
#include <stdlib.h>
static int reserve(uint64_t *used, uint64_t cap, uint64_t n) {
    if (*used > cap || n > cap - *used) return 0;
    *used += n;
    return 1;
}
static int transfer(uint64_t *from, uint64_t *to, uint64_t cap, uint64_t n) {
    if (from == to || n > *from || *to > cap || n > cap - *to) return 0;
    *from -= n;
    *to += n;
    return 1;
}
int main(void) {
    uint64_t count=0;
    for (uint64_t a=0;a<64;a++) for (uint64_t c=0;c<64;c++) for (uint64_t n=0;n<64;n++) {
        uint64_t x=a; int ok=reserve(&x,c,n);
        assert(ok==(a+n<=c)); assert(x==(ok?a+n:a)); count++;
    }
    const uint64_t v[]={0,1,2,UINT32_MAX-1,UINT32_MAX,UINT32_MAX+UINT64_C(1),UINT64_MAX/2,UINT64_MAX-1,UINT64_MAX};
    for(size_t i=0;i<9;i++) for(size_t j=0;j<9;j++) for(size_t k=0;k<9;k++) {
        uint64_t a=v[i],b=v[j],c=v[k],x=a; int ok=reserve(&x,b,c);
        assert(ok==((__uint128_t)a+c<=b)); assert(x==(ok?a+c:a)); count++;
        for(size_t l=0;l<9;l++) {
            uint64_t n=v[l],from=a,to=b;
            ok=transfer(&from,&to,c,n);
            assert(ok==(n<=a && (__uint128_t)b+n<=c));
            assert(from==(ok?a-n:a) && to==(ok?b+n:b));
            assert((__uint128_t)from+to==(__uint128_t)a+b); count++;
        }
    }
    uint64_t x=0; for(int i=0;i<1000000;i++){assert(reserve(&x,64,64));assert(x==64);x-=64;} assert(x==0);
    printf("PASS cases=%" PRIu64 " churn=1000000\n",count);
    return 0;
}
