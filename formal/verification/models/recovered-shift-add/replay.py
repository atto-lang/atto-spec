import ctypes as c
from pathlib import Path
z=c.CDLL('libz3.so.4')
z.Z3_mk_config.restype=c.c_void_p
z.Z3_mk_context.argtypes=[c.c_void_p]; z.Z3_mk_context.restype=c.c_void_p
z.Z3_del_config.argtypes=[c.c_void_p]; z.Z3_del_context.argtypes=[c.c_void_p]
z.Z3_eval_smtlib2_string.argtypes=[c.c_void_p,c.c_char_p]; z.Z3_eval_smtlib2_string.restype=c.c_char_p
cfg=z.Z3_mk_config(); ctx=z.Z3_mk_context(cfg); z.Z3_del_config(cfg)
try:
    out=z.Z3_eval_smtlib2_string(ctx,Path(__file__).with_name('shift-add.smt2').read_bytes()).decode().split()
    print(' '.join(out)); assert out==['unsat']*7+['sat']*3,out
finally: z.Z3_del_context(ctx)
