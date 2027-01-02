// RIR2 to canonical WebAssembly. ABI uses N unsigned width-limited i64
// bit patterns. Require a private immutable module image between check and use.
#include <stdio.h>
#include <stdbool.h>
#include <string.h>

typedef struct { int op,d,s; } step;
typedef struct { int width,slots,count,bytes; step steps[256]; } program;

static int decimal(const unsigned char *s) {
    if (s[0]<'0'||s[0]>'9'||s[1]<'0'||s[1]>'9') return -1;
    return 10*(s[0]-'0')+(s[1]-'0');
}

static bool parse(FILE *src, program *p) {
    unsigned char h[11];
    if (fread(h,1,11,src)!=11 || memcmp(h,"RIR2 ",5) || h[7]!=' ' || h[10]!='\n')
        return false;
    p->width=decimal(h+5);
    p->slots=decimal(h+8);
    if ((p->width!=8 && p->width!=16 && p->width!=32 && p->width!=64) ||
        p->slots<2 || p->slots>16) return false;
    // i64.const, positive signed LEB128 operand, i64.and.
    const int mask=p->width==64 ? 0 : 2+(p->width+7)/7;
    p->bytes=2+2*p->slots;
    p->count=0;
    int op;
    while ((op=fgetc(src))!=EOF) {
        unsigned char tail[5];
        if (p->count==256 || (op!='a' && op!='s' && op!='x' && op!='w') ||
            fread(tail,1,5,src)!=5 || tail[4]!='\n') return false;
        int d=decimal(tail), s=decimal(tail+2);
        if (d<0 || s<0 || d>=p->slots || s>=p->slots || d==s) return false;
        p->steps[p->count++]=(step){op,d,s};
        p->bytes+=op=='w'?8:7+mask;
    }
    return p->count && feof(src) && !ferror(src);
}

// Largest code section is 7241 bytes. Reject any nonminimal LEB encoding.
static bool length(FILE *bin,int n) {
    if (n<128) return fgetc(bin)==n;
    return fgetc(bin)==128+n%128 && fgetc(bin)==n/128;
}

static bool mask(FILE *bin,int width) {
    if (width==64) return true;
    if (fgetc(bin)!=0x42) return false;
    while (width>=7) {
        if (fgetc(bin)!=0xff) return false;
        width-=7;
    }
    return fgetc(bin)==(1<<width)-1 && fgetc(bin)==0x83;
}

static bool body(FILE *bin,const program *p,bool inverse) {
    if (!length(bin,p->bytes) || fgetc(bin)!=0) return false;
    for (int i=0;i<p->count;i++) {
        step r=p->steps[inverse?p->count-1-i:i];
        if (fgetc(bin)!=0x20 || fgetc(bin)!=r.d || fgetc(bin)!=0x20 || fgetc(bin)!=r.s)
            return false;
        if (r.op=='w') {
            if (fgetc(bin)!=0x21 || fgetc(bin)!=r.d || fgetc(bin)!=0x21 || fgetc(bin)!=r.s)
                return false;
        } else {
            int operation=r.op=='x'?0x85:((r.op=='a')!=inverse?0x7c:0x7d);
            if (fgetc(bin)!=operation || !mask(bin,p->width) ||
                fgetc(bin)!=0x21 || fgetc(bin)!=r.d) return false;
        }
    }
    for (int i=0;i<p->slots;i++) if (fgetc(bin)!=0x20 || fgetc(bin)!=i) return false;
    return fgetc(bin)==0x0b;
}

static bool verify(FILE *bin,const program *p) {
    const unsigned char prefix[]={0,97,115,109,1,0,0,0,1};
    const unsigned char exports[]={
        3,3,2,0,0,
        7,21,2,7,'f','o','r','w','a','r','d',0,0,
        7,'i','n','v','e','r','s','e',0,1,10
    };
    for (size_t i=0;i<sizeof prefix;i++) if (fgetc(bin)!=prefix[i]) return false;
    if (fgetc(bin)!=4+2*p->slots || fgetc(bin)!=1 || fgetc(bin)!=0x60) return false;
    for (int k=0;k<2;k++) {
        if (fgetc(bin)!=p->slots) return false;
        for (int i=0;i<p->slots;i++) if (fgetc(bin)!=0x7e) return false;
    }
    for (size_t i=0;i<sizeof exports;i++) if (fgetc(bin)!=exports[i]) return false;
    return length(bin,1+2*(p->bytes+(p->bytes<128?1:2))) && fgetc(bin)==2 &&
           body(bin,p,false) && body(bin,p,true) && fgetc(bin)==EOF && feof(bin);
}

int main(int argc,char **argv) {
    if (argc!=3) return 2;
    FILE *src=fopen(argv[1],"rb");
    if (!src) return 2;
    FILE *bin=fopen(argv[2],"rb");
    if (!bin) { fclose(src); return 2; }
    program p;
    bool ok=parse(src,&p) && verify(bin,&p);
    int failed=ferror(src)||ferror(bin);
    if (fclose(src)) failed=1;
    if (fclose(bin)) failed=1;
    return failed?2:ok?0:1;
}
