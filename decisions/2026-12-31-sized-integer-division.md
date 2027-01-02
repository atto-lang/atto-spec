# Decision 2026-12-31 — `/` on any two integers gives a `double`

**Status:** Normative from 2026-12-31. The owner accepted the recommendation to
have one division rule for all integer types. Extends the
[`int / int` decision](2026-12-31-int-division.md) and closes S-71. Rule 4 was
added the same day and closes S-74; the owner left that choice to the author.

## Rule

1. **`/` on two integers of the same type gives a `double`**, for `i8`, `i16`,
   `i32`, `u8`, `u16`, `u32`, `u64` and `uint` as for `int`. Each operand
   converts to the nearest `double`, then IEEE division applies.
   For the `i32` values 7 and 2 the result is `3.5`.
2. **It never raises an arithmetic error.** `1 / 0` is infinity, `0 / 0` is NaN,
   and the minimum value divided by `-1` is an ordinary `double`.
3. **The result does not silently become an integer.** `val i32 n = a / b;` is a
   compile-time type error.
4. **`Integer.div_trunc(a, b)` takes two values of the same integer type and
   returns that type.** For two `u64` values the result is a `u64`. It truncates
   toward zero. A zero divisor throws `DivisionByZeroError`. The minimum value of
   a signed type divided by `-1` throws `ArithmeticOverflowError`; an unsigned
   type has no such case. Two different types are a compile-time type error.

This does not add mixed operands. Whether an `i32` may meet an `int` in one
expression is the same question for `/` as for `+`.

Every `u64` and `int` above 2^53 may round when it converts. The smaller types
convert exactly.

## Why rule 4 reuses the name

With only the `int` version, a program had to widen, divide and convert back,
and a `u64` above the `int` maximum could not be divided at all. A second name
for `u64` would leave readers with two operations that do the same thing.

## What this leaves open

`Integer.rem` and `Integer.mod` still take `int`.

Division of quantities with units is not covered. It keeps the rules of its own
proposals.

## Backends

- A backend must implement rule 1 or reject `/` on two sized integers at compile
  time. It must not return a truncated integer.
- A backend that lacks rule 4 for a type must reject the call at compile time. It
  must not convert the operands to `int` when a value may not fit.
- No backend has rule 4 for `u64` yet.

## Conformance

`LIT-12` (rules 1 to 3) and `LIT-13` (rule 4) in `conformance/arithmetic-v1.json`
are new and not executed yet.
