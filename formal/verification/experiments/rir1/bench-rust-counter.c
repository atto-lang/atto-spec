// Linux x86-64. Link the generated two-row counter assembly as a separate object.
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
void rir2_forward(uint64_t *);
void rir2_inverse(uint64_t *);

enum { COUNT = 1000000, ROUNDS = 50 };

static uint64_t message(uint64_t index) {
    uint64_t x = index * UINT64_C(0x9e3779b97f4a7c15);
    return x << 17 | x >> 47;
}

static double now(void) {
    clock_t t = clock();
    if (t == (clock_t)-1) exit(2);
    return (double)t / CLOCKS_PER_SEC;
}

int main(void) {
    // Volatile stores and reads keep the baseline history observable.
    volatile uint64_t *history = malloc(sizeof(uint64_t) * COUNT);
    if (!history) return 2;
    double seconds[2] = {0,0};
    for (int round = 0; round < ROUNDS; ++round) {
        uint64_t checkpoint = 0;
        for (int pass = 0; pass < 2; ++pass) {
            int saved = (round + pass) % 2;
            uint64_t r[2] = {1,0};
            double start = now();
            for (int i = 0; i < COUNT; ++i) {
                if (saved) history[i] = r[0];
                r[1] = message((uint64_t)round * COUNT + i + 1);
                rir2_forward(r);
            }
            if (pass == 0) checkpoint = r[0];
            if (r[0] != checkpoint || (!round && r[0] != UINT64_C(769974851575993129))) return 1;
            for (int i = COUNT; i > 0; --i) {
                if (saved) r[0] = history[i-1];
                else {
                    r[1] = message((uint64_t)round * COUNT + i);
                    rir2_inverse(r);
                }
            }
            seconds[saved] += now() - start;
            if (r[0] != 1) return 1;
        }
    }
    for (int i = 0; i < 2; ++i)
        printf("%s transitions=%d history_bytes=%zu cpu_seconds=%.6f\n",
               i ? "restore" : "inverse", 2*COUNT*ROUNDS,
               i ? sizeof(uint64_t)*COUNT : (size_t)0, seconds[i]);
    free((void *)history);
    return 0;
}
