# Durable actor object storage contracts

Proposed, not implemented. Provider-neutral S3, R2, GCS, Azure Blob and local filesystem adapters. Serialize typed logical state at compiler-verified safe points, never raw heap pointers, stacks, sockets or credentials. Persist actor ID, schema/code version, mailbox cursor, dedupe/outbox state, ownership epoch, checksums and immutable chunk references. External capabilities require explicit rebind or rejection. SQLite may provide local transactions and metadata; snapshot via consistent backup or committed WAL protocol, not arbitrary file copying.

Commit protocol: upload immutable content-addressed chunks, verify integrity, then publish a manifest through an authoritative fenced compare-and-swap. Acknowledge remote durability only after successful publication. Conditional writes alone do not fence external effects; enforce ownership epochs at all authoritative sinks. S3/R2 ETag and GCS generation preconditions require adapter qualification. Restore validates schema, hashes, authorization and ownership before activation. Fork shares immutable chunks but has new identity and independent writable state. Reclaim orphan chunks only after retention and reachability checks. Encrypt data, isolate tenant namespaces, use scoped credentials, test key rotation and deletion. No tracing GC or interpreter; storage reclamation is distinct from heap reclamation.

References: https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html ; https://developers.cloudflare.com/r2/api/s3/conditional-operations/ ; https://cloud.google.com/storage/docs/request-preconditions

Acceptance: crash at each publication boundary; lost acknowledgments; stale writers; concurrent activation; corrupt/missing chunks; cache loss; provider outage; schema migration; fork isolation; cross-backend canonical serialization; single/multithreaded guests. Measure local vs remote commit latency, bytes transferred, restore time and RPO/RTO.

Repository responsibility: Model publication, ownership, crash recovery and reachability; prove no acknowledged state loss under declared assumptions.
## Executable publication model

Run `python3 verification/durable_publication.py`. The two-writer model checks
all reachable states under one ownership handoff. Publication compares both
epoch and base manifest in a single atomic step. Uploads are pinned until
publication, abort or crash. Lost replies can be resolved from committed
operation IDs. The model requires every committed operation to remain in
history, every acknowledged operation to be committed, and every committed
chunk to remain reachable. Removing fencing, conditional publication, upload
pins or acknowledgment ordering must each produce a counterexample.

The manifest represents a growing operation history. This abstraction assumes
durable immutable writes and an atomic authority. It excludes compaction,
multi-object provider semantics, fork retention, external effects and progress.
