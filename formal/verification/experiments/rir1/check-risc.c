// Validate exactly two contiguous little-endian RIR1 leaf functions.
// Argument is the address of four initialized, aligned, exclusive u64 slots.
// This validates raw text, not relocation, loading, or execution authority.
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

typedef struct { unsigned char op, d, s; } row;

static bool word(FILE *binary, uint32_t expected) {
    for (unsigned i=0; i<4; ++i) {
        if (fgetc(binary)!=(int)(expected & 255u)) return false;
        expected >>= 8;
    }
    return true;
}

// A64 unsigned scaled immediate addressing with X0 as base, X1/X2 scratch.
static bool a64(FILE *binary, row r) {
    uint32_t d=(uint32_t)r.d<<10, s=(uint32_t)r.s<<10;
    if (!word(binary,0xf9400001u|d) || !word(binary,0xf9400002u|s)) return false;
    uint32_t alu;
    switch (r.op) {
        case 'w': return word(binary,0xf9000002u|d) && word(binary,0xf9000001u|s);
        case 'a': alu=0x8b000000u; break;
        case 's': alu=0xcb000000u; break;
        case 'x': alu=0xca000000u; break;
        default: return false;
    }
    // Rm=2, Rn=1, Rd=1, no shift.
    return word(binary,alu|(2u<<16)|(1u<<5)|1u) && word(binary,0xf9000001u|d);
}

// RV64I LD/SD, x10 base, x5/x6 scratch. All byte offsets are <=24,
// so the high seven S-immediate bits are zero.
static bool rv64(FILE *binary, row r) {
    const uint32_t ld=(10u<<15)|(3u<<12)|0x03u, sd=(10u<<15)|(3u<<12)|0x23u;
    uint32_t d=8u*r.d, s=8u*r.s;
    if (!word(binary,ld|(5u<<7)|(d<<20)) || !word(binary,ld|(6u<<7)|(s<<20)))
        return false;
    uint32_t alu;
    switch (r.op) {
        case 'w': return word(binary,sd|(6u<<20)|(d<<7)) && word(binary,sd|(5u<<20)|(s<<7));
        case 'a': alu=0; break;
        case 's': alu=0x20u<<25; break;
        case 'x': alu=4u<<12; break;
        default: return false;
    }
    return word(binary,alu|(6u<<20)|(5u<<15)|(5u<<7)|0x33u)
        && word(binary,sd|(5u<<20)|(d<<7));
}

static unsigned verify(FILE *source, FILE *binary, bool arm) {
    char magic[5];
    if (fread(magic,1,5,source)!=5 || memcmp(magic,"RIR1\n",5)) return 0;
    row rows[256];
    unsigned n=0;
    int op;
    while ((op=fgetc(source))!=EOF) {
        int d=fgetc(source);
        int s=fgetc(source);
        if (n==256 || (op!='a' && op!='s' && op!='x' && op!='w') ||
            d<'0'||d>'3'||s<'0'||s>'3'||d==s||fgetc(source)!='\n') return 0;
        rows[n++]=(row){(unsigned char)op,(unsigned char)(d-'0'),(unsigned char)(s-'0')};
    }
    if (!n || !feof(source)) return 0;
    for (unsigned inverse=0;inverse<2;inverse++) {
        for (unsigned i=0;i<n;i++) {
            row r=rows[inverse ? n-1-i : i];
            if (inverse) {
                if (r.op=='a') r.op='s';
                else if (r.op=='s') r.op='a';
            }
            if (!(arm ? a64(binary,r) : rv64(binary,r))) return 0;
        }
        if (!word(binary,arm ? 0xd65f03c0u : 0x00008067u)) return 0;
    }
    if (fgetc(binary)!=EOF || !feof(binary)) return 0;
    return 16u*n+4u;
}

int main(int argc, char **argv) {
    if (argc!=4) return 2;
    bool arm=strcmp(argv[1],"aarch64")==0;
    if (!arm && strcmp(argv[1],"rv64")!=0) return 2;
    FILE *source=fopen(argv[2],"rb");
    if (!source) return 2;
    FILE *binary=fopen(argv[3],"rb");
    if (!binary) { fclose(source); return 2; }
    unsigned offset=verify(source,binary,arm);
    int failure=ferror(source)||ferror(binary);
    if (fclose(source)) failure=1;
    if (fclose(binary)) failure=1;
    if (failure) return 2;
    if (!offset) return 1;
    if (printf("%u\n",offset)<0 || fflush(stdout)!=0) return 2;
    return 0;
}
