// Checks grammar/grammar.ebnf against examples taken from the spec text.
// Every row names the document that decides it. These rows test the grammar
// only; they are not compiler evidence for any backend.
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {Grammar} from "../tools/grammar-recognizer.mjs";

const grammar = Grammar.load();
const accept = (production, ...sources) => {
  for (const s of sources) assert.ok(grammar.accepts(production, s), `${production} must accept: ${s}`);
};
const reject = (production, ...sources) => {
  for (const s of sources) assert.ok(!grammar.accepts(production, s), `${production} must reject: ${s}`);
};

test("bitwise operators, shifts and comparisons nest in the normative order", () => {
  // language/bitwise-and-stream-operators-v1.md, spec/16. A production that
  // derives the operator as its own top level fixes where it binds.
  accept("shift", "1 + 2 <<< 3", "8 >>> 1 + 1", "-8 ashr 1"); // BW-009: (1 + 2) <<< 3
  reject("additive", "2 <<< 3", "1 + 2 <<< 3");
  accept("comparison", "a <<< 1 < b");
  accept("bit_and", "a & b eq c"); // a & (b eq c)
  reject("equality", "a & b eq c");
  accept("bit_xor", "a ^^ b & c");
  reject("bit_and", "a ^^ b");
  accept("bit_or", "a | b ^^ c");
  reject("bit_xor", "a | b");
  accept("logical_and", "a | b && c");
  reject("additive", "a & b", "a | b");
  accept("set_expr", "set x ashr= 1", "set x ^^= 3");
});

test("Boolean XOR is Xor(a, b), a xor b or a ^^ b, on the ^^ tier", () => {
  // docs/CANONICAL_BOOLEAN_OPERATORS_V1.md (owner ruling 2026-12-19,
  // reconfirmed 2026-12-31). The grammar cannot see types: whether `^^` is
  // bitwise (two ints) or Boolean (two bools), and that `xor` takes bools
  // only, are type rules.
  accept("bit_xor", "12 ^^ 10", "a ^^ b", "a xor b", "a xor b ^^ c");
  accept("expression", "Xor(a, b)", "a xor b", "a ^^ b", "a || b && c", "a or b and c");
  // Loosest to tightest: || or, && and, then ^^ xor, then equality.
  accept("logical_or", "a or b xor c");      // a or (b xor c)
  accept("logical_and", "a and b xor c");    // a and (b xor c)
  reject("bit_xor", "a or b", "a and b");
  accept("bit_xor", "a eq b xor c eq d");    // (a eq b) xor (c eq d)
  reject("equality", "a xor b");
  // `^` is statement-leading return only, and `xor=` is not a compound form.
  reject("expression", "12 ^ 10");
  reject("set_expr", "set x xor= true");
});

test("and, or and xor may name a callable but not a variable", () => {
  // docs/CANONICAL_BOOLEAN_OPERATORS_V1.md
  for (const word of ["and", "or", "xor"]) {
    accept("expression", `option.${word}(b)`, `x.${word}(1).${word}(2)`, `a ${word} x.${word}(b)`, `${word}(a, b)`);
    accept("function_decl", `fnc ${word}(int a, int b) -> int { return a; }`);
    reject("statement", `val ${word} = 1;`, `let ${word} = 1;`);
    reject("param", `int ${word}`, `${word}: int`);
    reject("expression", `a ${word}`, `${word} b`);
  }
});

test("ranges bind below logical_or and do not chain", () => {
  // spec/23-range-iteration-and-value-blocks.md
  accept("range_expr", "a + 1..n", "1..=80", "a or b..c");
  reject("logical_or", "1..5");
  reject("expression", "1..3..5");
  accept("for_stmt", "for id in 1..1024 { visit(id); }");
});

test("conditional statements and values", () => {
  // spec/27-value-conditionals-and-do-if.md, spec/ifnot-unless.md
  accept("statement",
    "if ready { act(); } else { retry(); }",
    "if complete { break; }",
    "ifnot ready { retry(); }",
    "do nb { work(); }", // decisions/2026-12-22-suspension.md
    "unless should_stop { process_next(); }",
    "if true do break; fi",
    "ifnot true do break; fi",
    "unless false do break; fi",
    "do if ready then process(); else retry(); fi",
    "do ifnot ready then start_worker(); else notify_ready(); fi",
    "if first do process(); elif second do retry(); else do report(); fi");
  reject("statement",
    "if ready { act(); } fi",
    "if ready { act(); } else { retry(); } fi",
    "if ready do act();",
    "if ready { act(); } else retry(); fi");
  accept("expression",
    "if ready then 200 else 500 fi",
    "unless ready then 5 else 6 fi",
    "if x > 10 then const int twice = x * 2; twice + 1; elif x > 0 then x else 0 fi");
  reject("expression", "if ready then 7 fi");
});

test("ternary", () => {
  // spec/27-conditional-expression-modes.md
  accept("expression",
    "ready ? 200 : 500",
    "ready ? { return 200; } : { ^ 500; }",
    "a ? 1 : b ? 2 : 3");
  accept("statement", "return ready ? 1 : 2;", "val int w = ready ? 200 : 500;");
  reject("expression", "ready ? 200", "ready ? 200 :");
});

test("default belongs to switch, not to match", () => {
  // spec/01-source-and-syntax.md, language/typed-match-switch-arms-v1.md
  accept("expression",
    "match<int> x over on 1 -> 10, on _ -> 20 end",
    "switch<int> r over case Err(e) : int -> -3, case Ok(v) : int -> v + 1, default : int -> 0, end",
    "switch<int> r over on 1 -> 1, default -> 0 end");
  reject("expression",
    "match<int> x over on 1 -> 10, default -> 20 end",
    "match<int> x over on 1 -> 10, on default -> 20 end",
    "match<int> x over case 1 -> 10 end");
});

test("statement match arms close with end or braces", () => {
  // language/match-arm-delimiters-v1.md
  accept("statement",
    "match value over on 1 -> process(p); end on _ -> fallback(); end end",
    "do match value over on 1 -> { process(p); } on _ -> fallback(); end end",
    "do match value over on 1 -> { } on _ -> end end");
  reject("statement", "match value over on 1 -> process_one(); on _ -> fallback(); end");
});

