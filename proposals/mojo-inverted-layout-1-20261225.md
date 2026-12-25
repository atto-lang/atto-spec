# Specify hardware-aware inverted struct extensions

Status: proposed, not implemented or qualified.

## Requirements

Preserve existing inverted struct and inverted class distinctions and nominal semantics. Define optional blocked layouts, alignment, padding, stride, tail handling and explicit layout conversion; do not introduce new syntax until existing grammar is reconciled. Field views must obey owner lifetime and structural mutation invalidation. Device placement is explicit and never implies remote pointer validity.

## Integration gates

Reconcile existing specifications and open work before implementation, including atto-source.llvm#1870/#1875 and atto-source.java#1254. Preserve full AOT, zero-GC capability, actor isolation, stackless continuations and single/multithread parity. No private source export. Require exact-head executable conformance and independent review before merge. Current evidence: NOT_EXECUTED.

AI author: ChatGPT GPT-6.2 Sol.
