// Standalone validation of exact RIR1 Wasm bytes against an independent input.
// No runtime, disassembler, emitter or general Wasm parser is needed.
#include <stdint.h>
#include <stdio.h>
#include <string.h>

typedef struct { unsigned op, d, s; } row;
static row program[256];
static FILE *binary;

static int expect(unsigned byte) {
    return fgetc(binary)==(int)byte;
}

// Body and code lengths are below 16384 by the 256-row bound.
static int length(unsigned n) {
    if (n<128) return expect(n);
    return expect(128+(n%128)) && expect(n/128);
}

static int body(unsigned count, unsigned bytes, int backwards) {
    if (!length(bytes) || !expect(0)) return 0;
    for (unsigned k=0; k<count; ++k) {
        row r=program[backwards ? count-1-k : k];
        if (!expect(0x20) || !expect(r.d) || !expect(0x20) || !expect(r.s)) return 0;
        if (r.op=='w') {
            if (!expect(0x21) || !expect(r.d) || !expect(0x21) || !expect(r.s)) return 0;
        } else {
            unsigned op=r.op=='x' ? 0x85 : ((r.op=='a') != backwards ? 0x7c : 0x7d);
            if (!expect(op) || !expect(0x21) || !expect(r.d)) return 0;
        }
    }
    for (unsigned i=0;i<4;i++) if (!expect(0x20) || !expect(i)) return 0;
    return expect(0x0b);
}

static int verify(FILE *src) {
    static const unsigned char header[]={
        0,97,115,109,1,0,0,0,
        1,12,1,96,4,126,126,126,126,4,126,126,126,126,
        3,3,2,0,0,
        7,21,2,7,'f','o','r','w','a','r','d',0,0,
        7,'i','n','v','e','r','s','e',0,1,10
    };
    char magic[5];
    if (fread(magic,1,5,src)!=5 || memcmp(magic,"RIR1\n",5)) return 0;
    unsigned n=0, bytes=10;
    int op;
    while ((op=fgetc(src))!=EOF) {
        int d=fgetc(src);
        int s=fgetc(src);
        if (n>=256 || !(op=='a'||op=='s'||op=='x'||op=='w') ||
            d<'0'||d>'3'||s<'0'||s>'3'||s==d||fgetc(src)!='\n') return 0;
        program[n++]=(row){(unsigned)op,(unsigned)(d-'0'),(unsigned)(s-'0')};
        bytes+=op=='w'?8:7;
    }
    if (!n || !feof(src) || ferror(src)) return 0;
    for (size_t i=0;i<sizeof header;i++) if (!expect(header[i])) return 0;
    return length(1+2*(bytes+(bytes<128?1:2))) && expect(2) &&
           body(n,bytes,0) && body(n,bytes,1) &&
           fgetc(binary)==EOF && feof(binary) && !ferror(binary);
}

int main(int argc,char **argv) {
    if (argc!=3) return 2;
    FILE *src=fopen(argv[1],"rb");
    binary=fopen(argv[2],"rb");
    if (!src || !binary) return 2;
    int ok=verify(src);
    if (fclose(src) || fclose(binary)) return 2;
    return ok ? 0 : 1;
}