test("an arrow initializes a let local, and only that", () => {
  // decisions/2026-12-31-arrow-borrows.md
  accept("statement",
    "let a <- b;", "let string s <- t;", "let mut a <- take! b;", "let Parcel a <- copy! b;",
    "set a <- take! b;", "set self.f <- copy! b;");
  reject("statement",
    "val a <- b;", "const a <- b;", "const int a <- b;", "let (a, b) <- pair;");
});

test("set <- is the only simple reassignment", () => {
  // spec/27-optional-and-named-arguments.md, language/math-mutation-named-shapes-v1.md
  accept("statement",
    "set x <- x + 1;", "set self.f <- v;", "set x += 2;", "set x++;", "set --x;",
    "let y = set x++;", "let mut y = set x <- 20;",
    "set! x = 8;", // OBSERVED older spelling
    "m.set(k, v);");
  accept("expression",
    "foo(set x <- 4, x)", "foo(b: set x <- 10, a: set x += 2)", "foo(a: set x++, b: x)", "foo(x = 4, y: 8)");
  reject("statement", "set x = 4;", "set self.f = v;", "foo(set x = 4, x);", "let y = set x = 4;");
});

test("callable intrinsics have no identity of their own", () => {
  // language/explicit-invocation-v1.md
  accept("expression",
    "sub::ref", "ops.reflect::ref", "obj.arity::ref", "clock::do!", "foo::curry!", "f::arity!",
    "sub::partial(19, $)", "first::compose(twice)::and_then(ops.reflect)", "Colors::red");
  accept("statement", "f::do a, b;", "foo::partial ::, 5;", "inc::compose twice;", "foo 4, 5, 8;");
  reject("expression",
    "f::arity::ref", "sub::signature::ref", "sub::partial::ref", "f::compose::curry!",
    "f::ref!", "f::ref()", "foo::arity", "foo::signature");
  reject("statement", "f::do a, b", "f::ref x;", "f::compose::call::do! g;");
});

test("failure clauses pair their delimiters and allow one result position", () => {
  // language/checked-throws-annotation-v1.md
  const body = "{ return parse_config(read_file(path)); }";
  accept("function_decl",
    `pub fnc load_config(string path) -> Config throws IOError, ParseError raises RecoveryError ${body}`,
    `pub fnc load_config(string path) throws IOError, ParseError raises RecoveryError -> Config ${body}`,
    `pub fnc load_config(string path): Config throws(IOError) panics() ${body}`,
    `@Throws(IOError, ParseError) @Raises(RecoveryError) pub fnc load_config(string path) -> Config ${body}`);
  reject("function_decl",
    `pub fnc load_config(string path) -> Config throws(IOError ${body}`,
    `pub fnc load_config(string path) -> Config raises IOError) ${body}`,
    `pub fnc load_config(string path) -> Config throws IOError -> Config ${body}`,
    `pub fnc load_config(string path) throws IOError -> Config raises RecoveryError ${body}`);
});

test("integer literals may use single digit separators", () => {
  // spec/16-lexical-and-grammar-reference.md
  assert.deepEqual(grammar.tokenize("1_000").tokens.map((t) => t.kind), ["int"]);
  accept("expression", "1_000 + 42");
  reject("expression", "0x2A", "1_", "1__0");
  const literal = JSON.stringify(grammar.productions.get("integer_literal"));
  assert.ok(literal.includes('"_"'), "the integer_literal production itself admits the separator");
});

test("fnc, routine and mtd take type-first and name-first parameters", () => {
  // spec/01-source-and-syntax.md, "Parameter order"
  for (const params of ["int a, bool b", "a: int, b: bool", "int a, b: bool", "a: int, bool b"]) {
    accept("function_decl", `fnc hi(${params}) -> void {}`, `fnc hi(${params}): void {}`,
      `routine hi(${params}) -> void {}`, `routine hi(${params}): void {}`);
    accept("out_of_line_method", `mtd (X self) hi(${params}) -> void {}`, `mtd (self: X) hi(${params}) -> void {}`);
    accept("actor_method", `hi(${params}) -> void {}`, `mtd hi(${params}) -> void {}`);
    accept("constructor_decl", `constructor(${params}) {}`);
    reject("actor_handler", `receive(${params}) -> void {}`);
    accept("lambda_expr", `|${params}| -> { return; }`);
  }
  reject("function_decl", "fnc hi(a) -> void {}", "fnc hi(int a: int) -> void {}", "routine hi(a: int b: bool) -> void {}");
  reject("out_of_line_method", "mtd (X self) hi(a) -> void {}", "mtd (X self) hi(int a: int) -> void {}");
});

test("ownership operators at call sites", () => {
  // language/implicit-argument-borrow-v1.md
  accept("expression", "inspect(borrow! foo)", "adjust(borrow! mut foo)", "consume(take! foo)", "f(copy!! x)");
  accept("function_decl", "fnc adjust(mut Foo f): void { return; }", "fnc inspect(Foo f): int { return 1; }",
    "fnc identity(rebind Foo owned): Foo { return owned; }", "fnc swap(rebind mut Foo f): void { return; }",
    "fnc read_once(rebind owned: Foo): int { return 1; }", "fnc read_x(byval Point p): int { return 1; }",
    "fnc read_x(rebind byval Point p): int { return 1; }");
});

test("ownership operators are rejected in signatures", () => {
  // decisions/2026-12-31-ownership-operators-call-site-only.md
  for (const op of ["borrow!", "borrow! mut", "take!", "share!", "copy!", "copy!!"]) {
    reject("function_decl", `fnc f(${op} Foo x): int { return 1; }`, `fnc f(x: ${op} Foo): int { return 1; }`,
      `fnc f(rebind ${op} Foo x): int { return 1; }`, `fnc f(byval ${op} Foo x): int { return 1; }`,
      `fnc f(Foo x): ${op} Foo { return x; }`);
  }
});

