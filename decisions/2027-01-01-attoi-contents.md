# Decision 2027-01-01 — What an `.attoi` file contains

**Status:** Normative from 2027-01-01. Resolves the open point of the
[actor image decision](2027-01-01-actor-image-growth-rules.md).

The language owner was asked "Accept the .attoi rules as proposed?" and answered "Accept
them". The question came with a summary of the
[proposal](../proposals/attoi-contents-v1.md). The summary said that accepting means yes to
listing an actor's state and not yet to compilers importing the file.

## Rules

1. An `.attoi` file says what a declaration means to Atto code that uses it. Symbols, machine
   types and layout belong in `.attoabi`.
2. It is JSON text that follows the
   [common rules](../proposals/attoi-contents-v1.md#common-rules).
3. The formats `atto-semantic-interface-scalar-v1` and `atto-actor-interface-int-v1` are
   accepted as they are.
4. A new kind of content gets a new `format` value. An existing format never changes, and a
   compiler writes the oldest format that can describe the source.
5. An actor's file lists its state: the names and starting values of its fields, and the
   versions it can be upgraded from or downgraded to. It has no values from a running actor,
   and it gives Atto code no access to the fields.
6. No compiler imports `.attoi` yet. Source stays the only input.

## Why

Two formats existed, and no document said what they share. All 15 files that existed already
followed these rules, so the decision changes no file and no compiler.

Someone planning an upgrade needs an actor's state. A sender does not, and compares only
`messages_sha256`.

## Still open

- The formats for errors, suspension, generics, default values, classes, and actors with
  other messages or fields.
- What a compiler has to check before it may import an `.attoi` file.
