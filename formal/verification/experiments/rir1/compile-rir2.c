// Linux x86-64 test adapter. Invoke only on checked IR in a private directory.
// Uses LLVM's stable C interface, including on runtime-only LLVM 19 installs.
#include <stdio.h>
#if __has_include(<llvm-c/IRReader.h>)
#include <llvm-c/IRReader.h>
#include <llvm-c/Analysis.h>
#include <llvm-c/TargetMachine.h>
#else
typedef void *LLVMMemoryBufferRef, *LLVMModuleRef, *LLVMTargetRef;
extern void LLVMInitializeX86TargetInfo(void), LLVMInitializeX86Target(void);
extern void LLVMInitializeX86TargetMC(void), LLVMInitializeX86AsmPrinter(void);
extern void *LLVMGetGlobalContext(void);
extern int LLVMCreateMemoryBufferWithContentsOfFile(const char *,void **,char **);
extern int LLVMParseIRInContext(void *,void *,void **,char **);
extern int LLVMVerifyModule(void *,int,char **);
extern int LLVMGetTargetFromTriple(const char *,void **,char **);
extern void *LLVMCreateTargetMachine(void *,const char *,const char *,const char *,int,int,int);
extern int LLVMTargetMachineEmitToFile(void *,void *,char *,int,char **);
extern void LLVMDisposeTargetMachine(void *);
extern void LLVMDisposeModule(void *);
extern void LLVMDisposeMessage(char *);
#endif

int main(int argc,char **argv) {
    if (argc!=3) return 2;
    LLVMInitializeX86TargetInfo();
    LLVMInitializeX86Target();
    LLVMInitializeX86TargetMC();
    LLVMInitializeX86AsmPrinter();
    LLVMMemoryBufferRef input=NULL;
    LLVMModuleRef module=NULL;
    LLVMTargetRef target=NULL;
    char *error=NULL;
    const char *triple="x86_64-unknown-linux-gnu";
    if (LLVMCreateMemoryBufferWithContentsOfFile(argv[1],&input,&error) ||
        LLVMParseIRInContext(LLVMGetGlobalContext(),input,&module,&error) ||
        LLVMVerifyModule(module,2,&error)) goto failed;
    if (error) { LLVMDisposeMessage(error); error=NULL; }
    if (LLVMGetTargetFromTriple(triple,&target,&error)) goto failed;
    void *machine=LLVMCreateTargetMachine(target,triple,"generic","",2,0,0);
    if (!machine || LLVMTargetMachineEmitToFile(machine,module,argv[2],1,&error)) goto failed;
    LLVMDisposeTargetMachine(machine);
    LLVMDisposeModule(module);
    return 0;
failed:
    if (error) { fprintf(stderr,"%s\n",error); LLVMDisposeMessage(error); }
    return 1;
}