test("Some and None are expressions and patterns", () => {
  // spec/27-optional-and-named-arguments.md, language/typed-match-switch-arms-v1.md
  accept("expression", "Some(1)", "None", "Some(Some(x))", "describe(\"A\", None)",
    "describe(\"A\", Some(\"Ace\"), city: Some(\"Lima\"))",
    "match<int> x over on Some(n) : int -> n + 1, on None : int -> 0 end");
  accept("pattern", "Some(c)", "None", "Some()", "Some(_)", "Ok(Some(c))");
  accept("statement", "match x over on Some(c) -> { use_it(c); } on None -> { } end",
    "do match await body.read_chunk(8192) over on Some(chunk) -> { } on None -> { } end");
  reject("expression", "Some", "Some()", "Some(1, 2)");
  reject("pattern", "Some", "None()", "Some(a, b)");
});

test("imports follow static imports v2 and its amendments", () => {
  accept("import_decl",
    // language/static-imports-v2.md section 2
    "import namespace http as client from std.http;", "import std.http from std.http;",
    "import ns http from 'std.http';", "import namespace std.http;", "import fnc sleep, now from std.time;",
    "import const PI from core.math;", "import module http, http3 from std.http;",
    "import actor Worker from pkg '@acme.jobs.worker';", "import trait Readable from core.io;",
    "import * as legacy from \"std.http\";", "import http as api.v1 from './http.atto';",
    "import demo from +src/common;", "import demo from \"https://github.com/demo/demo\";",
    "import namespace c from pkg 'https://foo.com';", "import pkg '@atto-lang.network.http';",
    "import pkg '@org.project.package' as org.package;",
    // section 2.1
    "import class (C, D), fnc (f, g), module m, namespace (z) from pkg '@a.b.c';",
    "import ([class C, D], fnc [f, g], module m, namespace [z]) from pkg '@a.b.c';",
    "import [class C, fnc f, (module x, y, z)] from pkg '@a.b.c';",
    "import class C, D as Data from pkg '@a.b.c';",
    // section 2.2
    "import std.collections.HashMap;", "import std.collections as col;", "import fnc std.time.sleep;",
    "import std.{ collections.{HashMap, class HashSet as Set}, io.{trait Read}, };",
    "import std.collections.{self as col, HashMap};", "import parent.parent.config;", "import pkg.config;",
    // language/default-namespace-and-reexports-v1.md
    "import default as root, http as web from pkg '@acme.bar.baz';",
    // language/import-selectors-v1.md
    "import foo.* as f from pkg '@org.foo.bar';", "import (interfaces parser), (traits f, a) from pkg '@org.foo.bar';",
    // language/package-sources-and-authority-v1.md
    "import http from pkg:npm '@org.project.package';", "import x from path './libs/foo';",
    "import x from www 'https://example.com/x';");
  reject("import_decl",
    "import class C, fnc f, module x, y, z from pkg '@a.b.c';", "import {A, B} from std.http;",
    "import class (C, D,) from std.http;", "import class () from std.http;", "import fnc a, from std.time;",
    "import default from pkg '@acme.bar.baz';", "import class default as x from pkg '@acme.bar.baz';",
    "import * from pkg '@org.foo.bar';", "import foo.* from pkg '@org.foo.bar';",
    "import http from pkg org.foo.bar;", "import http from network.http;", "import std::http;",
    "import http from std.http");
  accept("source_file", "export pub[pkg] class Client as HttpClient from './client.atto';");
  reject("source_file", "export pub class Client from pkg '@a.b.c';", "export class Client from './c.atto';");
});

test("complete examples of the string, array and HTTP pool documents parse", () => {
  // These documents are listed as no_syntax in grammar/spec-no-syntax.json.
  const blocks = (path) => [...readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
    .matchAll(/^```atto\n([\s\S]*?)^```/gm)].map((m) => m[1]);
  for (const path of ["language/string-scalar-snapshot-v1.md", "language/hosted-http-byte-pool-v1.md"]) {
    assert.ok(blocks(path).length > 0, path);
    accept("source_file", ...blocks(path));
  }
  accept("statement", "array.set(index, value);"); // language/array-slot-replacement-v1.md
});

test("bindings accept colon types, tuple aliases and explicit calls", () => {
  // spec/27-implicit-const-and-const-mut.md, language/tuple-destructuring-v1.md,
  // language/explicit-invocation-v1.md
  accept("statement", "const y: int = 10;", "let z : int = 20;", "val p: Array<Array<int>> = make();",
    "int x = 5;", "let (a, val r, val mut j) as const foo = f();", "const add_five = add::partial $, 5;",
    "server.start::do!;", "return 1, 2, 42;", "const c = inc::compose twice;");
  reject("statement", "let (a, ) = f();", "const c = add::partial;", "return a,, b;", "return a,;");
});

test("captures after a type test name their binding kind", () => {
  // language/type-tests-casts-and-using-v1.md
  accept("statement", "if candidate is int as val n then return n + 1; else return 0; fi",
    "do if load_optional() as const item then use_it(item); fi");
  accept("match_arm", "on is int as val n when n > 40 -> n + 1", "on is ~Point as val p -> { }", "on is int -> 0");
  reject("statement", "do if x is T as n then use_it(n); fi");
  reject("match_arm", "on is int as n -> 0");
});

test("loop headers", () => {
  // spec/27-loops-and-iteration.md
  accept("statement", "do { work(); } while (should_repeat());", "loop do { work(); } while (again());",
    "for { work(); }", "for _ do work(); end", "for (,,) do work(); end",
    "for (let i = 0; i < 10; i++) do work(); end", "for (Particle p of particles) { consume(p); }",
    "for (val item: int of numbers()) { consume(item); }", "for let i = 0; i < 10; set i += 2 { }",
    "val total: int = loop (val i: int = 0, val sum: int = 0) { break sum; };");
  reject("statement", "do {} while(true)", "for () {}", "for (,) {}",
    "for (let i = 0, i < 10, i++) {}", "loop {} while true;");
});

