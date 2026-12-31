// Little-endian host fixture. Both guard regions must survive every call.
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
extern void forward(void *);
extern void inverse(void *);

int main(int argc,char **argv) {
    if (argc!=2) return 2;
    int n=atoi(argv[1]);
    if (n<2 || n>128) return 2;
    unsigned char mem[33+128], initial[128];
    void (*steps[])(void *)={forward,inverse,inverse,forward};
    for (;;) {
        memset(mem,0xa5,sizeof mem);
        size_t k=fread(initial,1,n,stdin);
        if (!k && feof(stdin) && !ferror(stdin)) break;
        if (k!=(size_t)n) return 1;
        memcpy(mem+17,initial,n);
        for (int i=0;i<4;i++) {
            steps[i](mem+17);
            for (int j=0;j<(int)sizeof mem;j++)
                if ((j<17 || j>=17+n) && mem[j]!=0xa5) return 1;
            if (i%2 && memcmp(initial,mem+17,n)) return 1;
            if (fwrite(mem+17,1,n,stdout)!=(size_t)n) return 1;
        }
    }
    return fflush(stdout)!=0;
}
