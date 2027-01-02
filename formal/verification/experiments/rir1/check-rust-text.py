"""Check raw .text against a trusted region, excluding ELF metadata and linking."""
from pathlib import Path
import re
import sys


def expected(src):
    match = re.fullmatch(
        rb'RIR2 (08|16|32|64) (0[2-9]|1[0-6])\n(?:[aswx][0-9]{4}\n){1,256}', src)
    if not match:
        raise ValueError('invalid RIR2')
    width, count = map(int, match.groups())
    narrowing = {8: '0fb6c0', 16: '0fb7c0', 32: '89c0', 64: ''}[width]
    rows = src[11:].decode('ascii').splitlines()
    code = []
    for instructions, ops in [(rows, dict(a='03', s='2b', x='33')),
                              (reversed(rows), dict(a='2b', s='03', x='33'))]:
        for row in instructions:
            d, s = int(row[1:3]), int(row[3:])
            if d == s or max(d, s) >= count:
                raise ValueError('slot out of domain')
            a, b = f'{8*d:02x}', f'{8*s:02x}'
            if row[0] == 'w':
                code.append(f'488b47{a}488b4f{b}48894f{a}488947{b}')
            else:
                code.append(f'488b47{a}48{ops[row[0]]}47{b}{narrowing}488947{a}')
        code.append('c3')
    return bytes.fromhex(''.join(code))


def check(source, text):
    with Path(source).open('rb') as f:
        target = expected(f.read(1548))
    with Path(text).open('rb') as f:
        return f.read(len(target)+1) == target


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(2)
    try:
        sys.exit(0 if check(*sys.argv[1:]) else 1)
    except ValueError:
        sys.exit(1)
    except OSError:
        sys.exit(2)
