// Exact x86-64 SysV RIR1 text checker. No object file or symbol table trust.
// On success print the entry offset of inverse (forward always starts at 0).
#include <stdio.h>
#include <string.h>

static FILE *code;
static int byte(unsigned b) { return fgetc(code)==(int)b; }

// REX.W, opcode, ModRM using RDI as base, shortest displacement.
static int mem(unsigned op, unsigned reg, unsigned slot) {
    return byte(0x48) && byte(op) &&
           byte((slot ? 0x40 : 0) | (reg<<3) | 7) && (!slot || byte(slot*8));
}

static int check(FILE *src) {
    char prefix[5], rows[256][4];
    int n=0;
    if (fread(prefix,1,5,src)!=5 || memcmp(prefix,"RIR1\n",5)) return 0;
    for (;;) {
        char r[4];
        size_t count=fread(r,1,4,src);
        if (ferror(src)) return 0;
        if (!count && feof(src)) break;
        if (count!=4 || n==256 || !r[0] || !strchr("asxw",r[0]) ||
            r[1]<'0'||r[1]>'3'||r[2]<'0'||r[2]>'3'||r[1]==r[2]||r[3]!='\n')
            return 0;
        memcpy(rows[n++],r,4);
    }
    if (!n) return 0;
    long offset=0;
    for (int reverse=0;reverse<=1;reverse++) {
        for (int i=0;i<n;i++) {
            const char *r=rows[reverse ? n-1-i : i];
            unsigned d=r[1]-'0', s=r[2]-'0';
            if (!mem(0x8b,0,s)) return 0;
            if (*r=='w') {
                if (!mem(0x8b,1,d) || !mem(0x89,0,d) || !mem(0x89,1,s)) return 0;
            } else {
                unsigned op=*r=='x'?0x31:((*r=='a')!=reverse?0x01:0x29);
                if (!mem(op,0,d)) return 0;
            }
        }
        if (!byte(0xc3)) return 0;
        if (!reverse) offset=ftell(code);
    }
    if (offset<=0 || fgetc(code)!=EOF || ferror(code) || !feof(code)) return 0;
    return (int)offset;
}

int main(int argc,char **argv) {
    if (argc!=3) return 2;
    FILE *src=fopen(argv[1],"rb");
    code=fopen(argv[2],"rb");
    if (!src || !code) return 2;
    int offset=check(src);
    if (fclose(src) || fclose(code)) return 2;
    if (!offset) return 1;
    return printf("%d\n",offset)<0 || fflush(stdout) ? 2 : 0;
}
