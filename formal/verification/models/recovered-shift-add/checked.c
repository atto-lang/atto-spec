/* Independent C reference: not compiled Atto source. */
#include <stdint.h>
/* Unsigned magnitude avoids signed negation of INT64_MIN. */
static uint64_t magnitude(int64_t x) {
    return x < 0 ? 0 - (uint64_t)x : (uint64_t)x;
}
static int mul_checked(int64_t a,int64_t b,int64_t *v) {
    uint64_t x=magnitude(a),y=magnitude(b);
    int negative=(a<0)!=(b<0);
    uint64_t limit=negative ? (UINT64_C(1)<<63) : (uint64_t)INT64_MAX;
    uint64_t product=0;
    if (!y || !x) { *v=0; return 1; }
    if (x>limit) return 0;
    while (y) {
        if (y & 1) {
            if (x>limit-product) return 0;
            product+=x;
        }
        y >>= 1;
        if (y) {
            if (x>limit-x) return 0;
            x+=x;
        }
    }
    if (negative && product==(UINT64_C(1)<<63)) *v=INT64_MIN;
    else *v=negative ? -(int64_t)product : (int64_t)product;
    return 1;
}
static int checked(int op,int64_t a,int64_t b,int64_t *v) {
    switch (op) {
    case 0: return !__builtin_add_overflow(a,b,v);
    case 1: return !__builtin_sub_overflow(a,b,v);
    case 2: return mul_checked(a,b,v);
    case 3: *v=a^b; return 1;
    default: return 0;
    }
}
int status(int op,int64_t a,int64_t b) {int64_t v=0; return checked(op,a,b,&v);}
int64_t value(int op,int64_t a,int64_t b) {int64_t v=0; return checked(op,a,b,&v)?v:0;}
