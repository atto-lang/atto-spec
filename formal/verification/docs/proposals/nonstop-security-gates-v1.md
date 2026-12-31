# Verification corrections

Normative proposed security gates; not implementation evidence.

Strengthen single-writer invariant across epochs: stale leader cannot commit after a newer fence is installed. Model joint membership, witness without data, dedup expiry, crash between durable commit and reply, and sink atomicity. Negative controls remove fencing, vote persistence, log freshness and durable quorum.

Acceptance: executable positive and negative controls, exact-head CI, no unsupported capability reported as pass.
