# Decision 2026-12-31 — `int / int` gives a `double`

**Status:** Normative from 2026-12-31 (owner direction: `int / int` should not
give an `int`, "it should give a double"). Supersedes the first item under
"Division" in [`2026-12-22-arithmetic.md`](2026-12-22-arithmetic.md) and the
2026-11-23 truncating rule it ratified. The rest of that decision stands.
Reopens and closes S-25. No backend has executed this rule yet.

## Rule

1. **`/` on two `int` operands gives a `double`** (IEEE 754 binary64). Each
   operand converts to the nearest `double`, then IEEE division applies.
   `5 / 2` is `2.5`, `-5 / 2` is `-2.5` and `4 / 2` is `2.0`.
2. **`/` on `int` never raises an arithmetic error.** The result is floating
   point, so the floating-point row of the 2026-12-22 table applies: `1 / 0` is
   infinity, `0 / 0` is NaN, and the minimum `int` divided by `-1` is an
   ordinary `double`.
3. **Whole-number division is explicit.** `Integer.div_trunc(a, b)` takes two
   `int` values, truncates toward zero and returns an `int`:
   `Integer.div_trunc(5, 2)` is `2` and `Integer.div_trunc(-5, 2)` is `-2`. A
   zero divisor throws `DivisionByZeroError`, and the minimum `int` divided by
   `-1` throws `ArithmeticOverflowError`. Both are ordinary guest errors.
4. **A `double` does not silently become an `int`.** `val int n = a / b;` is a
   compile-time type error.

`Integer.rem` and `Integer.mod` do not change. For every nonzero `b` where
`Integer.div_trunc(a, b)` does not overflow,
`Integer.div_trunc(a, b) * b + Integer.rem(a, b)` equals `a`.

The name `Integer.div_trunc` comes from the
[2026-11-20 reconciliation](../language/semantic-reconciliation-2026-11-20.md).

## What this leaves open

Whether `/` on sized integers (`i8` to `i64`, `u8` to `u64`, `uint`) also gives
a `double` is not decided here. See S-71 in
[chapter 12](../spec/12-open-questions.md).

## Backends

- A backend must implement rule 1 or reject `/` on two `int` operands at compile
  time. It must not return a truncated `int`.
- A backend that lacks `Integer.div_trunc` must reject it by name.
- An optimizer may replace an `int` division followed by an explicit truncation
  with an integer divide only when it proves the results equal. They can differ
  when an operand is larger than 2^53, because it may round when it converts.

## Migration

Source that used `/` for whole-number division must call `Integer.div_trunc`.
Under rule 4 most of it stops compiling, which is the safe outcome. Code that
only compares the quotient, such as `a > b / 2`, still compiles and can change
meaning, so it needs review.

## Conformance

- `LIT-03` in `conformance/arithmetic-v1.json` now covers `Integer.div_trunc`.
- `LIT-11` is new: `int / int` gives a `double`.
- `arith-div-zero` and `arith-int-min-div-neg-one` now call `Integer.div_trunc`,
  because `/` no longer raises those errors.
- Recorded LLVM results for these cases used the earlier `/` sources and have not
  been rerun. They are not evidence for this decision.
