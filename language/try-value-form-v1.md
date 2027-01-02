# `try` as a value, `do try` as a statement (v1)

Status: **accepted 2027-01-01; TARGET, backends NOT_EXECUTED**. The owner raised the
idea that day and then told Claude to go ahead. Rule 4 and the rule for channel
words follow Claude's recommendation in
[atto-spec #1345](https://github.com/atto-lang/atto-spec/pull/1345). The meaning of
`do readch` is the owner's own wording.

## The pattern it follows

| Statement | Value |
| --- | --- |
| `do match … end` | `match … end` |
| `do select … end` | `select … end` (a `Future<T>`) |
| `if … do … fi` | `if … then … else … fi` |
| `do try … end`, `try { … }` | `try … end` |

Erlang, Elixir and Gleam treat this kind of block as a value too.

## Example

```atto
let int port = try
  parse_port(text);
catch (Error e)
  8080;
finally
  log_done();
end;

do try
  save(order);
catch (Error e)
  report(e);
end
```

## Rules for the value form

1. The value is the last expression of the `try` body, or of the `catch` body
   when an error was caught. Both must have the same type. A body that always
   throws has no value and fits any type.
2. `finally` gives no value. It runs exactly once, after the value is computed,
   and cannot change it. This is the existing rule for `return`.
3. `catch` takes the same errors as in the statement. `raise`, panic and
   cancellation pass through, and the value is then never produced.
4. `return v;` inside the value form gives the value of the `try`, and does not
   leave the function, as in value `match`. In v1 it may only stand where the last
   expression of the body would. An earlier `return` is refused. `break` and
   `continue` cannot leave the value form.
5. Ownership follows value `match`. Both bodies hand over an object they own, or
   the program is refused.
6. A value that nobody uses is an error, with a hint to write `do try`. See
   [the change of existing programs](#change-of-existing-programs).
7. `try { … }` with braces stays a statement. It never gives a value.

`do try … end` has exactly the meaning that [`try … end`](imperative-try-blocks-v1.md)
had as a statement. `return` in it leaves the function. It takes no braces.

`maybe` is unchanged. It matches values such as `Ok` and `Err`, and never
catches an error.

## Channel words after `try`

`try readch ch`, `try writech ch, v` and `try select` keep their meaning: one
attempt that does not wait. A `try` directly before one of these words is always
that attempt and never opens a block, also after `do` and also across a line end.
A body that begins with a channel operation is written so that another word
comes first:

| Wanted first in the body | Written as |
| --- | --- |
| Take one message and drop it | `try do readch ch; …` |
| Send a message | `try do writech ch, v; …` |
| Give the message as the value | `try (readch ch); …` |
| Keep the message | `try let string m = readch ch; …` |

The three channel words in front of an operation then each have one meaning:

| Form | Waits | Result |
| --- | --- | --- |
| `do readch ch;` | Yes | None. The message is taken and dropped. |
| `nb readch ch` | No | `Future<T>` |
| `try readch ch` | No | `Option<T>`, and nothing stays registered |

[Chapter 6](../spec/06-async-and-scheduling.md) has the full table, also for
writes and for the `nb!` spelling.

## Change of existing programs

Before this decision `try … end` was a statement. Compilers change in three steps:

1. They accept `do try … end`, and `try … end` where a value is expected. Until
   then both were syntax errors, so no program changes.
2. Programs that use `try … end` as a statement change to `do try … end`. The
   formatter can do this, because the two are the same tree. On 2027-01-01 three
   programs in the conformance repository use the form without braces, and 63 use
   braces. Programs with braces need no change.
3. They refuse `try … end` as a statement (rule 6).

Between steps 1 and 3 a statement `try … end` keeps its old meaning. It is never
run as a value whose result is thrown away, so no program changes its meaning
silently.

## Tests it needs

Accepted: a value from the body; a value from `catch`; `finally` that changes a
variable used in the value; nested value forms; an object from each body; a body
that always throws; `do try` with `return`, `break` and `continue`; each row of the
table of first statements.

Refused, with no output: bodies of different types; an unused value, from step 3;
`break` out of the value form; an early `return`; a `catch` body without a value; a
borrowed value that would outlive its owner; `do try {`.
