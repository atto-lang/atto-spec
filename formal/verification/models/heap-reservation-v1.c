/* HOST_ONLY: mutex-serialized reservation, real heap, deterministic failure injection. */
#include <assert.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define CAP 512u
#define N 100000u
static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER;
static size_t used, peak, allocations, releases, rollbacks, denied;
struct block { void *p; size_t n; };
static struct block acquire(size_t n, int fail) {
    assert(pthread_mutex_lock(&mu)==0);
    if (!n || used > CAP || n > CAP-used) {
        ++denied; assert(pthread_mutex_unlock(&mu)==0); return (struct block){0};
    }
    used += n; if(used>peak) peak=used;
    assert(pthread_mutex_unlock(&mu)==0);
    void *p=fail?NULL:malloc(n);
    assert(pthread_mutex_lock(&mu)==0);
    if (!p) { assert(used>=n); used-=n; ++rollbacks; }
    else ++allocations;
    assert(pthread_mutex_unlock(&mu)==0);
    return (struct block){p,p?n:0};
}
static void release(struct block *b) {
    if(!b->p) return;
    size_t n=b->n; free(b->p); *b=(struct block){0};
    assert(pthread_mutex_lock(&mu)==0);
    assert(used>=n); used-=n; ++releases;
    assert(pthread_mutex_unlock(&mu)==0);
}
static void *worker(void *unused) {
    (void)unused;
    for(unsigned i=0;i<N;i++) {
        size_t n=1+i%64;
        struct block b=acquire(n,i%7==0);
        if(b.p) { memset(b.p,0xa5,n); assert(((unsigned char*)b.p)[n-1]==0xa5); }
        release(&b); release(&b);
    }
    return NULL;
}
int main(void) {
    struct block full=acquire(CAP,0), refused=acquire(1,0);
    assert(full.p && !refused.p); release(&full);
    struct block failed=acquire(CAP,1); assert(!failed.p && used==0);
    pthread_t threads[8];
    for(unsigned i=0;i<8;i++) assert(pthread_create(&threads[i],NULL,worker,NULL)==0);
    for(unsigned i=0;i<8;i++) assert(pthread_join(threads[i],NULL)==0);
    assert(used==0 && peak<=CAP && allocations==releases);
    assert(allocations+rollbacks+denied==8*N+3);
    printf("PASS attempts=%u allocations=%zu releases=%zu rollbacks=%zu denied=%zu peak=%zu live=%zu\n",8*N+3,allocations,releases,rollbacks,denied,peak,used);
}
