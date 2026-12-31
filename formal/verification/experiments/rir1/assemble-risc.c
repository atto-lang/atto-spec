// Linux host test adapter. Assemble trusted RIR1 emitter output with LLVM's
// integrated assembler. No target execution. Only raw .text leaves this tool.
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#if __has_include(<llvm-c/TargetMachine.h>)
#include <llvm-c/TargetMachine.h>
#include <llvm-c/Core.h>
#include <llvm-c/Object.h>
#else
// Runtime-only LLVM 19 installations lack development headers.
#define DECLARE(T) extern void LLVMInitialize##T##TargetInfo(void); \
 extern void LLVMInitialize##T##Target(void); extern void LLVMInitialize##T##TargetMC(void); \
 extern void LLVMInitialize##T##AsmParser(void); extern void LLVMInitialize##T##AsmPrinter(void)
DECLARE(AArch64);
DECLARE(RISCV);
typedef void *LLVMTargetRef, *LLVMMemoryBufferRef;
extern void *LLVMModuleCreateWithName(const char *);
extern void LLVMSetTarget(void *,const char *);
extern void LLVMSetModuleInlineAsm2(void *,const char *,size_t);
extern int LLVMGetTargetFromTriple(const char *,void **,char **);
extern void *LLVMCreateTargetMachine(void *,const char *,const char *,const char *,int,int,int);
extern int LLVMTargetMachineEmitToMemoryBuffer(void *,void *,int,char **,void **);
extern void *LLVMCreateBinary(void *,void *,char **);
extern void *LLVMObjectFileCopySectionIterator(void *);
extern int LLVMObjectFileIsSectionIteratorAtEnd(void *,void *);
extern void LLVMMoveToNextSection(void *);
extern const char *LLVMGetSectionName(void *);
extern const char *LLVMGetSectionContents(void *);
extern uint64_t LLVMGetSectionSize(void *);
extern void LLVMDisposeSectionIterator(void *);
extern void LLVMDisposeBinary(void *);
extern void LLVMDisposeMemoryBuffer(void *);
extern void LLVMDisposeTargetMachine(void *);
extern void LLVMDisposeModule(void *);
#endif

#define INIT(T) do { LLVMInitialize##T##TargetInfo(); LLVMInitialize##T##Target(); \
 LLVMInitialize##T##TargetMC(); LLVMInitialize##T##AsmParser(); LLVMInitialize##T##AsmPrinter(); } while(0)

int main(int argc,char **argv) {
    if (argc!=2) return 2;
    const char *triple,*cpu;
    if (!strcmp(argv[1],"aarch64")) {
        INIT(AArch64);
        triple="aarch64-unknown-linux-gnu"; cpu="generic";
    } else if (!strcmp(argv[1],"rv64")) {
        INIT(RISCV);
        triple="riscv64-unknown-linux-gnu"; cpu="generic-rv64";
    } else return 2;
    static char src[131072];
    size_t n=fread(src,1,sizeof src,stdin);
    if (!n || n==sizeof src || ferror(stdin) || !feof(stdin) || memchr(src,0,n)) return 2;
    char *err=NULL;
    LLVMTargetRef target=NULL;
    if (LLVMGetTargetFromTriple(triple,&target,&err)) return 2;
    void *tm=LLVMCreateTargetMachine(target,triple,cpu,"",0,0,0);
    void *mod=LLVMModuleCreateWithName("rir1");
    if (!tm || !mod) return 2;
    LLVMSetTarget(mod,triple);
    LLVMSetModuleInlineAsm2(mod,src,n);
    LLVMMemoryBufferRef buf=NULL;
    if (LLVMTargetMachineEmitToMemoryBuffer(tm,mod,1,&err,&buf)) return 2;
    void *obj=LLVMCreateBinary(buf,NULL,&err);
    if (!obj) return 2;
    void *it=LLVMObjectFileCopySectionIterator(obj);
    if (!it) return 2;
    const char *data=NULL;
    size_t size=0;
    for (;!LLVMObjectFileIsSectionIteratorAtEnd(obj,it);LLVMMoveToNextSection(it)) {
        const char *name=LLVMGetSectionName(it);
        if (!name) continue;
        if (!strcmp(name,".rela.text") || !strcmp(name,".rel.text")) return 2;
        if (strcmp(name,".text")) continue;
        if (data) return 2;
        data=LLVMGetSectionContents(it);
        size=LLVMGetSectionSize(it);
    }
    int ok=data && size && size<=8200 && fwrite(data,1,size,stdout)==size && !fflush(stdout);
    LLVMDisposeSectionIterator(it);
    LLVMDisposeBinary(obj);
    LLVMDisposeMemoryBuffer(buf);
    LLVMDisposeModule(mod);
    LLVMDisposeTargetMachine(tm);
    return ok?0:2;
}
