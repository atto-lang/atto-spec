/* Standalone bounded-width reference, not a production backend implementation.
 * Positive uint64 scale ratio; exact conversion, inexact before range. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <inttypes.h>
#include <limits.h>

enum status { OK, INEXACT, RANGE, INVALID };
struct result { enum status status; int64_t value; };
static struct result error(enum status s) { return (struct result){s, 0}; }
static uint64_t gcd(uint64_t a, uint64_t b) {
    while (b != 0) { uint64_t r = a % b; a = b; b = r; }
    return a;
}
static struct result convert(int64_t x, uint64_t n, uint64_t d) {
    if (!n || !d) return error(INVALID);
    /* Unsigned subtraction is defined even for INT64_MIN. */
    uint64_t mag = x < 0 ? UINT64_C(0) - (uint64_t)x : (uint64_t)x;
    uint64_t g = gcd(n, d); n /= g; d /= g;
    g = gcd(mag, d); mag /= g; d /= g;
#ifndef MUT_TRUNCATE
    if (d != 1) return error(INEXACT);
#endif
    uint64_t limit = x < 0 ? (UINT64_C(1) << 63) : (uint64_t)INT64_MAX;
#ifdef MUT_REJECT_MIN
    limit = (uint64_t)INT64_MAX;
#endif
#ifndef MUT_WRAP
    if (mag > limit / n) return error(RANGE);
#else
    (void)limit;
#endif
    uint64_t product = mag * n;
#ifdef MUT_TRUNCATE
    product /= d;
#endif
    if (x < 0 && product == (UINT64_C(1) << 63)) return (struct result){OK, INT64_MIN};
    /* Positive cast is representable on the admitted baseline path. */
    return (struct result){OK, x < 0 ? -(int64_t)product : (int64_t)product};
}
/* Wider independent oracle; signed i64 * positive u64 fits signed i128. */
static struct result oracle(int64_t x, uint64_t n, uint64_t d) {
    if (!n || !d) return error(INVALID);
    __int128 p = (__int128)x * (__int128)n;
    if (p % (__int128)d != 0) return error(INEXACT);
    __int128 y = p / (__int128)d;
    if (y < INT64_MIN || y > INT64_MAX) return error(RANGE);
    return (struct result){OK, (int64_t)y};
}
static uint64_t checked;
static uint64_t counts[4];
static void check(int64_t x, uint64_t n, uint64_t d) {
    struct result expected = oracle(x,n,d), actual = convert(x,n,d);
    if (actual.status != expected.status || actual.value != expected.value) {
        fprintf(stderr,"MISMATCH x=%" PRId64 " n=%" PRIu64 " d=%" PRIu64 " expected=%d/%" PRId64 " got=%d/%" PRId64 "\n",x,n,d,(int)expected.status,expected.value,(int)actual.status,actual.value);
        exit(1);
    }
    checked++; counts[expected.status]++;
}
static uint64_t rng = UINT64_C(0x8ce7c8c9af01b753);
static uint64_t next(void) { rng ^= rng << 13; rng ^= rng >> 7; rng ^= rng << 17; return rng; }
static int64_t signed_bits(uint64_t v) {
    return v <= (uint64_t)INT64_MAX ? (int64_t)v : INT64_MIN + (int64_t)(v - (UINT64_C(1)<<63));
}
int main(void) {
    for (int64_t x=-128;x<=127;x++) for(uint64_t n=1;n<=24;n++) for(uint64_t d=1;d<=24;d++) check(x,n,d);
    const int64_t values[]={INT64_MIN,INT64_MIN+1,-2,-1,0,1,2,INT64_MAX-1,INT64_MAX};
    const uint64_t ratios[]={0,1,2,3,UINT64_C(1)<<63,UINT64_MAX-1,UINT64_MAX};
    for(size_t i=0;i<sizeof values/sizeof *values;i++) for(size_t j=0;j<sizeof ratios/sizeof *ratios;j++) for(size_t k=0;k<sizeof ratios/sizeof *ratios;k++) check(values[i],ratios[j],ratios[k]);
    for(unsigned i=0;i<100000;i++) {
        int64_t x=signed_bits(next()); uint64_t n=next(),d=next();
        check(x,n,d); check(x,n,n); check(x,n,1); check(x,1,d);
    }
    printf("RATIONAL_I64_REFERENCE_PASS cases=%" PRIu64 " ok=%" PRIu64 " inexact=%" PRIu64 " range=%" PRIu64 " invalid=%" PRIu64 "\n",checked,counts[OK],counts[INEXACT],counts[RANGE],counts[INVALID]);
    return 0;
}
