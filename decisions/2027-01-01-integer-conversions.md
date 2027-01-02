# Decision 2027-01-01: a conversion between integer types is always written

**Status:** Normative from 2027-01-01. The language owner accepted the four rules
below. Closes S-82.

`int` is 64 bits wide and `i32` is 32, so an `int` may not fit in an `i32`.

## Rule

```atto
val int count = read_count();
val i32 a = count;           // compile-time error
val i32 b = count as i32;    // checked when it runs
val int c = b as int;        // always fits, still written
```

1. **A conversion between two different integer types is always written**, in both
   directions, as `value as Type`. This holds wherever a value meets a declared
   type: a binding, an assignment, an argument, a return value, a field or an
   element. `int`, `i64` and `int64` are
   [one type](2026-12-31-int-is-i64.md), so nothing is written between them.
2. **A literal takes the type it is given, if it fits.** `val i32 a = 7;` needs no
   conversion, and neither does the `1` in `a + 1`. A literal that does not fit is
   a compile-time error. A minus sign belongs to the literal, so
   `val i32 low = -2147483648;` is valid. Only literals get this. A named constant
   has a type, so `const int LIMIT = 10; val i32 a = LIMIT;` is an error.
3. **A value that does not fit throws `ArithmeticOverflowError`**, the ordinary
   error that `+` on two `i32` values throws. It never wraps and never saturates.
   `value as? i32` gives `None` instead, and `Some` when the value fits.
4. **Two integer operands of an arithmetic or comparison operator have the same
   type.** For an `i32` named `a`, `a + count` is a compile-time error. The
   program writes `(a as int) + count` or `a + (count as i32)`, which choose
   different widths for the sum. Shift counts keep their own rule.

Floating-point types are not covered, either in a conversion or next to an integer.

## Why

Forge does something else today: it accepts an unwritten `int` to `i32` conversion
when it can prove that the value fits, and refuses it otherwise. That is safe, and
shorter. It is not the rule, for three reasons:

- **Compilers would accept different programs.** What can be proved depends on how
  far each compiler looks.
- **A distant edit could break a line.** `val i32 a = count;` would stop compiling
  when `count` changes from a constant to a function's result.
- **It does not replace a written form.** Most values read at run time cannot be
  proved to fit, so `count as i32` is needed anyway.

The cost is more typing in code that mixes widths. Code that uses only `int` is not
affected.

## What this changes

- [Type tests, conversion, and scoped using](../language/type-tests-casts-and-using-v1.md)
  did not admit `x as T`. It now admits it between integer types, as
  [chapter 02](../spec/02-types-and-patterns.md) already describes. Other uses of
  `x as T` are not settled here.
- It answers the question that the
  [division decision](2026-12-31-sized-integer-division.md) left open: an `i32` and
  an `int` may not meet in one expression.

## Backends

- A backend must implement the rule, or refuse the program at compile time. It must
  not convert silently, even when it can prove that the value fits.
- It may use such a proof to leave out the run-time check, or to warn that a check
  always fails.

Forge was run at `bbb26018`. In each row `count` is an `int` and `a` is an `i32`.
Other compilers were not run for this decision.

| Program | Forge | This rule |
| --- | --- | --- |
| `val i32 a = 7;` | accepted | accepted |
| `val i32 a = 3000000000;` | refused | refused |
| `val i32 a = count;`, where `count` is 9 | **accepted** | refused |
| `val i32 a = count;`, where `count` is 3000000000 | refused | refused |
| Passing `count`, which is 9, to an `i32` parameter | **accepted** | refused |
| Returning an `int` parameter from a function that returns `i32` | refused | refused |
| `a + count` | refused | refused |
| `count as i32` | **refused** | accepted, checked |
| `a as int` | accepted | accepted |

## Conformance

`LIT-16` (rules 1 and 4), `LIT-17` (rule 2) and `LIT-18` (rule 3) in
`conformance/arithmetic-v1.json` are new and not executed yet.
