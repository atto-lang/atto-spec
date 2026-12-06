# Durability semantics

Normative proposed security gates; not implementation evidence.

Acknowledge only after the configured durable quorum commits; distinguish accepted, committed and unknown outcome. Actor references include namespace and incarnation; never reuse incarnation after deletion. Define crash-stop/recovery model, exclude Byzantine faults, and specify RPO/RTO separately.

Acceptance: executable positive and negative controls, exact-head CI, no unsupported capability reported as pass.
