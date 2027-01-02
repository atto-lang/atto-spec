// Validate canonical LLVM IR against a separately supplied RIR2 program.
// The compiler, optimizer and eventual object code remain outside this check.
#include <stdbool.h>
#include <stdarg.h>
#include <stdio.h>
#include <string.h>

typedef struct { unsigned op, dst, src; } step;
typedef struct { unsigned width, slots, count; step steps[256]; } program;

static unsigned digits(const unsigned char *p) {
    if (p[0]<'0' || p[0]>'9' || p[1]<'0' || p[1]>'9') return 100;
    return 10u*(p[0]-'0')+(p[1]-'0');
}

static bool parse(FILE *input, program *p) {
    unsigned char header[11];
    if (fread(header,1,11,input)!=11 || memcmp(header,"RIR2 ",5) ||
        header[7]!=' ' || header[10]!='\n') return false;
    p->width=digits(header+5);
    p->slots=digits(header+8);
    if ((p->width!=8 && p->width!=16 && p->width!=32 && p->width!=64) ||
        p->slots<2 || p->slots>16) return false;
    p->count=0;
    int op;
    while ((op=fgetc(input))!=EOF) {
        unsigned char tail[5];
        if (p->count==256 || (op!='a' && op!='s' && op!='w' && op!='x') ||
            fread(tail,1,5,input)!=5 || tail[4]!='\n') return false;
        unsigned d=digits(tail), s=digits(tail+2);
        if (d==s || d>=p->slots || s>=p->slots) return false;
        p->steps[p->count++]=(step){(unsigned)op,d,s};
    }
    return p->count && feof(input) && !ferror(input);
}

// Only checker-owned format strings are used. Reject any truncation.
static bool match(FILE *ir, const char *format, ...) {
    char expected[256];
    va_list args;
    va_start(args,format);
    int len=vsnprintf(expected,sizeof expected,format,args);
    va_end(args);
    if (len<1 || (size_t)len>=sizeof expected) return false;
    for (int i=0;i<len;i++) if (fgetc(ir)!=(unsigned char)expected[i]) return false;
    return true;
}

static bool body(FILE *ir, const program *p, bool inverse) {
    const unsigned w=p->width;
    if (!match(ir,"define void @%s(ptr %%r) {\nentry:\n",inverse?"inverse":"forward"))
        return false;
    for (unsigned k=0;k<p->slots;k++)
        if (!match(ir,"  %%p%u = getelementptr i%u, ptr %%r, i32 %u\n",k,w,k))
            return false;
    for (unsigned n=0;n<p->count;n++) {
        step r=p->steps[inverse?p->count-1-n:n];
        if (!match(ir,"  %%d%u = load i%u, ptr %%p%u, align 1\n",n,w,r.dst) ||
            !match(ir,"  %%s%u = load i%u, ptr %%p%u, align 1\n",n,w,r.src))
            return false;
        if (r.op=='w') {
            if (!match(ir,"  store i%u %%s%u, ptr %%p%u, align 1\n",w,n,r.dst) ||
                !match(ir,"  store i%u %%d%u, ptr %%p%u, align 1\n",w,n,r.src))
                return false;
        } else {
            // No nsw/nuw promises. Both directions use modular arithmetic.
            const char *op=r.op=='x'?"xor":((r.op=='a')!=inverse?"add":"sub");
            if (!match(ir,"  %%v%u = %s i%u %%d%u, %%s%u\n",n,op,w,n,n) ||
                !match(ir,"  store i%u %%v%u, ptr %%p%u, align 1\n",w,n,r.dst))
                return false;
        }
    }
    return match(ir,"  ret void\n}\n");
}

int main(int argc, char **argv) {
    if (argc!=3) return 2;
    FILE *input=fopen(argv[1],"rb");
    if (!input) return 2;
    FILE *ir=fopen(argv[2],"rb");
    if (!ir) { fclose(input); return 2; }
    program p;
    bool ok=parse(input,&p) && body(ir,&p,false) && body(ir,&p,true) &&
            fgetc(ir)==EOF && feof(ir);
    int failure=ferror(input) || ferror(ir);
    if (fclose(input)) failure=1;
    if (fclose(ir)) failure=1;
    return failure ? 2 : ok ? 0 : 1;
}
