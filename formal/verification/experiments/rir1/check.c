// Independent RIR1 translation validator. No emitter, solver or dynamic code.
#include <stdio.h>
#include <string.h>
#include <stdbool.h>

static bool literal(FILE *f, const char *s) {
    while (*s) if (fgetc(f) != (unsigned char)*s++) return false;
    return true;
}
static bool end(FILE *f) {
    return fgetc(f)==EOF && feof(f) && !ferror(f);
}
struct row { int op, d, s; };

static bool instruction(FILE *c, FILE *js, struct row r) {
    char native[96], module[96];
    const int i=r.d, j=r.s;
    int a,b;
    if (r.op=='w') {
        a=snprintf(native,sizeof native,"{uint64_t t=r[%c];r[%c]=r[%c];r[%c]=t;}\n",i,i,j,j);
        b=snprintf(module,sizeof module,"{const t=r[%c];r[%c]=r[%c];r[%c]=t;}\n",i,i,j,j);
    } else {
        const int sign=r.op=='x' ? '^' : r.op=='s' ? '-' : '+';
        a=snprintf(native,sizeof native,"r[%c]%c=r[%c];\n",i,sign,j);
        b=snprintf(module,sizeof module,"r[%c]=BigInt.asUintN(64,r[%c]%cr[%c]);\n",i,i,sign,j);
    }
    return a>0 && (size_t)a<sizeof native && b>0 && (size_t)b<sizeof module &&
           literal(c,native) && literal(js,module);
}

static bool verify(FILE *source, FILE *proof, FILE *c, FILE *js) {
    struct row stack[256];
    size_t count=0;
    if (!literal(source,"RIR1\n") || !literal(proof,"INV1\n") ||
        !literal(c,"#include <stdint.h>\nvoid forward(uint64_t r[4]){\n") ||
        !literal(js,"export function forward(r){\n")) return false;
    int op;
    while ((op=fgetc(source))!=EOF) {
        int d=fgetc(source);
        int s=fgetc(source);
        if (count==256 || (op!='a' && op!='s' && op!='x' && op!='w') ||
            d<'0' || d>'3' || s<'0' || s>'3' || d==s || fgetc(source)!='\n')
            return false;
        struct row row={op,d,s};
        if (!instruction(c,js,row)) return false;
        stack[count++]=row;
    }
    if (!count || !end(source) || !literal(c,"}\nvoid inverse(uint64_t r[4]){\n") ||
        !literal(js,"}\nexport function inverse(r){\n")) return false;
    while (count) {
        struct row undo=stack[--count];
        switch (undo.op) {
            case 'a': undo.op='s'; break;
            case 's': undo.op='a'; break;
        }
        if (fgetc(proof)!=undo.op || fgetc(proof)!=undo.d || fgetc(proof)!=undo.s ||
            fgetc(proof)!='\n' || !instruction(c,js,undo)) return false;
    }
    return literal(c,"}\n") && literal(js,"}\n") && end(proof) && end(c) && end(js);
}

int main(int argc,char **argv) {
    if (argc!=5) return 2;
    FILE *files[4];
    for (int i=0;i<4;i++) {
        files[i]=fopen(argv[i+1],"rb");
        if (!files[i]) return 2;
    }
    bool ok=verify(files[0],files[1],files[2],files[3]);
    for (int i=0;i<4;i++) if (fclose(files[i])) return 2;
    return ok ? 0 : 1;
}
