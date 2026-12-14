# Pipe-delimited templates and checked strings v1

Status: owner-approved design direction, draft grammar and acceptance target. No compiler execution or compatibility certification. This is additive to the existing quoted/backtick literal grammar in [chapter 16](../spec/16-lexical-and-grammar-reference.md); schema resolution follows [schema contracts v1](schema-contracts-migrations-v1.md).

## Surface grammar

```atto
const string plain = @|He said "hello". It's `code`.|;
const string expanded = @#|A | B; ${name}|#;
const string deeper = @##|A |# B|##;
const string query = sql<>"SELECT 1";
const string checked = sql<schema=Foo>#|SELECT first_name || last_name FROM users|#;
const string quotes = sql<schema=Foo>|"SELECT 1"|;
```

The last example illustrates delimiter decoding only: its payload includes both double quotes and must separately pass SQL validation. Within the new explicitly introduced pipe-template mode, `|"` and `"|` are not compound delimiters. Outside it, preserve existing quote-fenced raw strings (Java `RawStringFence`: a run of pipes followed by a quote, closed by the same quote and pipe count). The checked-prefix parser must explicitly distinguish the proposed new mode from legacy checked/raw spellings; no silent reinterpretation of accepted existing programs. If ambiguity remains, keep that checked form gated pending a compatibility decision. Preserve old `sql<>"..."`, named schema arguments and existing backtick literals; do not change their escapes or interpolation semantics in this proposal.

At expression start, a contiguous `@` followed by n hashes and `|` enters the ordinary template mode. A resolved checked-literal prefix followed by a contiguous n hashes and `|` enters checked pipe mode; n=0 is allowed. Only the pipe followed by n hashes terminates the literal (consume exactly n hashes, leaving subsequent tokens for the outer lexer). For n=0 the first unescaped pipe terminates. For n>0 shorter hash runs, bare pipes, `||` and `|>` remain text. Do not reinterpret standalone pipes, lambdas, annotation prefixes, symbols or generic comparison operators. Existing prefix recognition and schema lookup are reused, not generalized to arbitrary identifiers.

## Text and interpolation

Subject to the existing source-admission policy (NUL, forbidden controls, malformed Unicode and disallowed source separators still reject), preserve Unicode scalar values, leading/trailing whitespace, newlines (including CRLF in the source payload) and indentation exactly after decoding. No implicit trimming, dedenting, or normalization. Quote characters and backticks are ordinary text. In pipe text mode, `\\` decodes to one backslash, `\|` to a literal pipe, and `\${` to literal `${`; other backslash sequences retain both characters. Scan escapes before delimiter or interpolation recognition. Thus escaping a pipe before a closing hash run keeps the hashes as literal text. End of file before a closing delimiter is a located hard error, including a final dangling backslash.

Unescaped `${` opens a normal Atto expression parsed to its matching `}`; nested delimiters, quoted strings, comments, nested templates and braces are governed by the actual expression lexer, not a substring search. No empty holes. Resume outer text mode only after the expression closes. Use existing explicit effects, ownership and conversion rules; no implicit suspension or arbitrary reflection. Evaluate each hole exactly once, left-to-right, using the existing checked string conversion contract. Reject invalid conversions or effects. Preserve constant-binding rules; fold only proven compile-time constants without changing behavior.

## Checked languages and safety

Checking is independent of delimiter recognition. Resolve named schema arguments statically; unknown schemas/dialects/validators fail closed. Parse literal segments with typed hole placeholders in the validator's grammar. No generic text substitution for checked values. In SQL, a static successfully validated literal may produce a string; an interpolated SQL literal must preserve a typed parameterized query representation and must not implicitly coerce into an executable raw SQL string. Reject holes in identifiers, keywords, comments, string-literal interiors, operators or other unsupported positions; never simulate parameterization by escaping text. Reuse existing typed query metadata/bindings and do not execute SQL at compile time. Dialect and schema support must be separately declared. Future JSON, regex, HTML and GraphQL validators are candidates, not newly reserved keywords or implemented features.

## Resource bounds and proof obligations

Use bounded scanner state (mode, fence length, source offset, expression nesting stack) with source quotas; a fence may contain at most 32 hashes and nested lexical modes at most 128 levels, or a stricter existing portable source budget (Java currently caps backtick interpolation nesting at 32, braces at 256, comments at 128 and substitutions at 1024; these must not be weakened or reset by mixed template modes). These proposed numerical limits require cross-backend reconciliation before readiness. Reject over-budget input before unbounded allocation. Every transition advances the input or returns a result; a delimiter candidate compares at most 32 hashes. Maintain source spans for all segments and diagnostics. Source-length and output-size arithmetic must be checked. Runtime output allocation is subject to the target's normal allocator, failure and real-time constraints.

Prove or model-check progress, unique first unescaped matching fence, text/escape round-trip, mode-stack isolation, bounds, and no delimiter leakage into expressions. Model checking a finite alphabet/bound is not a proof of the full lexer or compiled guests. Formatter must retain literal bytes and delimiters (including whitespace); any interpolation rewrite needs separate semantic-equivalence evidence. Existing backtick, annotations, lambda and pipeline cases are paired controls.

## Readiness

Implement shared lexical vectors first, then parser/CST, semantic checking, AOT lowering and runtime allocation. Run identical guest inputs with positive outputs and located negative diagnostics on Java, LLVM, Wasm, Forge, .NET, Rust, Cranelift, JS, HDL and realtime profiles; explicitly mark unsupported targets. Record exact heads, trees, toolchains, stepful runs and native AOT separately. No zero-step, host-only, or draft-document result may be promoted into guest parity.

Related existing work: atto-source.java #3575 (typed SQL/JDBC bindings), atto-postgres-orm.atto #10 (typed plans), atto-source.llvm issue #186, atto-source.wasm issue #67, atto-source.net issue #44, and legacy oreslang-common-source #273, oreslang-source.java #448, oreslang-source.wasm #479, oreslang-source.forge #271, oreslang-source.llvm #1704. Preserve their distinct behavior and reconcile before implementation merges.
