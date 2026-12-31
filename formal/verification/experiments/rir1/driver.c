#include <inttypes.h>
#include <stdio.h>
void forward(uint64_t *);
void inverse(uint64_t *);

// Exactly four canonical decimal u64 values per line. scanf may accept
// signed text and cannot safely represent an overflowing conversion.
static int read_vector(uint64_t r[4]) {
    int ch=getchar();
    if (ch==EOF) return ferror(stdin) ? -1 : 0;
    for (int i=0;i<4;i++) {
        uint64_t value=0;
        if (ch<'0' || ch>'9') return -1;
        do {
            unsigned digit=(unsigned)(ch-'0');
            if (value>(UINT64_MAX-digit)/10) return -1;
            value=value*10+digit;
            ch=getchar();
        } while (value && ch>='0' && ch<='9');
        if (ch!=(i==3?'\n':' ')) return -1;
        r[i]=value;
        if (i<3) ch=getchar();
    }
    return 1;
}

int main(void) {
    uint64_t r[4];
    int n;
    while ((n=read_vector(r))==1) {
        for (int k=0;k<4;k++) {
            if (k==0 || k==3) forward(r);
            else inverse(r);
            for (int i=0;i<4;i++)
                if (printf("%" PRIu64 "%c",r[i],i==3?'\n':' ')<0) return 1;
        }
    }
    return n<0 || fflush(stdout)!=0;
}
