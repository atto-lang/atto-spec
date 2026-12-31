"""MODEL_ONLY: exhaustive two-state loop closure cross-check, not compiler parity."""
import subprocess
import tempfile
from pathlib import Path


def oracle(entry, edges):
  seen = {s for s in range(2) if entry & (1 << s)}
  todo = list(seen)
  while todo:
    s = todo.pop()
    for t in range(2):
      if edges & (1 << (2 * s + t)) and t not in seen:
        seen.add(t)
        todo.append(t)
  return sum(1 << s for s in seen)


JAVA = '''class LoopCheck {
  public static void main(String[] args) {
    for (int entry=0; entry<4; entry++) for (int edges=0; edges<16; edges++) {
      int h=entry;
      if ((entry & 1)!=0) h |= edges & 3;
      if ((entry & 2)!=0) h |= (edges >> 2) & 3;
      System.out.println(h);
    }
  }
}
'''
CPP = '''#include <iostream>
int main() {
  for (unsigned entry=0; entry<4; ++entry) for (unsigned edges=0; edges<16; ++edges) {
    unsigned h=entry;
    for (unsigned s=0; s<2; ++s)
      if (entry & (1u<<s)) h |= (edges>>(2*s)) & 3u;
    std::cout << h << '\\n';
  }
}
'''
JS = '''for (let entry=0; entry<4; entry++) for (let edges=0; edges<16; edges++) {
  const u = Boolean(entry & 1), i = Boolean(entry & 2);
  const hu = u || (i && Boolean(edges & 4));
  const hi = i || (u && Boolean(edges & 2));
  console.log(Number(hu) + 2 * Number(hi));
}
'''


def run(cmd, cwd):
  return subprocess.run(cmd, cwd=cwd, check=True, text=True,
                        capture_output=True, timeout=60).stdout


def main():
  expected = [oracle(e, r) for e in range(4) for r in range(16)]
  assert len(expected) == 64 and set(expected) == {0, 1, 2, 3}
  with tempfile.TemporaryDirectory() as tmp:
    d = Path(tmp)
    for name, src in [('LoopCheck.java', JAVA), ('loop.cpp', CPP), ('loop.mjs', JS)]:
      (d / name).write_text(src, encoding='utf-8')
    run(['javac', 'LoopCheck.java'], d)
    run(['g++', '-std=c++17', '-Wall', '-Wextra', '-Werror', '-O2', 'loop.cpp', '-o', 'loop'], d)
    for label, cmd in [('Java', ['java', 'LoopCheck']), ('C++', ['./loop']), ('JS', ['node', 'loop.mjs'])]:
      actual = [int(x) for x in run(cmd, d).splitlines()]
      if actual != expected:
        raise AssertionError(f'{label}: mismatch against graph-search oracle')
      print(f'{label}: 64/64 graph states matched')
  entry_only_errors = sum(oracle(e, r) != e for e in range(4) for r in range(16))
  assert entry_only_errors == 16
  print(f'Entry-only mutant rejected on {entry_only_errors}/64 cases')


if __name__ == '__main__':
  main()
