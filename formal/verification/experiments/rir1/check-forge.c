// RIR2 to packed SysV x86-64 leaf functions. Verify exact .text bytes.
// RDI points to exclusive initialized storage, at least slots * width/8 bytes.
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

typedef struct { int op, d, s; } row;
typedef struct { FILE *file; unsigned position; } cursor;

static int number(const unsigned char *str) {
    if (str[0]<'0'||str[0]>'9'||str[1]<'0'||str[1]>'9') return -1;
    return 10*(str[0]-'0')+(str[1]-'0');
}

static bool byte(cursor *c, int b) {
    if (fgetc(c->file)!=b) return false;
    ++c->position;
    return true;
}

// Canonical single RDI operand. Nonzero offsets are 1..120 (positive disp8).
// Only AL/AX/EAX/RAX and CL/CX/ECX/RCX are admissible register operands.
static bool mem(cursor *c, int w, int opcode, int reg, int slot) {
    int offset=slot*(w/8);
    if (w==16 && !byte(c,0x66)) return false;
    if (w==64 && !byte(c,0x48)) return false;
    int modrm=(offset ? 0x40 : 0) | (reg<<3) | 7;
    return byte(c,opcode+(w!=8)) && byte(c,modrm) && (!offset || byte(c,offset));
}

static bool step(cursor *c, int w, row r, bool inverse) {
    if (!mem(c,w,0x8a,0,r.s)) return false;
    switch (r.op) {
        case 'w': return mem(c,w,0x8a,1,r.d) &&
                         mem(c,w,0x88,0,r.d) && mem(c,w,0x88,1,r.s);
        case 'x': return mem(c,w,0x30,0,r.d);
        case 'a': return mem(c,w,inverse ? 0x28 : 0x00,0,r.d);
        case 's': return mem(c,w,inverse ? 0x00 : 0x28,0,r.d);
        default: return false;
    }
}

static unsigned verify(FILE *source, FILE *binary) {
    unsigned char header[11];
    if (fread(header,1,11,source)!=11 || memcmp(header,"RIR2 ",5) ||
        header[7]!=' ' || header[10]!='\n') return 0;
    int width=number(header+5), slots=number(header+8);
    if ((width!=8 && width!=16 && width!=32 && width!=64) ||
        slots<2 || slots>16) return 0;
    row program[256];
    int count=0, op;
    while ((op=fgetc(source))!=EOF) {
        unsigned char tail[5];
        if (count==256 || fread(tail,1,5,source)!=5 || tail[4]!='\n') return 0;
        int dst=number(tail), src=number(tail+2);
        if (dst<0 || src<0 || dst>=slots || src>=slots || dst==src) return 0;
        program[count++]=(row){op,dst,src};
    }
    if (!count || !feof(source)) return 0;
    cursor c={binary,0};
    for (int i=0;i<count;i++) if (!step(&c,width,program[i],false)) return 0;
    if (!byte(&c,0xc3)) return 0;
    unsigned offset=c.position;
    while (count) if (!step(&c,width,program[--count],true)) return 0;
    if (!byte(&c,0xc3) || fgetc(binary)!=EOF || !feof(binary)) return 0;
    return offset;
}

int main(int argc, char **argv) {
    if (argc!=3) return 2;
    FILE *src=fopen(argv[1],"rb");
    if (!src) return 2;
    FILE *bin=fopen(argv[2],"rb");
    if (!bin) { fclose(src); return 2; }
    unsigned offset=verify(src,bin);
    int failed=ferror(src)||ferror(bin);
    if (fclose(src)) failed=1;
    if (fclose(bin)) failed=1;
    if (failed) return 2;
    if (!offset) return 1;
    if (printf("%u\n",offset)<0 || fflush(stdout)!=0) return 2;
    return 0;
}
