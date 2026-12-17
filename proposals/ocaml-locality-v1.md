# Candidate locality and representation contracts

Non-normative; tracks #911 and #903. Reconcile language/ownership-vocabulary-v1.md and spec/27-inferred-lifetimes.md.

Separate lifetime, aliasing, mutability, actor confinement, pinning and consumption. Locality does not imply stack placement; stack promotion requires proof of nonescape and valid cleanup. Analyze return, closure capture, actor message, suspension, FFI and exceptional exit. Uniqueness-based reuse requires absence of observable aliases and outstanding loans. Linear resources discharge exactly once; affine resources consume at most once, with defined cleanup. Layout contracts record size, alignment, tags, offsets, ABI and pointer provenance. Allocation effects must include transitive calls and runtime helpers; zero-GC does not imply zero allocation.

Semantic negative cases: local reference escapes in a message; pinned value relocated; borrowed storage reused; cleanup omitted on cancellation. Positive cases: nonescaping scalar promotion; unique buffer reuse with equivalent observable behavior.

Open decisions: profile guarantees, ABI stability, region inference and diagnostics. No syntax or implementation changes; NOT_EXECUTED.