"""Pass the compiled atto-source.rust RIR2 emitter as argv[1]."""
from pathlib import Path
from runpy import run_path
from subprocess import run
import sys
from tempfile import TemporaryDirectory

check = run_path(str(Path(__file__).with_name('check-rust-text.py')))['check']
with TemporaryDirectory() as tmp:
    src, asm, obj, text = [Path(tmp)/name for name in ('in.rir','code.s','code.o','code.bin')]
    for width in (8,16,32,64):
        for n in range(2,17):
            rows = ''.join(f'{"axsw"[i%4]}{i%n:02}{(i+1)%n:02}\n'
                           for i in range(256 if n==16 else n+4))
            src.write_bytes(f'RIR2 {width:02} {n:02}\n{rows}'.encode())
            with asm.open('wb') as output:
                run([sys.argv[1]], input=src.read_bytes(), stdout=output, check=True)
            run(['as','--64',asm,'-o',obj], check=True)
            run(['objcopy','-j','.text','-O','binary',obj,text], check=True)
            if not check(src,text):
                raise AssertionError((width,n))
            good = text.read_bytes()
            for bad in [good[:-1], good+b'\0', bytes([good[0]^1])+good[1:],
                        good[:-1]+b'\0', good[:5]+b'\0'+good[6:]]:
                text.write_bytes(bad)
                if check(src,text):
                    raise AssertionError('corrupted text accepted')
    for bad in (b'', b'RIR2 64 02\na0000\n', b'RIR2 08 02\ns0002\n',
                b'RIR2 08 02\n'+b'a0001\n'*257):
        src.write_bytes(bad)
        try:
            check(src,text)
        except ValueError:
            continue
        raise AssertionError('malformed RIR2 accepted')
print('PASS 60 assembled text sections, 300 corruptions, 4 invalid sources')