test("nominal owners and out-of-line members", () => {
  // language/out-of-line-receivers-constructors-and-state-v1.md,
  // language/declared-actor-pipe-signatures-v1.md, language/return-first-and-begin-callables-v1.md
  accept("source_file",
    "declare class Counter; pub constructor (Counter)(int n): self { } pub mtd (Counter self) get(): int { return 1; }",
    "declare actor Foo receives Input sends Outbound emits Output;",
    "mtd (Foo self) receive(ActorMail<Input> m): void { }",
    "define struct P { int x; } with { mtd int • sum() { return self.x; } }",
    "int <- f(int x) begin return x * 2; end fnc int • g(int x) { return x; }",
    "fnc connect(): void { } server.start();");
  reject("source_file", "define actor Foo;", "declare class Counter { int x; }");
});

test("types close nested generics and name lifetimes, callables and entries", () => {
  // spec/27-inferred-lifetimes.md, language/unit-tuple-record-v3.md
  accept("type", "Result<Option<Array<int>>, Error>", "Borrow<T, lt=a>", "|int, bool|. => String",
    "(int). -> int", "(K => V)", "(|int, bool|)", "typeof tbr");
  accept("function_decl", "fnc first<T, lt! a>(x: Borrow<T, lt=a>) -> Borrow<T, lt=a> { return x; }");
  accept("expression", "a >>> 1", "Channel<Array<int>>.bounded(32)");
  reject("expression", "a > > > 1", "\"a\" => 1 => 2");
  reject("type", "Array<int", "Array<int>>", "|int|. int");
});

test("a generic enum takes its type arguments before the variant or in a clause", () => {
  // decisions/2027-01-01-generic-enum-variants.md
  accept("generic_variant", "Poll<int>.Pending", "Poll<int>.Ready { value: 7 }", "Poll<T=int>.Ready { value: 7 }");
  accept("variant_with", "Poll.Pending with <T=int>", "Poll.Pending with <int>", "Poll.Ready { value: 7 } with <T=int>",
    "s.Opt.Full(7) with <T=int>", "Either.Left { value: a < b } with <L=bool, R=Array<int>>");
  accept("expression", "ready(Poll.Pending with <T=int>)", "a eq Poll.Pending with <T=int>",
    "Poll<int>.Ready { value: 7 }", "value with {age: 31}");
  reject("generic_variant", "Poll<int.Ready { value: 7 }", "Poll<int>.Ready { value }", "Poll<int>.Pending with <T=int>");
  reject("variant_with", "Poll.Pending with {T=int}", "Poll.Pending with <>", "Poll.Pending with <T: int>",
    "Poll<int>.Pending with <T=int>", "identity(42) with <T=int>");
});

test("every spelling of a function type is a type", () => {
  // decisions/2026-12-31-function-types-and-async.md
  accept("type",
    "fnc(int, int) => int", "fnc(int, int) -> int", "(int, int) => int", "(int, int) -> int",
    "(int, int). => int", "(int, int). -> int", "|int, int|. => int", "|int, int|. -> int",
    "Fnc<int, (int, int)>", "Fnc<int, .(int, int)>", "Fnc<int, (|int, int|)>",
    "fnc() => int", "() -> int", "||. => int", "Fnc<int, ()>", "async fnc(int) => int");
  accept("function_decl",
    "async fnc f(): int { return 42; }",
    "fnc apply(fnc(int) -> int f, |int|. => int g): int { return f(g(1)); }");
  reject("type", "fnc(int) =>", "fnc(int) int", "(int).. => int", "|int| => int", "Fnc<int, (int)");
});

test("module names may be dotted and take either body form", () => {
  // decisions/2026-12-31-dotted-module-names.md
  accept("module_decl",
    "define module foo as end", "define module foo { }",
    "define module foo.bar.baz as pub fnc one() -> int { return 1; } end",
    "define pub module foo.bar.baz { pub fnc one() -> int { return 1; } }");
  reject("module_decl",
    "define module foo. as end", "define module .foo as end", "define module foo..bar { }",
    "define module foo.bar { end", "define module foo.bar as }");
});

test("forms the atto-poc corpus needs that the spec already defines", () => {
  // decisions/2026-12-31-grammar-corpus-gaps.md
  // GCG-01: a const declaration ends with its semicolon; its initializer is
  // an expression root (language/explicit-invocation-v1.md).
  accept("const_decl", "define pub const MAX: int = 1000;", "define const C = add::curry $, $;",
    "define pub const C: Fnc<int, int> = f::compose g;", "define const R = f::ref;",
    "define const Q = sql<Db>\"SELECT 1\";", "define const F = |int x| -> 1;");
  reject("const_decl", "define const MAX: int = 1000", "define const = 1;", "define const C = ;");
  // GCG-02: `is T as x` without a binding kind (language/ready-or-future-v1.md).
  // After `on` the kind stays required (language/type-tests-casts-and-using-v1.md).
  accept("match_arm", "is Route as route -> 1", "on is Route as val route -> 1", "is Stop -> 2",
    "is Route as route when route.ok -> 1");
  reject("match_arm", "is Route as -> 1", "is Route as route route -> 1", "on is Route as route -> 1");
  // GCG-03: reserved words as project path segments (language/static-imports-v2.md).
  accept("import_decl", "import ids from +src/durable/ids;", "import a from +src/actor/state;");
  reject("import_decl", "import ids from +src//ids;", "import ids from +/ids;");
  // GCG-04: reserved words as attribute arguments
  // (language/unified-annotations-attributes-v1.md).
  accept("inner_attribute", "#![deny(unsafe)]", "#![permissions(net.listen(\"127.0.0.1:1\"))]");
  reject("inner_attribute", "#![deny(unsafe]", "#![]");
  // GCG-05: Pattern values (language/regex-bang-patterns-v1.md,
  // language/first-class-pattern-values-v1.md).
  accept("expression", "regex! digits", "[on 5, is int, regex! digits]", "[on \"foo\", is Int, implements Foo]");
  reject("expression", "regex!", "[regex!]");
  // GCG-06: written receivers named self or this
  // (decisions/2026-12-31-method-receivers-and-field-writes.md).
  accept("member", "name_of_mtd(int foo) -> void { }", "name_of_mtd(mut self)(int foo) -> void { }",
    "name_of_mtd(mut this)(int foo) -> void { }", "name_of_mtd(mut self, int foo) -> void { }");
  reject("member", "name_of_mtd(mut self)(mut self)(int foo) -> void { }", "name_of_mtd(mut)(int foo) -> void { }");
  // GCG-07: borrow! is a call-site operator
  // (decisions/2026-12-31-ownership-operators-call-site-only.md).
  accept("expression", "consume(borrow! value)", "consume(borrow! mut value)", "f(take! a, borrow! b)");
  reject("param", "borrow! T x");
  // GCG-08: drop! ends with its semicolon (decisions/2026-12-22-drop-cleanup-ordering.md).
  accept("statement", "drop! ticket;");
  reject("statement", "drop! ticket", "drop! ;");
  // GCG-09: string escapes (spec/16-lexical-and-grammar-reference.md).
  accept("expression", "\"a \\\"b\\\" c\"", "\"tab\\tend\"", "'it\\'s'", "\"\\\\\"");
  reject("expression", "\"open \\\"", "\"a\nb\"");
  // GCG-10: assert.true and assert.false (language/standard-assert-module-v1.md).
  accept("statement", "assert.true(1 eq 1);", "assert.false(1 eq 2);");
  reject("statement", "val true = 1;", "val false = 0;");
});

