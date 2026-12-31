/* Test actual gcd() from the fixed-width C reference against binary GCD. */
#define main rational_reference_main
#include "exact-rational-i64-v1.c"
#undef main
static uint64_t binary_gcd(uint64_t a, uint64_t b) {
    if (!a || !b) return a | b;
    unsigned shift = 0;
    while (((a | b) & 1) == 0) { a >>= 1; b >>= 1; shift++; }
    while ((a & 1) == 0) a >>= 1;
    do {
        while ((b & 1) == 0) b >>= 1;
        if (a > b) { uint64_t t = a; a = b; b = t; }
        b -= a;
    } while (b != 0);
    return a << shift;
}
static uint64_t pairs;
static void verify_pair(uint64_t a, uint64_t b) {
    uint64_t actual = gcd(a,b), expected = binary_gcd(a,b);
    if (actual != expected || (actual == 0 ? (a | b) != 0 : a % actual != 0 || b % actual != 0)) {
        fprintf(stderr,"GCD_MISMATCH a=%" PRIu64 " b=%" PRIu64 " expected=%" PRIu64 " actual=%" PRIu64 "\n",a,b,expected,actual);
        exit(1);
    }
    pairs++;
}
int main(void) {
    for (uint64_t a=0;a<256;a++) for (uint64_t b=0;b<256;b++) verify_pair(a,b);
    const uint64_t values[]={0,1,2,3,UINT64_C(1)<<63,UINT64_MAX-1,UINT64_MAX};
    for (size_t i=0;i<sizeof values/sizeof *values;i++) for(size_t j=0;j<sizeof values/sizeof *values;j++) verify_pair(values[i],values[j]);
    for (unsigned i=0;i<100000;i++) { uint64_t a=next(),b=next(); verify_pair(a,b); }
    printf("GCD_REFERENCE_PASS pairs=%" PRIu64 "\n",pairs);
    return 0;
}
