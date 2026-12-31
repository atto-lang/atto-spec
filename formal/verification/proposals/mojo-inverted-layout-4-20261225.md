# Specify proof obligations for inverted layout transformations

Status: proposed, not implemented or qualified.

## Requirements

Model logical rows and physical field/block index mapping. Prove injectivity for live cells, bounds, nonoverlap, read/write refinement and snapshot independence. Model owner/generation invalidation, disjoint field loans and asynchronous device completion before reclamation. Require counterexamples for invalid stride, overflow and premature release.

## Integration gates

Reconcile existing specifications and open work before implementation, including atto-source.llvm#1870/#1875 and atto-source.java#1254. Preserve full AOT, zero-GC capability, actor isolation, stackless continuations and single/multithread parity. No private source export. Require exact-head executable conformance and independent review before merge. Current evidence: NOT_EXECUTED.

AI author: ChatGPT GPT-6.2 Sol.

## Proof decomposition and negative controls

1. Geometry: reuse the canonical v1 physical plan, proving injectivity of live cell byte intervals, no arithmetic overflow before narrowing, alignment and physical extent including tail padding.
2. Lane windows: under 0 <= first <= end <= live <= i64::MAX and legal power-of-two lane/tile widths, active = min(lanes, end-first, remaining-in-tile) when tiled. Every active row is in [first,end), remains in the defining tile, and next=first+active makes strict progress when first<end. Prove inactive lanes do not dereference even if physical allocation extends past live. A missing mask or capacity substituted for live is a required failing mutation.
3. Conflict: for same authenticated field and epoch, use the maximum of power-of-two write granules. For nonempty ranges, compare floor(start/g) to floor((end-1)/g), without overflow-prone rounded-up endpoints. Require symmetry and equivalence to enumerated granule intersection when either writes. Read/read and empty ranges are disjoint only after range/epoch validation. Counterexample for scalar-only overlap: [0,12) vs [12,24) with g=8. Distinct-field disjointness still needs physical byte nonoverlap and authentic schema.
4. Copy: explicit destination allocation, unchanged source bytes, equal decoded live values, and no write into destination padding/uninitialized rows. Preserve actual scalar bit representation where required. Owner conversion must retire old authority only after successful publication.
5. Incremental chunks: same immutable chunk identity implies retained bytes and schema; parent snapshots remain unchanged. Derivation cache reuse requires complete dependency identities and unchanged observable effects. Validate update/invalidation equivalence against full recomputation, branch-conflict rejection, bounded retention and cancellation rollback.
6. Device retirement: temporal invariant: physical reclamation implies completion fence and zero live CPU/device leases; runtime cancellation alone is insufficient. Model owner generation, actor execution domain and independent TenantVM authority.

Candidate arithmetic model [common #497](https://github.com/atto-lang/atto-common-source/pull/497) and existing conformance [#2392](https://github.com/atto-lang/atto-platform-conformance/pull/2392) are complementary to existing granule SMT model in conformance `formal/inline-product-v1/write-granule.smt2`. Reconcile that prior model and [spec #757/#984] before introducing new solver theories. Need solver replay, counterexample controls and exact implementation refinement receipts; no solver was executed in this pass. Do not label a bounded host test as a formal proof.