test("block comments nest at most 128 deep", () => {
  // spec/16-lexical-and-grammar-reference.md
  accept("source_file", "/* a /* b */ c */ val x = 1;", "/* outer\n  /* inner */\n  fnc f() -> int :: 1 end\n*/");
  accept("source_file", "/*".repeat(128) + "*/".repeat(128) + " val x = 1;");
  reject("source_file", "/*".repeat(129) + "*/".repeat(129) + " val x = 1;", "/* a /* b */ val x = 1;");
});

test("the owner's rulings on open surface forms", () => {
  // decisions/2026-12-31-open-surface-forms.md
  // Q1: literal tuple element selection.
  accept("expression", "pair.0", "t.0.1", "r.unwrap().0", "result.0.current_term");
  reject("expression", "pair.", "pair.-1");
  accept("expression", "1.5", "x + 0.25");
  // Q2: dotted builtin module paths.
  accept("import_decl", "import sqlite from std.db.sqlite;", "import signals from std.process.signals;");
  reject("import_decl", "import sqlite from std.db.;", "import x from std;");
  // Q3: a capability argument.
  accept("expression", "id_from_name(using authority, ns, name)", "q.assign_lock(using authority)");
  reject("expression", "f(using)", "f(using using a)");
  // Q4: one state block in a state container.
  accept("state_container_decl", "define state container Q as pub val int cap = 1; state { let int n: 0; } end",
    "define state container Q as let int n = 0; end");
  reject("state_container_decl", "define state container Q as state { } state { } end");
  // Q5: reserved words in a resource path.
  accept("capability_decl", "define pub capability T for durable.tenant.authenticate as revocable true end");
  reject("capability_decl", "define pub capability T for durable. as end");
  // Q6: `default` stays reserved as a label; `fallback` is an ordinary one.
  accept("expression", "args.get_string(\"db\", fallback = \"./data\")");
  reject("expression", "args.get_string(\"db\", default = \"./data\")");
  // Q7: options on a supervisor's own spawn_actor call.
  accept("expression", "self.spawn_actor(L(), restart: #permanent) with { init { a = 1; } resources { mailbox_capacity = 2; } }");
  reject("expression", "self.spawn_actor(L()) with { lifecycle { a = 1; } }", "other.spawn_actor(L()) with { init { a = 1; } }");
  // Q9: `unary` is an actor modifier; replies still go through respond_with.
  accept("source_file", "define unary actor AddService receives AddRequest as\n  receive(ActorMail<AddRequest> mail) -> void { mail.respond_with(1).or_throw(); }\nend");
  reject("source_file", "define unary class A as end", "define unary struct A as end");
  // Q10: historical forms stay rejected; `use namespace` is defined (static imports v2).
  reject("source_file", "external mtd (Grain g) init(): void { }", "critical mtd (Grain g) visit(int count): int { return count; }");
  reject("statement", "nb select { case writech ch, 1: { } }", "nb select { val v << ch -> { } }",
    "using state.write(critical |state| -> { 1; });");
  accept("statement", "select { val v << ch -> { } }", "self.handle_state(critical-write |state| -> { 1; });");
  accept("source_file", "use namespace network.http;");
});

test("parametric bundles, inference binders and contextual literals", () => {
  // language/parametric-bundles-inference-v1.md, decisions/2026-12-31-grammar-corpus-gaps.md
  // GCG-11: bundles and inference binders.
  accept("source_file", "type T = <type=int, size=5>;", "type X = T with <size=6>;",
    "type Fixed<E, const N> = <type=E, size=N>;", "type Base = <type=Particle, size=5, layout=soa>;");
  accept("type", "Array<infer X from T>", "Tuple<infer T>", "Array<type=infer E, size=infer N>", "Array<type=int, size=5>");
  // Bare `infer` reads as a type name here; rejecting it is a semantic rule.
  reject("type", "Array<infer X extends T>", "Array<infer X from>");
  reject("source_file", "type T = <>;", "type T = <type int>;", "type X = T with {size=6};");
  // GCG-12: literals specialized by a bundle; runtime copy-update keeps its colon form.
  accept("expression", "[1, 2, 3] with <type=int, size=3>", "[1, 2, 3] with T", "[1, 2, 3] as T",
    "[1, 2, 3] as <type=int, size=3>", "T[1, 2, 3]", "Array<T>[1, 2, 3]", "[1, 2, 3] with <size=infer>",
    "state with {phase: Phase.Done}");
  reject("expression", "[1, 2, 3] with <type=int size=3>", "[1, 2, 3] with <type=>",
    "[1, 2, 3] with {type=int, size=3}"); // decisions/2027-01-01-type-argument-clause.md
  // GCG-13: contextual nominal construction and projection.
  accept("expression", "make {x: 10, y: 20}", "new {name: \"a\"}", "make Particle {x: 1}",
    "new Widget {name: \"a\"}", "X.type", "X.size", "new Pair<int>(1, 2)");
  reject("expression", "make {x = 10}");
});

