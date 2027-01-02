# Unparenthesized invocation v1

Status: language-owner-directed TARGET (2026-12-15), [issue #850](https://github.com/atto-lang/atto-spec/issues/850). The [platform qualification suite](https://github.com/atto-lang/atto-platform-conformance/pull/2637) records implementation evidence by compiler revision.

## Contract

A function or method may be invoked with a nonempty comma-separated argument list without parentheses or a new signifier. `foo 4, 5, 8;` and `foo.call 4, 5, 8;` are accepted alongside their existing conventional forms. This is syntax sugar only, not an application operator or currying mechanism. No @, dollar, bang or keyword is introduced.

Except for the single-line named form below, the containing statement MUST have an explicit semicolon. Newline, EOF, a closing brace, a comment containing a semicolon, and an enclosing argument comma cannot terminate the statement. A grouped bare call, e.g. `(foo 4, 5, 8)`, ends at its own matching parenthesis and may occur in a larger expression; the containing statement still follows its normal terminator rules.

## Single-line named calls

A direct function call can separate named arguments with horizontal whitespace.
These pairs of lines show equivalent calls given ordinary local values `host` and `port`.

```atto
connect host: "api.com" port: 443
connect(host: "api.com", port: 443)

connect host="api.com" port=443
connect(host="api.com", port=443)

connect :host port: 443
connect(:host, port: 443)

connect :host :port
connect(:host, :port)
```

```ebnf
named_line = function_name gap [ positional_expression gap ] item { gap item } ;
item       = IDENT (":" | "=") expression | ":" IDENT ;
gap        = (" " | TAB) { " " | TAB } ;
```

- At a standalone statement, initializer or return root, admit a complete
  `named_line` followed by a semicolon, line end or EOF. A trailing line
  comment leaves the line end intact. A closing brace alone cannot terminate it.
  An explicitly grouped call can end at its matching parenthesis.
- Keep each colon attached to its identifier. Allow horizontal space on
  either side of a single `=`. Explicit labels can mix with one another
  and with puns, as in `connect host: "api.com" port=443` and
  `connect :host port=443`. Match the complete separator token. In
  `f ok=x == y :port`, equality belongs to the value of `ok`.
  Neither `==` nor `:=` introduces a label. A label never assigns to a local. At argument depth,
  after a complete value, a gap followed by another label or pun starts
  the next item. Parse expressions first, respecting operators, pending
  conditional delimiters, quoted text, comments and nested groups.
  For example, `f a: g(1, 2) + 3 :b` means `f(a: g(1, 2) + 3, :b)`.
  Group nested bare invocations. Preserve existing declarations and
  ordinary expressions when they already parse.
- A leading colon supplies exactly one lexical identifier under the
  [existing pun rules](named-argument-punning-v1.md), including checked
  Pair expansion. Thus `connect :host "api.com"` is invalid. Both explicit
  separators require a value. Reject duplicate bindings across all spellings.
- A single positional expression can precede the first label on the same
  line. Parse the complete ordinary expression, including arithmetic,
  member access and delimited calls. Then require a horizontal gap before
  the first label. In `f a :b`, `a` is positional and `:b` is shorthand.
  In `f a: b`, `a` is the label. A leading operator that would continue an
  ordinary expression keeps that meaning. Positional arguments after a
  named argument are invalid. Do not mix comma and whitespace separators
  at the same depth. Explicit invocation markers are unchanged.
- Normalize and check as for the parenthesized form, keeping puns intact.
  Evaluate once in source order even when labels reorder parameter slots.
  Prefer colon labels when formatting as in chapter 03. A style-preserving
  formatter may retain equals labels. Use one space between items and after an explicit colon.
  Preserve line boundaries and puns. Never wrap between items without
  introducing parentheses and commas.

### Combining expressions with labels

Given `fnc f(int a, int b): int`, these calls bind the same two slots
as their parenthesized controls. The group around a nested bare call
determines which invocation owns each label.

| Bare form | Parenthesized control |
| --- | --- |
| `f a :b` | `f(a, :b)` |
| `f four() b=2` | `f(four(), b=2)` |
| `f a + 1 b: 2` | `f(a + 1, b: 2)` |
| `f a: (f a=0 b: 4) :b` | `f(a: f(a=0, b: 4), :b)` |
| `(f :b :a) + 1` | `f(:b, :a) + 1` |

Check the complete group before treating a leading identifier and colon
as a Record field. In `(f :b :a)` the second shorthand item follows the
first without a comma. The group is a call. Preserve any already valid
Record expression. For a single shorthand argument inside a larger
expression, `f(:a)` makes the call unambiguous.

Statement calls still follow the ordinary rules for discarded results.
For a function returning a value, `val result = connect :host :port`
binds that value. A function returning `void` can be called directly
on its own line as `connect :host :port`.

### Binding diagnostics

For a known signature, report the failing argument and its source location
where available. Keep the code stable across the two label separators.
A missing required parameter refers to the call and should name the
parameter when the declaration is unambiguous.

| Code | Example | Reason |
| --- | --- | --- |
| `E_NAMED_UNKNOWN` | `f a: 4 extra=2` | No parameter named `extra` |
| `E_NAMED_DUPLICATE` | `f a: 4 a=2` | Both arguments bind `a` |
| `E_NAMED_MISSING` | `f a: 4` | Required `b` was omitted |
| `E_NAMED_ORDER` | `f a: 4, 2;` | A positional argument follows a label |

Type errors retain the ordinary call's type diagnostic. Neither spelling
suppresses checking, moves, borrows, or receiver isolation.

## Indented named calls and receiver calls

These extensions are qualification targets. The same declaration and ownership
rules apply to `client.connect host: "api.com" port=443` as to
`client.connect(host: "api.com", port=443)`. A member named `new` must
resolve to a constructor or factory under the ordinary member rules.

For a constructor declared as `constructor(int start)`, the calls
`new Counter start: 42` and `Counter::new start=42` bind the same argument
as `new Counter(start: 42)`. With a local `start`, write `new Counter :start`.
Labels refer to constructor parameters, even if the constructor stores
the value in a field with a different name. See [virtual construction](virtual-construction-v1.md).

A shorthand argument still supplies a value. For example, given
`fnc combine(int a, int b? = 2): int`, `combine a: 4` uses the default for
`b`, while `combine a: 4 :b` requires a binding for `b`. Generic inference
also uses the ordinary call rules, including for `identity :value`.

```atto
connect "api.com" :port

connect
    host: "api.com"
    port=443
```

For the second form, put the callee at the end of its line. Indent the first
item beyond the first token of the callee line. Put one complete named item
per line at that same column. A dedent ends the call. A same-line list never
absorbs an assignment on the next line. Use parentheses and commas for
multiline argument expressions or mixed layouts.

## Proposed parser boundary rules

- Recognize a bare call in an invocation-enabled statement expression position (standalone, initializer, return) or explicitly grouped expression. Parse the callee using ordinary name, member and generic resolution. Separate the callee and first argument with lexical whitespace; comments/literals are handled by the existing lexer.
- Outside the single-line named form, a bare argument list has one or more complete expressions separated by top-level commas. Ordinary balanced explicit calls, groups, literals and operators inside arguments retain their existing grammar. The final argument consumes its ordinary expression before the enclosing bare-call delimiter. Group a bare call to use its result as an operand.
- Do not use type lookup to decide expression boundaries. Preserve existing valid declarations, callable references, member access, conventional calls, and binary operators. An operator-leading first argument that conflicts with ordinary expression parsing must use conventional invocation; do not reinterpret `foo + 4` as a call.
- Nested bare calls require explicit grouping: `foo 4, (bar 5, 6), 8;`. `foo bar 4, 5;` is not a valid nested call. An argument comma of an existing conventional call is not sufficient to delimit an ungrouped bare call. Zero-argument calls retain `foo()`.
- Named runtime arguments use the existing colon and equals forms. Generic parameters retain existing grammar. Existing arity, receiver lookup, effects, ownership, borrow and type checks apply without exception. Evaluate callee/receiver and each argument exactly once under the ordinary call evaluation contract. Normalize to the same call AST/HIR, with source locations retained for diagnostics.
- Remaining conflicts (including specialized syntax, unary arguments and trailing-comma policy) must follow existing grammar; do not silently change valid source meaning. Report unresolved conflicts before widening acceptance.

## Formatter

Recognize actual grammar context; a regex on adjacent words cannot reliably distinguish a typed declaration from an invocation. Check original tokens before any legacy semicolon insertion. Diagnose an unterminated recognized bare invocation rather than silently adding a terminator at an ambiguous position. Preserve invocation style, comments, literal bytes, and grouping; require token/AST round-trip and idempotence. Preserve aligned continuation items as a unit and never append a semicolon after their callee.

## Verification

The accompanying registry contains source fragments with declared context-dependent names/types; it is not a set of standalone programs or proof of compiler acceptance. Wrap positive cases in real typed fixture programs; compare normalized call HIR and observable behavior against the conventional-call equivalent. Negative cases require a genuine grammar diagnostic, not merely an undefined symbol. Add source-order side-effect and ownership/effect equivalence tests. For every backend separately report exact source SHA, actual commands, exits, positive/negative counts and AOT evidence where relevant. No host-only check certifies guest support.

## Existing narrower profile and migration

Rust main already contains `parse_bare_root` and `tests/bare_callable_root_v1.rs` for statically resolved scalar callable values with a special `.call` spelling; it deliberately rejects multiline arguments and ordinary nominal `.call` dispatch. The general owner-directed target extends that narrower profile, not its established binding rules by accident. Preserve the existing callable-value alias behavior unless explicitly changed; add ordinary direct/nominal resolution with equivalent conventional-call semantics, without letting an internal callable marker intercept nominal methods. Existing same-line rejection tests must be revised only when equivalent positive execution is demonstrated. Audit each backend independently.

For the comma-separated profile only, the existing `formal/bare-call-comma-boundaries-v1.mjs` covers comma ownership. The complementary [terminator model](../formal/unparenthesized-invocation-terminators-v1.mjs) enumerates 99,995 abstract token sequences (33,330 accepted, 66,665 rejected), one to four arguments over ten shapes, and detects six mutation classes: newline, comment, brace, inner comma flattening, EOF, and ungrouped outer argument acceptance. It assumes preclassified tokens and known expression context. The model does not establish real lexer/parser correctness, general expression precedence, type resolution or guest execution.
