# Define consistency and ownership across eight workspace libraries

Draft proposal · NOT_EXECUTED · No implementation or backend support claimed.

A workspace must remain readable offline after a crash, even if every search index disappears. This proposal extends the [library layering rules](core-alloc-std-libraries-v1.md) and preserves the [event-sourced actor contract](../architecture/event-sourced-actors-v1.md). All names are library proposals. No syntax or implicit actor persistence is introduced.

## What survives a restart

| Unit | Responsibility | Authority |
| --- | --- | --- |
| `std.vault` | Persistent workspace with stable object IDs | Committed manifest and versioned objects |
| `std.blob` | Content-addressed immutable bytes | Verified payload under a scoped reference |
| `std.snapshot` | Versioned restore point | Pinned manifest, schema and optional stream positions |
| `std.eventlog` | Durable domain history | Ordered events within one stream |
| `std.sync` | Distributed synchronization | Explicit peer progress and conflict records |
| `std.graph` | Typed edges and traversal | Authored edges persist with their source |
| `std.index` | Incremental projection | Disposable generation with source revision |
| `std.search` | Full-text and semantic retrieval | Authorized results from a named generation |

## One edit, two readers

At revision 7 a note links to object B. The writer stages new bytes and an edge to C, then compares the manifest head with 7. Only a successful durable publication exposes revision 8. An interrupted publication leaves a complete old or new view. A lost reply requires looking up the operation ID before retry. Unreferenced staged data can be reclaimed after outstanding pins expire.

A reader pinned to 7 continues to see B, subject to current permissions. A search for revision 8 against an index at 7 returns an explicit lag result. A caller that permits stale reads receives the actual revision. Rebuild from 8 must yield C. No query may use a historical grant to disclose a revoked target.

## Boundaries

A workspace commit alone creates no domain event. An event-sourced application appends first and projects committed events into a vault with an atomic projection cursor. Require idempotent recovery across stores. A snapshot accelerates replay only when its stream identity and position validate. Peer replication never takes over a live actor lease.

Use bounded, cancellable I/O and owned results across suspension. Require sealed AOT codecs, explicit resource release and equivalent observable outcomes in both guest scheduling modes. Audit existing unit registries before stabilizing names, especially the distributed operations under `std.sync`. Keep existing concurrency APIs compatible.

## Review decision

Should strict reads return lag immediately or wait up to a supplied deadline? Start with an immediate typed result so an actor can decide when to retry.