test("a receiver named this is usable in the method body", () => {
  // decisions/2026-12-31-method-receivers-and-field-writes.md, rule 2
  accept("member", "release(mut this)() -> void { guard this.requests gt 0 { return; } set this.requests--; }",
    "size(this)() -> int { ^ this.n; }");
  accept("expression", "this.n + self.m");
  accept("statement", "set this.requests--;", "set this.n <- 1;");
  reject("statement", "val this = 1;");
});

const attoBlocks = (path) => [...readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
  .matchAll(/^```atto\n([\s\S]*?)^```/gm)].map((m) => m[1]);

test("enums with named payloads", () => {
  // spec/27-typed-enum-pattern-aliases.md, decisions/2026-12-31-plain-data-enums-in-actors.md
  accept("enum_decl", "define enum Level { Low, High { by: int } }", "define pub enum E<T> { A, B { value: T }, }",
    "define enum Level as Low High end");
  reject("enum_decl", "define enum E { }", "define enum E { A B }", "define enum E { A { } }", "define enum E { A { int } }");
  accept("expression", "Level.High { by: mail.value }");
  reject("expression", "Level.High { by }", "Level.High { }");
  accept("match_arm", "on Run { job_id, payload } as r -> { go(r.job_id); }", "on WorkerMsg.Run { job_id } when job_id > 0 -> { go(job_id); }");
  // Renaming a field in the pattern is deferred.
  reject("pattern", "Run { job_id: j }", "Run { }");
  accept("source_file", ...attoBlocks("spec/27-typed-enum-pattern-aliases.md"),
    ...attoBlocks("decisions/2026-12-31-plain-data-enums-in-actors.md"),
    ...attoBlocks("decisions/2027-01-01-generic-enum-variants.md"), ...attoBlocks("language/adt-actor-supervision-v1.md"));
});

test("structural types and record rows", () => {
  // language/structural-tilde-collection-factories-v1.md
  accept("type", "~Point", "structural Point", "Array<~Point>", "Record<{name: string, count: int}>", "Record<{name: string, ...}>");
  reject("type", "~", "Record<{...}>", "Record<{name: string ...}>");
  accept("source_file", "fnc name_of<R: Record<{name: string, ...}>>(R item): string { ^ item.name; }");
});

test("the spawns effect", () => {
  // language/actor-spawns-effect-v1.md
  accept("declaration", "pub susp spawns fnc main(): int { ^ 0; }", "spawns susp fnc f(): int { ^ 0; }", "pure fnc f(): int { ^ 0; }");
  accept("type", "spawns fnc(int) -> int");
  accept("statement", "val spawns = pure + structural;"); // contextual words
  reject("declaration", "spawns spawns fnc f(): int { ^ 0; }", "spawns_extra fnc f(): int { ^ 0; }");
  accept("source_file", ...attoBlocks("language/actor-spawns-effect-v1.md"));
});

test("placement options on tasks and spawns", () => {
  // language/task-actor-with-placement-v1.md, language/actor-scheduling-policy-v1.md
  accept("task_expr", "task<int> with { affinity: Affinity.Unbound } { ^ 1; }", "task with {} { ^ 1; }", "task<int> with policy { ^ 1; }");
  reject("task_expr", "sync task<int> with { telemetry: true } { ^ 1; }", "task with { telemetry: true }");
  accept("spawn_expr", "spawn A() with schedule(max_parallelism = 2, affinity = sticky)", "spawn A() with (pick(1))",
    "spawn A() with { schedule { max_parallelism = 2; } }");
  reject("spawn_expr", "spawn A() with schedule()", "spawn A() with { telemetry: true affinity: x }");
});

test("state conversion blocks for a live upgrade", () => {
  // proposals/actor-upgrade-from-syntax-v1.md
  const actor = (member) => `define actor C as\n  state { let int sum: 0 }\n  ${member}\nend`;
  accept("source_file", attoBlocks("proposals/actor-upgrade-from-syntax-v1.md")[0],
    actor("upgrade from (int total, int scratch) as |old, s| -> { set s.sum <- old.total; drop! old.scratch; }"));
  reject("source_file", actor("upgrade from (total) as |old, s| -> { }"), actor("upgrade from (int total) as |old| -> { }"),
    actor("upgrade to (int total) as |old, s| -> { }"), actor("migrate from (int total) as |old, s| -> { }"));
});

test("actor state updates with set", () => {
  accept("source_file", ...attoBlocks("language/actor-attached-state-and-lifecycle-v1.md"));
  reject("statement", "s.count += 1;");
  // Plain fields are the other way to declare state (spec/05-actors-and-state.md).
  accept("source_file", "define serial actor C as\n  let int n = 0;\n  val String name;\nend");
  reject("source_file", "define actor C as\n  let n = 0;\nend");
});

test("try as a value, do try as a statement (language/try-value-form-v1.md)", () => {
  accept("try_expr",
    "try parse_port(text); catch (Error e) 8080; finally log_done(); end",
    "try let int r = risky(n); r + 1 catch (e) 7 end",
    "try return risky(n); catch () throw! e; end",
    "try (readch ch); catch (Error e) 0; end");
  reject("try_expr",
    "try { risky(n); } catch (Error e) { 7; }",
    "try risky(n); end",
    "try risky(n); catch 7; end"); // no parentheses
  accept("try_stmt",
    "do try save(order); catch (Error e) report(e); end",
    "do try do readch ch; finally close(ch); end",
    "try { save(order); } catch (Error e) { report(e); }");
  reject("try_stmt", "do try { save(order); } catch (Error e) { report(e); }", "do try save(order); end");
  accept("do_channel_stmt", "do readch ch;", "do writech ch, 1;");
  reject("do_channel_stmt", "do readch ch", "do nb readch ch;");
});

test("generic defaults and named type arguments", () => {
  // spec/02-types-and-patterns.md, language/generic-callables-v1.md. `postfix` is
  // the narrow check: as an expression, `f<T=int>(x)` also reads as `f < T = ...`.
  accept("generic_params", "<A=int>", "<A=int, B=bool, C=B>", "<T, Alloc=DefaultAllocator>", "<T: Sendable = int>");
  accept("postfix", "identity<T=int>(42)", "pair<int, U=string>(42, \"a\")", "build<A=int, C=bool>()");
  reject("postfix", "identity[T=int](42)", "identity<T=>(42)");
  accept("type", "Array[int]", "List[string]", "Map[string, int]");
  reject("type", "Option[int]", "Array[int");
  accept("callable_signature", "transform<U>(U value): U;");
});

