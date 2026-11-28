# Open Record<any> spread — candidate amendment (2026-11-28)

Owner direction: `const Record<any> r = { ...some_map };` must work for a Map with string keys, even when the exact finite key set is not statically known. `const Record r = (:);` is the normalized constructor, whose keys are identifier-compatible and whose static shape can be used for named call spreading. Reconcile #324 and #329 rather than silently reinterpret their existing closed Record rules. This is a language target, not a backend implementation.

- The open destination retains exact decoded string names, including whitespace, punctuation and case. No trimming, case folding, coercion or Unicode normalization. Symbol keys remain an open design question; no implicit symbol-to-string conversion. Non-string Map keys are rejected for this initial profile.
- Context commits the braces to Record construction, not Map construction. Without definitive open Record context, preserve existing literal-kind rules. Closed statically shaped Records require proof of all required fields, absence of unknown fields, and field type compatibility.
- Open records preserve whole payloads (including Pair and Unit) and field presence; they do not consume a nested Pair merely because its key agrees. Type any does not waive ownership/lifetime constraints. Use a stable source snapshot/ownership-safe traversal, evaluate once in source order, and prevalidate collisions before publishing the destination. Static duplicates reject at compile time; runtime-dependent duplicates need a checked failure with no partially published Record. Exact failure API and transfer rollback implementation remain decisions. Do not imply copy or move authority from spread.
- Normalized keys are valid variable/parameter labels, not renamed strings. A normalized constructor alone does not prove all required formal types: named spread requires an independently resolved static shape, exact matching of formal names, no duplicate argument assignment, and type/ownership compatibility. An open Record<any> is not automatically eligible, even if its runtime keys happen to be identifiers. An explicit checked shape refinement is a future option.
- Do not introduce an incompatible nominal representation merely from delimiter spelling; representation of open vs closed shapes and the proposed DynRecord alias must be reconciled separately.

## Targets (NOT_EXECUTED on compilers)
| Scenario | Expected |
| --- | --- |
| Record<any> spread from Map<string,int> with runtime keys | accept |
| exact keys "foo", "Foo", "foo ", "Content-Type" | preserve all four |
| Map<int,int> spread into Record<any> | reject |
| Record<any> spread from map containing nested Pair or Unit | preserve whole value and presence |
| collision with explicit field or another spread | atomic failure |
| closed Record spread from unproved Map shape | reject |
| f(...r) with independently known normalized compatible record | accept |
| f(...r) with open runtime shape | reject without refinement |
| unknown formal name, incompatible value or invalid ownership | reject |

## Formal model
Run `z3 formal/open-record-map-spread.smt2`. Authoring execution against libz3: 10 UNSAT counterexample queries and 3 SAT witnesses. The model uses arbitrary abstract key/value sorts and pointwise presence/value arrays; string-domain, static shape, formal compatibility and loan admission are assumptions supplied by the checker. It establishes the stated equations, not correct Unicode lexing, actual ownership checking, atomic concurrent snapshot implementation, or parser/IR/guest refinement. All backend statuses are NOT_EXECUTED.
