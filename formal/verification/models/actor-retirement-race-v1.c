// Host-only reference ledger. Run on Linux with C11 and pthreads.
// One unit per claim, two actors, one shared credit. No allocator or guest.
#define _XOPEN_SOURCE 700
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <inttypes.h>

#define CHECK(c) do { if (!(c)) { fprintf(stderr, "failed line %d: %s\n", __LINE__, #c); abort(); } } while (0)
enum phase { EMPTY, RESERVED, LIVE, RETIRING };
enum defect { GOOD, SPLIT, STALE, EARLY, PIN, WRAP, REPIN };
static enum defect mode;
struct token { unsigned actor; uint64_t generation, pin_id; };
struct slot { enum phase phase; uint64_t generation; unsigned pins; uint64_t pin_id; };
static struct slot slots[2];
static unsigned used;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_barrier_t gate;

static void enter(void) { CHECK(pthread_mutex_lock(&lock)==0); }
static void leave(void) { CHECK(pthread_mutex_unlock(&lock)==0); }
static void meet(void) {
    int r = pthread_barrier_wait(&gate);
    CHECK(r==0 || r==PTHREAD_BARRIER_SERIAL_THREAD);
}
static void reject(const char *id) {
    fprintf(stderr, "counterexample %s\n", id);
    exit(42);
}
// Reconstruct the physical obligation independently of the mutable ledger.
static void audit(void) {
    unsigned outstanding = 0;
    for (unsigned i=0; i<2; ++i) {
        outstanding += slots[i].phase != EMPTY;
        if (slots[i].pins && slots[i].phase==EMPTY) reject("pinned-release");
    }
    if (outstanding>1) reject("shared-cap");
    if (outstanding!=used) reject("early-refund");
}
static int reserve(unsigned a, int observed_free, struct token *out) {
    enter();
    struct slot *s=&slots[a];
    int ok = s->phase==EMPTY && (mode==SPLIT ? observed_free : used==0)
        && (mode==WRAP || s->generation!=UINT64_MAX);
    if (ok) {
        ++s->generation;
        if (!s->generation) reject("generation-wrap");
        *out=(struct token){a,s->generation,0};
        s->phase=RESERVED;
        ++used;
    }
    audit();
    leave();
    return ok;
}
enum action { PUBLISH, HOLD, RETIRE, UNPIN, RELEASE };
static int apply(struct token t, enum action op, struct token *receipt) {
    if (t.actor>=2) return 0;
    enter();
    struct slot *s=&slots[t.actor];
    int changed=0;
    if (s->generation==t.generation || mode==STALE) {
        if (op==PUBLISH && s->phase==RESERVED) {
            s->phase=LIVE; changed=1;
        } else if (op==HOLD && s->phase==LIVE && !s->pins && s->pin_id!=UINT64_MAX && receipt) {
            ++s->pin_id;
            *receipt=(struct token){t.actor,t.generation,s->pin_id};
            s->pins=1; changed=1;
        } else if (op==RETIRE && (s->phase==RESERVED || s->phase==LIVE)) {
            s->phase=RETIRING; changed=1;
            if (mode==EARLY) --used;
        } else if (op==UNPIN && s->pins && (mode==REPIN || t.pin_id==s->pin_id)) {
            s->pins=0; changed=1;
        } else if (op==RELEASE && s->phase==RETIRING && (!s->pins || mode==PIN)) {
            s->phase=EMPTY; --used; changed=1;
        }
    }
    audit();
    leave();
    return changed;
}

static int step(struct token t, enum action op) {
    return apply(t,op,NULL);
}

struct worker { unsigned id, rounds, wins, cleanups; struct token t; int won; };
static struct worker pair[2];
static void *contend(void *arg) {
    struct worker *w=arg;
    struct worker *other=&pair[1-w->id];
    for (unsigned n=0; n<w->rounds; ++n) {
        enter();
        int snapshot=used==0;
        leave();
        CHECK(snapshot);
        meet(); // Force identical observations before either admission.
        w->won=reserve(w->id,snapshot,&w->t);
        if (w->won) {
            ++w->wins;
            CHECK(step(w->t,PUBLISH));
            struct token first;
            CHECK(apply(w->t,HOLD,&first));
            CHECK(step(first,UNPIN));
            CHECK(apply(w->t,HOLD,&w->t));
            if (step(first,UNPIN)) reject("stale-unpin");
        }
        meet();
        CHECK(w->won+other->won==1);
        struct token t=w->won?w->t:other->t;
        // Both workers try to finalize the same live allocation.
        w->cleanups+=(unsigned)step(t,RETIRE);
        meet();
        CHECK(!step(t,RELEASE));
        struct token ignored;
        CHECK(!reserve(1-t.actor,0,&ignored));
        meet();
        if (w->won) {
            CHECK(step(t,UNPIN));
            CHECK(step(t,RELEASE));
            CHECK(!step(t,RELEASE));
        }
        meet();
    }
    return NULL;
}

int main(int argc, char **argv) {
    const char *names[]={"good","split","stale","early","pin","wrap","repin"};
    CHECK(argc==2);
    unsigned m=0;
    while (m<7 && strcmp(argv[1],names[m])) ++m;
    CHECK(m<7);
    mode=(enum defect)m;
    unsigned rounds=mode==GOOD?10000:1;
    CHECK(pthread_barrier_init(&gate,NULL,2)==0);
    pthread_t threads[2];
    for (unsigned i=0;i<2;++i) {
        pair[i].id=i; pair[i].rounds=rounds;
        CHECK(pthread_create(&threads[i],NULL,contend,&pair[i])==0);
    }
    for (unsigned i=0;i<2;++i) CHECK(pthread_join(threads[i],NULL)==0);
    CHECK(pthread_barrier_destroy(&gate)==0);
    CHECK(pair[0].wins+pair[1].wins==rounds);
    CHECK(pair[0].cleanups+pair[1].cleanups==rounds);
    CHECK(used==0);

    unsigned cycles=mode==GOOD?1000000:2;
    struct token old={0,0,0},t;
    for (unsigned i=0;i<cycles;++i) {
        CHECK(reserve(0,1,&t));
        if (i%2==0) CHECK(step(t,PUBLISH)); // otherwise cancel before publication
        CHECK(step(t,RETIRE));
        if (i && step(old,RELEASE)) reject("stale-token");
        CHECK(step(t,RELEASE));
        old=t;
    }
    slots[0].generation=UINT64_MAX;
    CHECK(!reserve(0,1,&t));
    CHECK(used==0);
    printf("rounds=%u cycles=%u stale_rejected=%u outstanding=%u\n",
           rounds,cycles,cycles-1,used);
}
