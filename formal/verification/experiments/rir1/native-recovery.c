// Single-threaded native counter recovery contract, linked with a trusted
// RIR2 counter object. Keep all checkpoint objects alive through the test.
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>

#ifdef CHECKED_C
int rir2_forward(uint64_t *, size_t);
int rir2_inverse(uint64_t *, size_t);
#define STEP(fn, slots) fn(slots, 2)
#else
void rir2_forward(uint64_t *);
void rir2_inverse(uint64_t *);
#define STEP(fn, slots) (fn(slots), 1)
#endif

enum { LIMIT = 1024 };
typedef struct { uint64_t value; size_t length; } Ticket;
typedef struct {
    uint64_t value, inputs[LIMIT];
    size_t length;
    const Ticket *active;
    int stopped;
} Counter;

static void close_counter(Counter *c) {
    volatile uint64_t *p = c->inputs;
    for (size_t i = 0; i < LIMIT; ++i) p[i] = 0;
    c->active = NULL;
    c->stopped = 1;
}

static int deliver(Counter *c, uint64_t input) {
    if (c->stopped || c->length >= LIMIT) return 0;
    uint64_t slots[] = {c->value, input};
    c->active = NULL;
    if (!STEP(rir2_forward, slots) || slots[1] != input) {
        close_counter(c);
        return 0;
    }
    c->inputs[c->length++] = input;
    c->value = slots[0];
    return 1;
}

// The harness supplies fresh storage for each checkpoint. Pointer identity
// tests the local one-use rule only. This is not a wire authorization scheme.
static int checkpoint(Counter *c, Ticket *fresh) {
    if (c->stopped || !fresh) return 0;
    *fresh = (Ticket){c->value, c->length};
    c->active = fresh;
    return 1;
}

static int recover(Counter *c, const Ticket *ticket, uint64_t *result) {
    if (c->stopped || !ticket || c->active != ticket) return 0;
    c->active = NULL;
    if (ticket->length != c->length || ticket->value != c->value) return 0;
    uint64_t branch[] = {ticket->value, 0};
    for (size_t i = ticket->length; i > 0; --i) {
        uint64_t mail = c->inputs[i-1];
        branch[1] = mail;
        if (!STEP(rir2_inverse, branch) || branch[1] != mail) return 0;
    }
    if (branch[0] != 1) return 0;
    *result = branch[0];
    return 1;
}

#define REQUIRE(expr) do { if (!(expr)) { fprintf(stderr,"failure at line %d\n",__LINE__); return EXIT_FAILURE; } } while(0)
int main(void) {
    Counter live = {.value=1}, other = {.value=1};
    Ticket zero, foreign, prior, stale, full, bad, retry;
    uint64_t result = 0;
    REQUIRE(checkpoint(&live, &zero) && checkpoint(&other, &foreign));
    Ticket copy = zero;
    REQUIRE(!recover(&live, &foreign, &result));
    REQUIRE(!recover(&live, &copy, &result));
    REQUIRE(!recover(&live, NULL, &result));
    REQUIRE(!result && recover(&live, &zero, &result) && result == 1);
    REQUIRE(!recover(&live, &zero, &result));
    REQUIRE(checkpoint(&live, &prior) && checkpoint(&live, &stale));
    REQUIRE(!recover(&live, &prior, &result));
    uint64_t expected = 1;
    for (size_t i = 1; i <= LIMIT; ++i) {
        uint64_t x = i * UINT64_C(0x9e3779b97f4a7c15);
        uint64_t mail = (x << 17) | (x >> 47);
        expected = (expected + mail) ^ mail;
        REQUIRE(deliver(&live, mail) && live.value == expected);
    }
    REQUIRE(!recover(&live, &stale, &result));
    REQUIRE(checkpoint(&live, &full));
    REQUIRE(!deliver(&live, 5));
    REQUIRE(recover(&live, &full, &result) && result == 1);
    REQUIRE(live.value == expected && live.length == LIMIT);
    REQUIRE(checkpoint(&live, &bad));
    result = 42;
    bad.length--;
    REQUIRE(!recover(&live, &bad, &result) && result == 42);
    REQUIRE(!recover(&live, &bad, &result));
    REQUIRE(checkpoint(&live, &retry) && recover(&live, &retry, &result));
    REQUIRE(result == 1 && live.value == expected && live.length == LIMIT);
    close_counter(&live);
    REQUIRE(!deliver(&live, 3) && !checkpoint(&live, &zero));
    for (size_t i = 0; i < LIMIT; ++i) REQUIRE(live.inputs[i] == 0);
    REQUIRE(recover(&other, &foreign, &result) && other.value == 1);
    close_counter(&other);
    puts("PASS isolated native counter recovery");
    return 0;
}