test("casts and unit marks", () => {
  // spec/02-types-and-patterns.md, proposals/checked-cast-and-unit-ascription-v1.md
  accept("comparison", "x as i64", "x as? Dog", "a + b as i64", "x as i64 < y");
  reject("additive", "a + b as i64"); // the cast takes the sum
  accept("postfix", "21::<i64>", "21::<i64>.<Second>", "(<i64>21).<Meter>", "21.<Kilogram>", "21<Second>");
  accept("unary", "<i64>21");
  reject("comparison", "x as", "x as?", "21::<>");
  reject("if_test", "x is T as n"); // the binding names its kind
});

test("membership tests, arms and Pattern values", () => {
  // spec/02-types-and-patterns.md, "Value and type membership arms"
  accept("equality", "x in xs", "x is in [int, long]");
  accept("match_arm", "in xs -> 1", "in [0, 1, 2] when ok -> 1", "is in [int, long] -> 1", "is in types -> 1");
  accept("switch_arm", "in xs -> 1", "is int -> 2", "is in [int, long] -> 1");
  accept("pattern_value", "in z", "in [5, 6, 7]", "is in [int, bool]");
  reject("membership", "is in []", "in");
  accept("match_expr", "match value over { on 42 -> 100; is int -> -20; on _ -> 0; }",
    "match value over { on 1 -> 2 }", "match value over on 1 -> 2, is int -> 3, on _ -> 4 end");
  reject("match_expr", "match value over { on 1 -> 2 end", "match value over on 1 -> 2 }");
});

test("guard with else and end", () => {
  // spec/29-guard.md
  accept("guard_stmt", "guard present else return None; end", "guard false else ^ void end", "guard a, x is Some { return; }");
  reject("guard_stmt", "guard a else { return; }", "guard a else return; fi", "guard a { return; } else return; end");
});

test("sequence patterns, fragments and variant tests", () => {
  // language/sequence-pattern-matching-v2.md, language/typed-pattern-fragments-v1.md,
  // language/adt-is-variant-patterns-v1.md
  accept("pattern", "List.of(...)", "List.of()", "List.of(..., 2, ...)", "List.of(5 as val x, ...)", "List.of(is int as val x)",
    "Array.of(...(3 of int, 3 of bool))", "List.of(...(3 of 7))", "Tuple.of(1, is !int, 3)",
    "List.of(pattern.of(\"...\") as val before, is int as val a)", "List.of(pattern.of<int>(\"...\"))");
  reject("pattern", "List.of(...(int))", "List.of(...(3 of int)...)", "List.of(...(2..4 of int))", "...");
  accept("match_arm", "on is None -> 1", "on is Some<item> -> item", "on is Ok<value> -> value", "on is Err<_> -> 0",
    "on is Tuple[!int, _] -> 1");
  reject("match_arm", "on is Some<> -> 1", "on is Some<a, b> -> 1", "on is T as x -> 1");
});

test("the imperative switch", () => {
  // language/scalar-colon-switch-v1-candidate.md, "Owner-confirmed imperative syntax"
  accept("statement", "do switch v over case 7, 8: return 42; case -1: return 17; default: return 23; end;",
    "switch v over { case 7, 8: return 42; default: return 23; }",
    "do switch v over case 1 -> { go(); } default -> { } end");
  reject("statement", "switch v over case 7, 8: return 42; default: return 23; end;",
    "do switch v over case 7: return 42; }", "switch v over { case 7: return 42; end");
  reject("do_switch_stmt", "do switch v over case v < 5: return 1; end"); // only proposed
});

test("lambda results and parameters", () => {
  // language/lambda-return-types-v1.md
  accept("lambda_expr", "|x: int| -> x", "|int a, b: int| -> a", "|n| => int -> n * 2", "|n| : int -> n", "|| => int -> 5",
    "|int x| (: int) -> x", "|int x| (=> int) -> x", "|int x| -> <int> x + 1", "|int x| -> (int) x + 1",
    "|int x| -> int { return x + 1; }", "|int x| -> x + 1 as <int>", "<int> |int x| -> x * 2", "int • |int x| -> x * 2",
    "-> foo()", "-> { foo(); }", "|| { foo(); }", "{ -> foo(); }", "-> <int> 42", "-> int { return 42; }",
    "|n| -> return n * 2;", "|x| -> do match x over on 1 -> { a(); } on _ -> { b(); } end",
    "susp |x: int| -> { ^ x; }");
  reject("lambda_expr", "|| 5", "x -> x + 5", "|n| => -> n", "|n| (int) -> n", "|n| -> <> n");
  accept("statement", "const fnc named = |x: int| => int -> x + 5;", "const fnc zero = || => int -> 5;");
  reject("statement", "const fnc f = x -> x + 5;", "const fnc f = _ -> 5;", "const fnc f = || 5;");
  accept("match_arm", "on \"foo\" (: int) -> 3", "on \"quux\" (=> int) -> 6", "on \"bar\" -> <int> 4", "on \"baz\" -> 5 as <int>");
});

test("parameters that take an aggregate apart", () => {
  // language/callable-aggregate-patterns-v1.md
  accept("function_decl", "fnc total((x: int, y: int, z: int)) -> int { return sum(x, y, z); }",
    "fnc distance(Point {x, y}) -> int { return x + y; }",
    "fnc read_xy({x, y}: {x: int, y: int}) -> int { return x + y; }",
    "fnc with_scale((x: int, y: int), int scale) -> int { return (x + y) * scale; }");
  accept("lambda_expr", "|{x, y}| -> x + y", "|{x as h, y as v}| -> h + v", "|((a, b), {x, y})| -> sum(a, b, x, y)",
    "|(x, y, z) as t| -> sum(...t)", "|(x,)| -> x");
  reject("param", "(x)", "{}", "(x: int y: int)");
});

