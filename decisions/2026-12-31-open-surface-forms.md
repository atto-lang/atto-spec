# Decision 2026-12-31 — Open surface forms

**Status:** Normative from 2026-12-31. Language-owner decision (alex): every
recommendation below is accepted ("Take all recommendations"), except Q9,
which the owner changed. Accepted forms are TARGET in `grammar/grammar.ebnf`,
which cites each question; rejected forms are rewritten in the repositories
that used them. No backend has been verified against it.

## Why this exists

The [grammar corpus audit](2026-12-31-grammar-corpus-gaps.md) ran
`tools/grammar-recognizer.mjs` over every top-level declaration in the 101
tracked `.atto` / `.ores` files of the eight most recently updated atto-poc
repositories. Forms that a spec document defines were added to the grammar.
Forms that were plain errors were fixed in those repositories. The forms below
are neither: they are used, but no spec document decides them, or a document
says the question is open.

Each question gives the form, where it was used, what the spec said, the
options, the recommendation and the ruling. Each accepted form has a grammar
change that cites this document, an acceptance test and a conformance
obligation, under the [grammar tip sync](2026-12-26-grammar-tip-sync.md) rule.

Use counts cover all eight repositories: atto-durable-objects, atto-pingora-clone,
atto-streaming-graph, atto-kafka-clone, atto-orleans-demo, atto-saga-engine,
atto-event-sourcing and atto-stdio-cli-demo.

## Q1. Tuple element access: `t.0`

```atto
check(pair.0 == 1, "tuple literal");
ensures |result| -> result.0.current_term.value gte state.current_term.value;
```

- **Used:** 15 times, in orleans `tests/scenarios/tuples.atto` (6, which tests
  the form on purpose), kafka `controller/raft.atto`, `groups/coordinator.atto`
  and its self-test, and pingora `pool.atto` and its fixture. The orleans
  fixture also indexes a tuple at run time: `f[index]` on `Tuple[int, int]`.
- **Spec now:** no document defines `.N`. The spec reaches elements by
  [tuple destructuring](../language/tuple-destructuring-v1.md) and patterns.
- **Options:** (a) accept `t.N` with an integer literal; (b) reject it and
  rewrite to destructuring.
- **Recommendation:** (a). `t.N` takes a decimal literal index, counted from
  0, and its type is the type at that position; an index past the end is a
  compile error. Run-time `t[i]` stays rejected on tuples, because the element
  type would depend on a value. The lexer must split `t.0.1` into `t . 0 . 1`,
  not read `0.1` as a float.
- **Ruling:** **Accepted** (a). `t.N` with a decimal literal index; run-time `t[i]` on a tuple is rejected.

## Q2. Builtin imports with more than one dot: `std.db.sqlite`

```atto
import sqlite from std.db.sqlite;
```

- **Used:** 10 times: durable (4), kafka `main.atto`, and stdio (5, in files its
  native CI compiles).
- **Spec now:** `builtin_name` allows one component after `core`, `alloc` or
  `std`. [Dotted module names](2026-12-31-dotted-module-names.md) allows
  module names of up to eight components, but does not say which builtin
  modules exist.
- **Options:** (a) accept dotted builtin paths up to eight components; (b) keep
  one level and rename the modules (`std.sqlite`).
- **Recommendation:** (a), with the same limit of eight. Whether a given module
  exists stays a library question, not a grammar one.
- **Ruling:** **Accepted** (a). A builtin module path has at most eight components.

## Q3. Passing a capability at a call site: `f(using authority)`

```atto
^ id_from_name(using authority, object_namespace, name_text);
```

- **Used:** 8 times, all in durable (`ids.atto`, `main.atto` and its
  self-test).
- **Spec now:** [capability declarations](../language/capability-declarations-v1.md)
  define the formal `using storage: FileRead` (the grammar also takes
  `using FileRead storage`). The document says a callable must receive authority
  "through a checked capability parameter, lexical capability scope or a
  compiler intrinsic", and that the exact grammar "remains subject to
  parser/formatter review". It does not say how a caller supplies the
  argument.
