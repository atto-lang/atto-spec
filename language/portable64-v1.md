# Checked 64-bit portability v1

Design target. No guest support or hardware timing certification is implied.
This extends [numeric semantics](numeric-semantics-v1.md) and
[hybrid actor memory](hybrid-actor-memory-v1.md) without changing syntax or ABI.

## Required behavior

* Preserve signed i64 (int) and unsigned u64 (uint) through typing, folding,
  MIR and execution. Reject invalid constants. Dynamic addition and subtraction
  outside the mathematical range signal ArithmeticOverflowError before publishing
  a destination, actor state update or message. Evaluate operands once.
* Native instructions, fixed-size limbs and freestanding helpers must agree.
  For two 32-bit words, propagate carry or borrow into the high word. Unsigned
  overflow includes both high-word arithmetic and its carry adjustment.
  Signed addition overflows when equal-sign inputs change sign. Subtraction
  overflows when unlike-sign operands give a sign different from the left.
  Intermediate unsigned wrap is internal. No heap allocation is needed.
* Keep address bits, general register width, instruction size range, supported
  arithmetic and atomic capabilities independent. Instruction sizes in the
  portable64 profile are inclusive byte ranges. Null denotes an inapplicable
  physical-machine property for the VM. The profile describes test targets.
  Unknown capabilities confer no authority.
* Check wire lengths, products and spans before narrowing. For an accessible
  region of size N require offset <= N and length <= N - offset in a type
  representing all operands. Apply allocation and authority limits separately.
  Keep Ref32 actor-relative. Reconstruct isolated actor data independently.
  Never send native pointers. Limb order in tests is internal to the harness.
* A pair of word stores cannot publish a shared 64-bit value atomically.
  Require qualified atomic support for the exact operation, alignment, ABI,
  memory order and deployment, or explicit synchronization covering all
  accesses. Publish payload before release and consume after matching acquire.
  Reject when required progress or timing bounds cannot be proved. Neither
  lock freedom nor emulation establishes worst-case timing.

## Qualification

Run atto-platform-conformance/tests/portable64/verify.py with the
atto-target-profiles/profiles/portable64-v1.json path as its argument.
Distinguish SMT model, compiled C reference, guest, emulator and physical
hardware results. A guest receipt needs the source and compiler revisions,
target, flags, program identity, execution mode and observed values or typed
errors. Require independent tests for constant rejection, trap handling,
unchanged destinations, threaded publication and mixed-width transport.
No reference result upgrades a guest outcome.