test("a bare shape is closed and a marked one is open", () => {
  // decisions/2027-01-01-type-definitions-and-bare-shapes.md,
  // language/structural-member-witness-v1.md. Which fields a value may have is
  // a type rule; the grammar only keeps `...` out of a closed shape.
  accept("type", "{foo: int}", "{foo: int, bar: string | int}", "~{foo: int}", "structural {foo: int}", "struct{foo: int}");
  reject("type", "{}", "{foo: int, ...}", "{foo?: int}", "~{}", "structural {foo}");
  accept("function_decl", "fnc exact({x: int} p): int { return p.x; }", "fnc at_least(p: ~{x: int}): int { return p.x; }");
  accept("match_arm", "on is ~{foo: int} as val p -> p.foo");
});

test("declare, define and denote a type", () => {
  // language/type-declarations-v1.md; the `=` form of `define type` is
  // decisions/2027-01-01-type-definitions-and-bare-shapes.md
  accept("type_alias", "define type Scores = Map<string, int>;", "declare type Foo = bool | int;", "define type Foo as bool | int;", "define type Bar as interface Z { }",
    "define type Bar2 as trait T { }", "denote type Dice = 1 | 2 | 3;", "denote type Pair<T> = (T, T);",
    "denote pub[pkg] type Status = #ready | #busy;");
  reject("type_alias", "declare type Foo as bool;", "define type Foo as bool | ;", "define type Foo as | bool;",
    "define type Foo as bool || int;", "denote type A as int;", "denote type A = int");
});

test("construction through the type, and members declared on it", () => {
  // language/virtual-construction-v1.md
  accept("postfix", "Abcd::make(9)", "Abcd::make{9, false}", "A::make{}", "C::new()", "Box<int>::new(1)");
  accept("expression", "make Point(1, 2)", "make Particle (x: 1)");
  reject("expression", "new C::new()", "C::new", "C: :new()", "C::new{1}");
  accept("declaration", "define constructor on Abcd() { set self.foo <- 0; }",
    "define pub constructor on Abcd with (int x) { set self.foo <- x; }", "define mtd on Abcd get_foo(): int { return self.foo; }");
  reject("declaration", "define constructor on Abcd { }", "define constructor Abcd() { }");
});

test("Pair values, captures and marked Records", () => {
  // language/pair-literals-and-bindings-v3.md, language/colon-capture-record-v1.md,
  // language/unit-tuple-record-v3.md
  accept("pair_expr", "y := 5", "\"first name\" := 5");
  reject("expression", "a := b := c", "a := b => c", ":v", "1 := 2");
  accept("statement", "const y := 5;", "val y := 5;", "let y := 5;", "const Pair<int> p = \"y\" := 5;");
  accept("expression", "[age := 42]", "{\"foo\" => 5, \"bar\" := 5}", "foo(x = \"x\" := 5)");
  accept("brace_record_literal", "{:v}", "(:v)", ".{:v}", "{:name, :age}", "(foo = 5, :name)", "{:'name'}",
    "(:)", "{:}", "(:, v)", "{:, name, age}", "{:, name: name, age = age}", ".{[foo] = \"bar\"}");
  reject("expression", "(:,)", "{:,}", "{:, 42}", "{v: :v}", "{:v, r}", "(:v, v)", ".{:v, r}", "{:, \"a\" => 1}");
  accept("expression", "Person{:name, :age}", "infer struct{x: 1}", "infer struct{}");
  // language/quoted-map-vs-record-literals-v1.md
  accept("expression", "{foo: 5}", "{\"foo\": 5}", "{'foo': 5, \"bar\" => 6}", "{`foo`: 5}", ".{`foo bar` = 1}");
  reject("expression", "{foo: 5, \"bar\": 6}", "{foo: 5, \"bar\" => 6}");
  reject("brace_record_literal", "{\"foo\": 5}");
  reject("map_literal", "{foo: 5}");
  // One name written bare and quoted parses; the duplicate is a later error.
  accept("expression", "Record.of(.{name = 1, \"name\" = 2})");
  // Record.of labels are identifiers; any other label goes in an explicit Record.
  reject("expression", "Record.of(\"content-type\": \"text/plain\")");
  accept("expression", "Record.of(.{\"content-type\" = \"text/plain\"})", "Record.of(\"foo\" = 5, \"bar\" := 5,)");
});

test("anonymous actors, actor groups, symbols and namespaces", () => {
  // proposals/anonymous-actor-expressions-v1.md, language/actor-pubsub-v1.md,
  // spec/02-types-and-patterns.md, language/static-imports-v2.md
  accept("spawn_expr", "spawn actor receives string as susp receive(ActorMail<string> mail): void { stdio.println(mail.value); } end");
  reject("spawn_expr", "spawn pub actor as end", "spawn actor Worker as end");
  accept("expression", "actor.group(\"payments\")", "actor.group(\"payments\").topic<String>(\"payment.completed\")");
  accept("declaration", "define pub symbol #ready;");
  accept("top_level", "use namespace network.http;");
});

test("sealed actor ingress and brace-delimited supervisor policies", () => {
  accept("actor_handler", "receive(ActorMail<int> m) -> void {}");
  reject("actor_handler", "receive(int m) -> void {}", "receive(m: int) -> void {}", "receive() -> void {}");
  const fields = "strategy: #one_for_one, max_restarts: 3, within_ms: 10000";
  accept("supervisor_decl", `define supervisor Workers as policy{${fields}} end`);
  reject("restart_strategy", "#invalid", "#one_for_one_extra", '#"one_for_one"');
  reject("supervisor_decl", `define supervisor Workers as policy(${fields}) end`);
});

test("nested supervisor startup and bounded panic decision", () => {
  accept("source_file", `
    define supervisor Workers as
      policy{strategy: #one_for_one, max_restarts: 1, within_ms: 10000}
      async on_start() -> void {
        await self.spawn_actor(Worker(), restart: #permanent);
      }
      on_panic(ActorFailure f) -> Decision {
        if (f.kind == #failure) { return #escalate; }
        return #default;
      }
    end
    define supervisor Root as
      policy{strategy: #rest_for_one, max_restarts: 3, within_ms: 10000}
      async on_start() -> void {
        await self.spawn_supervisor(Workers(), restart: #permanent);
      }
    end`);
});
