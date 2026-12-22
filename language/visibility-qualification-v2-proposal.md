# P0 visibility qualification — draft proposal

Tracks https://github.com/atto-lang/atto-spec/issues/998 and #998.

## Scope
Reconcile normative scope rules; private at namespace vs class, internal lexical module only, pub[pkg] authenticated package, pub subject to export. Final class/method remains proposal, not ratified. Explicitly decide inline vs declarative export per kind; no new keywords without owner approval.

## Existing authority
Spec #9, #68, #99, #102, #108, #277, #311 and language/visibility-linkage-and-final-v1.md. Preserve private defaults, pub[pkg], pub, export, internal, external, protected and final as distinct semantics. No implicit promotion or public native ABI from source exports.

## Acceptance matrix
| Consumer | Namespace-private | pub[pkg] | pub exported |
|---|---|---|---|
| Same namespace | accept | accept | accept |
| Sibling namespace same authenticated package | reject | accept | accept |
| Different package | reject | reject | accept |

Class-private requires class scope; internal requires lexical source module. Enclosing visibility and explicit export gates apply. Unsupported profiles fail closed. Test static/dynamic linkage and dispatch without weakening ownership, actor isolation, full AOT or zero-GC. Audit existing PRs before implementing. Require exact-head positive and negative compiled guest evidence; no source-only test substitution.

Status: design-only, NOT_EXECUTED. No merge before independent review. AI provenance: ChatGPT GPT-6.2 Sol.