- **Options:** (a) the caller writes `using` before the argument; (b) the caller
  passes the capability as a plain argument; (c) a capability in lexical scope
  binds without an argument.
- **Recommendation:** (a). It mirrors the formal and keeps every transfer of
  authority visible at the call. The argument must fill a `using` formal in
  the same position. A plain argument for a `using` formal, or `using` for an
  ordinary formal, is a compile error.
- **Ruling:** **Accepted** (a). `using x` fills a `using` formal in the same position, and only one.

## Q4. A `state { }` block inside `define state container`

```atto
define pub state container TenantLockQueues implements TenantQueueProtocol as
  state {
    let ids.TenantId tenant;
    ...
  }
```

- **Used:** 2 times: durable `lock_queue.atto` and the pingora fixture.
- **Spec now:** [spec/language.md](../spec/language.md) §2.3 calls
  `define state container Name as ... end` a candidate declaration kind that
  "protects mutable heap referents through `handle_state(...)`". It does not say
  whether the body holds a `state { }` block or plain fields. The candidate
  contract, [state containers](../spec/state-containers-and-virtual-actors.md)
  §2, shows a `state { }` block. The grammar took plain members only.
- **Options:** (a) allow one `state { }` block, as actors have; (b) the
  container's fields are its state and there is no block.
- **Recommendation:** (a). It gives containers the shape actors already have,
  separating fields guarded by `handle_state` from immutable identity fields
  outside the block.
- **Ruling:** **Accepted** (a). A state container may hold at most one `state { }` block.

## Q5. Reserved words in a capability's resource path

```atto
define pub capability TenantAuthority for durable.tenant.authenticate as
```

- **Used:** once, in durable `ids.atto`.
- **Spec now:** a capability names "a typed authority class and its resource
  scope". The grammar reads the path as identifiers, so a reserved word such as
  `durable` is rejected.
- **Options:** (a) accept reserved words as path segments, as
  [GCG-03](2026-12-31-grammar-corpus-gaps.md) does for project import paths;
  (b) keep the rule and rename the resource kind.
- **Recommendation:** (a). A resource path names host resource kinds, not
  bindings in scope.
- **Ruling:** **Accepted** (a). Resource path segments may be reserved words.

## Q6. A reserved word as a named-argument label: `default = …`

```atto
database_path = args.get_string("db", default = "./data/durable.sqlite");
```

- **Used:** once, in durable `main.atto`.
- **Spec now:** argument labels are identifiers, and `default` is reserved.
- **Options:** (a) accept reserved words as labels; (b) keep the rule and name
  the parameter `fallback`.
- **Recommendation:** (b). Labels stay ordinary identifiers. This needs no
  grammar change, only a library rename.
- **Ruling:** **Rejected** (b). `default` stays reserved; the parameter is named `fallback`.

## Q7. Spawn options on a supervisor call

```atto
val partition = await self.spawn_actor(leader.PartitionLeader(), restart: #permanent) with {
  init { broker_id = BROKER_ID; store = new leader.EphemeralStore(); }
  resources { mailbox_capacity = 256; }
};
```

- **Used:** once, in kafka `broker.atto`. Plain `self.spawn_actor(...)` without
  options is used throughout.
- **Spec now:** [spawn options](../language/actor-spawn-options-v1.md) require
  an explicitly selected supervisor, and say "the exact general spawn/scope
  grammar remains open". The grammar takes `with { ... }` only after
  `spawn`.
- **Options:** (a) accept `with { ... }` after a call to `self.spawn_actor(...)`,
  keeping the closed set of sections (`schedule`, `resources`, `init`); (b)
  choose another general spawn-with-supervisor form.
- **Recommendation:** (a) for now. It selects the supervisor (`self`) in
  source, as chapter 13 requires, and changes no option semantics. Revisit it
  when the general spawn and scope grammar is decided.
- **Ruling:** **Accepted** (a), until the general spawn and scope grammar is decided.

## Q8. The order of `::compose` and `::and_then`

```atto
define pub const PULL_SIZE: Fnc<int, int> = clamp_pull::compose round_to_kib;
define pub const PULL_SIZE_SAME: Fnc<int, int> = round_to_kib::and_then clamp_pull;
```

