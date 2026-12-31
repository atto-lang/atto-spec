// Independent inverse-row verifier. Source must come from the caller.
// Also checks complete canonical ESM source, excluding JS engine internals.
#include <stdio.h>
#include <string.h>
#include <stdbool.h>

static bool verify(FILE *source, FILE *inverse, FILE *module);

int main(int argc, char **argv) {
    if (argc != 4) return 2;
    FILE *source = fopen(argv[1], "rb");
    if (!source) return 2;
    FILE *inverse = fopen(argv[2], "rb");
    if (!inverse) {
        fclose(source);
        return 2;
    }
    FILE *module = fopen(argv[3], "rb");
    if (!module) {
        fclose(source);
        fclose(inverse);
        return 2;
    }
    bool ok = verify(source, inverse, module);
    int failure = ferror(source) || ferror(inverse) || ferror(module);
    if (fclose(source)) failure = 1;
    if (fclose(inverse)) failure = 1;
    if (fclose(module)) failure = 1;
    return failure ? 2 : ok ? 0 : 1;
}

static int decimal(const unsigned char *p) {
    if (p[0]<'0' || p[0]>'9' || p[1]<'0' || p[1]>'9') return -1;
    return 10*(p[0]-'0') + p[1]-'0';
}

static bool expect(FILE *module, const char *text) {
    while (*text) if (fgetc(module)!=(unsigned char)*text++) return false;
    return true;
}

static bool statement(FILE *module, int width, int op, int d, int s) {
    char buf[96];
    int len;
    if (op=='w') {
        len=snprintf(buf,sizeof buf,"{const t=r[%d];r[%d]=r[%d];r[%d]=t;}\n",d,d,s,s);
    } else {
        int sign;
        switch (op) {
            case 'x': sign='^'; break;
            case 'a': sign='+'; break;
            case 's': sign='-'; break;
            default: return false;
        }
        len=snprintf(buf,sizeof buf,"r[%d]=BigInt.asUintN(%d,r[%d]%cr[%d]);\n",d,width,d,sign,s);
    }
    return len>0 && (size_t)len<sizeof buf && expect(module,buf);
}

static bool verify(FILE *source, FILE *inverse, FILE *module) {
    unsigned char header[11], proof[11], rows[256][6];
    if (fread(header,1,sizeof header,source)!=sizeof header ||
        fread(proof,1,sizeof proof,inverse)!=sizeof proof ||
        memcmp(header,"RIR2 ",5) || header[7]!=' ' || header[10]!='\n' ||
        memcmp(proof,"INV2 ",5) || memcmp(header+5,proof+5,6)) return false;
    const int width=decimal(header+5), slots=decimal(header+8);
    if ((width!=8 && width!=16 && width!=32 && width!=64) ||
        slots<2 || slots>16) return false;
    if (!expect(module,"export function forward(r){\n")) return false;
    size_t n=0;
    int op;
    while ((op=fgetc(source))!=EOF) {
        if (n==256) return false;
        unsigned char *row=rows[n++];
        // An unchanged distinct source permits modular cancellation.
        switch (op) {
            case 'a': row[0]='s'; break;
            case 's': row[0]='a'; break;
            case 'x': case 'w': row[0]=(unsigned char)op; break;
            default: return false;
        }
        if (fread(row+1,1,5,source)!=5 || row[5]!='\n') return false;
        int d=decimal(row+1), s=decimal(row+3);
        if (d<0 || s<0 || d>=slots || s>=slots || d==s) return false;
        if (!statement(module,width,op,d,s)) return false;
    }
    if (!n || !feof(source)) return false;
    if (!expect(module,"}\nexport function inverse(r){\n")) return false;
    while (n) {
        unsigned char undo[6];
        if (fread(undo,1,6,inverse)!=6 || memcmp(undo,rows[--n],6)) return false;
        if (!statement(module,width,undo[0],decimal(undo+1),decimal(undo+3))) return false;
    }
    return fgetc(inverse)==EOF && feof(inverse) && expect(module,"}\n") &&
           fgetc(module)==EOF && feof(module);
}
