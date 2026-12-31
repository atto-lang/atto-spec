"""Host-only abstract transition obligations. Run with libz3 installed."""
from ctypes import CDLL, c_void_p, c_char_p
from ctypes.util import find_library
from pathlib import Path
import re
z = CDLL(find_library("z3"))
z.Z3_mk_config.restype = c_void_p
z.Z3_mk_context.argtypes = [c_void_p]
z.Z3_mk_context.restype = c_void_p
z.Z3_del_config.argtypes = [c_void_p]
z.Z3_del_context.argtypes = [c_void_p]
z.Z3_eval_smtlib2_string.argtypes = [c_void_p,c_char_p]
z.Z3_eval_smtlib2_string.restype = c_char_p
cfg = z.Z3_mk_config()
ctx = z.Z3_mk_context(cfg)
z.Z3_del_config(cfg)
source = Path(__file__).with_name("ai-inference-v2.smt2").read_text()
try:
    result = z.Z3_eval_smtlib2_string(ctx,source.encode()).decode()
finally:
    z.Z3_del_context(ctx)
got = result.split()
want = re.findall(r"; EXPECT (sat|unsat)",source)
if got != want or not want:
    raise SystemExit(f"unexpected solver output {result!r}")
print(f"{got.count('unsat')} UNSAT obligations; {got.count('sat')} SAT controls")
