# P0 visibility qualification — draft proposal

Status: proposed; syntax and implementation not ratified.

Tracks https://github.com/atto-lang/atto-spec/issues/998 and #998.

## Scope

Reconcile normative scope rules; private at namespace vs class, internal
lexical module only, pub[pkg] authenticated package, pub subject to
export. Final class/method remains proposal, not ratified. Explicitly
decide inline vs declarative export per kind; no new keywords without
owner approval.

## Existing authority

Spec #9, #68, #99, #102, #108, #277, #311 and
language/visibility-linkage-and-final-v1.md. Preserve private defaults,
pub[pkg], pub, export, internal, external, protected and final as
distinct semantics. No implicit promotion or public native ABI from
source exports.

## Normative rules

1. **Defaults.** Declarations are private by default. Private at namespace
   scope and private at class scope are distinct: class-private requires
   class scope; namespace-private requires the enclosing namespace.
2. **pub[pkg].** Visible only within the authenticated package. Package
   identity is authenticated, never asserted by name alone; a forged
   package identity is rejected.
3. **pub and export.** `pub` alone does not export. Export is an explicit
   gate, applied after visibility. A `pub` declaration without export is
   visible within its visibility scope but not importable across modules.
4. **internal.** Lexical source module only. It does not cross module
   boundaries even within the same package.
5. **external.** Foreign FFI boundary only. `external` does not widen
   source visibility and does not imply `pub`.
6. **protected and final.** `protected` restricts to the declaring type
   and its subtypes. `final` forbids overriding/subtyping; final remains
   proposal status until ratified.
7. **Enclosing intersection.** A declaration's effective visibility is
   the intersection of its own visibility and every enclosing scope's
   visibility. A `pub` member of a private type is private.
8. **No widening.** Aliases, reexports, generics, reflection, FFI, and
   hotload never widen visibility. Unsupported profiles fail closed.

## Acceptance matrix

| Consumer | Namespace-private | pub[pkg] | pub exported |
|---|---|---|---|
| Same namespace | accept | accept | accept |
| Sibling namespace same authenticated package | reject | accept | accept |
| Different package | reject | reject | accept |

Class-private requires class scope; internal requires lexical source
module. Enclosing visibility and explicit export gates apply. Test
static/dynamic linkage and dispatch without weakening ownership, actor
isolation, full AOT or zero-GC. Audit existing PRs before implementing.
Require exact-head positive and negative compiled guest evidence; no
source-only test substitution.

Status: design-only, NOT_EXECUTED. No merge before independent review.
AI provenance: ChatGPT GPT-6.2 Sol.