- **Used:** 3 times, in pingora `limits.atto` and saga `tip/policies.atto`.
- **Spec now:** [explicit invocation](../language/explicit-invocation-v1.md)
  defines both members and already gives the order: `compose` computes
  `f(g(x))` and `and_then` computes `g(f(x))`. This ruling confirms it.
- **Options:** (a) `f::compose g` applies `g` first, so `x -> f(g(x))`, and
  `f::and_then g` applies `f` first, so `x -> g(f(x))`; (b) the reverse.
- **Recommendation:** (a). It is the order of mathematical composition, and of
  Java's `Function.compose` / `andThen`, Scala and Haskell's `.`. The code above
  already assumes it.
- **Ruling:** **Accepted** (a). `f::compose g` is `x -> f(g(x))`; `f::and_then g` is `x -> g(f(x))`.

## Q9. `define unary actor` and handlers that return a value

```atto
define unary actor AddService receives AddRequest sends int as
  receive(ActorMail<AddRequest> mail): int {
    return mail.value.left + mail.value.right;
  }
end
```

- **Used:** twice, in stdio `verification/`.
- **Spec now:** no document defines a `unary` actor modifier. Request–reply is
  a `receives` message class that implements `UnaryRequest<T>`, answered with
  `mail.respond_with(...)`, and `receive` returns `void`.
- **Options:** (a) reject it and rewrite to `UnaryRequest<T>` with
  `respond_with`; (b) define `unary` as sugar for that.
- **Recommendation:** (a). One request–reply form is enough.
- **Ruling:** **Accepted, changed by the owner (2026-12-31).** `unary` is an
  actor modifier: `define unary actor AddService receives AddRequest as`. A
  unary actor still answers through the request: its messages implement
  `UnaryRequest<T>`, `receive` returns `void`, and the reply is
  `mail.respond_with(...)`. A `receive` that returns the answer, as in the
  example above, stays invalid.

## Q10. Older forms in test fixtures

| Form | Where |
| --- | --- |
| `external mtd (Grain g) init(): void { ... }` | orleans `tests/scenarios/features.atto` |
| `critical mtd (Grain g) visit(int count): int` | orleans fixture |
| `using state.write(critical \|state\| -> { ... })` | orleans fixture |
| `nb select { case writech ch, 1: { } }` | orleans and pingora fixtures |

- **Spec now:** current documents use written receivers per the
  [receiver decision](2026-12-31-method-receivers-and-field-writes.md) and
  `self.handle_state(critical-write |s| -> ...)`. None of the older forms is
  defined. (`use namespace x;`, which an earlier draft listed here, is defined:
  it declares a file's namespace in [static imports v2](../language/static-imports-v2.md).)
- **Options:** (a) treat them all as historical and rewrite the fixtures;
  (b) name any that should stay.
- **Recommendation:** (a) for the two `features.atto` fixtures.
- **Ruling:** **Rejected** (a). The older forms are historical; the two `features.atto` fixtures use current forms.

## Q11. When CI-compiled lanes adopt call-site ownership

[Call-site ownership](2026-12-31-ownership-operators-call-site-only.md) rejects
ownership operators in signatures and `mut` at a call site. 40 such uses remain
in files that CI compiles with pinned backends: 12 in streaming
`src/main.atto` and 28 in stdio's natively compiled `src/` files.

- **Options:** (a) migrate each lane in the pull request that moves its pinned
  compilers to versions enforcing the decision; (b) migrate now and let the
  pinned compilers fail.
- **Recommendation:** (a). Changing the source alone would break green CI
  without testing the rule.
- **Ruling:** **Accepted** (a). Each CI-compiled lane migrates in the pull request that moves its pinned compilers.

## Conformance

[`conformance/open-surface-forms-v1.json`](../conformance/open-surface-forms-v1.json)
has one case per ruling, OSF-01 to OSF-11. `tests/grammar-acceptance.test.mjs`
checks the grammar half of each accepted form and each rejected one. Parser and
semantic cases stay `NOT_EXECUTED` until a backend runs them with recorded
evidence.
