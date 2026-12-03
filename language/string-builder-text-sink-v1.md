# StringBuilder and text sink v1

Status: **candidate API; NOT_EXECUTED on every guest backend**. No new grammar or host-library permission. Complements [Unicode scalar indexing](collection-slice-spread-v1.md), [immediate channel probes](../spec/27-channel-immediate-probes.md), and the existing ByteRegion/ByteBuffer candidate in atto-common-source.

## Layering and surface

Use one owned, mutable StringBuilder in alloc.text, re-exported by std.text. A fixed-capacity builder over an exclusively borrowed byte region is the core.text counterpart; neither implicitly calls a host allocator. A core.text.TextSink interface abstracts synchronous text emission, not asynchronous channel writes. Names below are API signatures in pseudocode; precise Atto syntax follows the existing interface, receiver, effects and ownership rules.

| API | Meaning |
|---|---|
| StringBuilder.with_capacity(initial_bytes, max_bytes, allocator) | Checked explicit allocator and bounded growth; empty builder |
| FixedStringBuilder.from_buffer(exclusive region) | No heap allocation; fixed capacity; lifetime-bound |
| append(char), append(string), append(StringView) | Append scalar or immutable text using exclusive receiver; returns void or typed error |
| append_utf8(ByteBuffer, offset, count) | Borrow and strictly validate complete UTF-8 byte range, then append atomically |
| append_chars(bounded char sequence) | Preflight complete bounded input, no implicit unbounded materialization |
| append_line(string), append_line() | Append value and LF atomically; no OS newline conversion |
| reserve(additional_bytes) | Checked capacity increase; content unchanged |
| len(), byte_len(), capacity_bytes() | Scalar count, UTF-8 byte count, capacity in bytes |
| clear(), truncate(scalar_count) | Reset or truncate at scalar boundary; retain storage |
| view(), utf8_view() | Immutable borrowed StringView or byte view; no mutable raw text access |
| to_string() | Explicit independent immutable snapshot, with allocation/error contract |
| finish() | Consume builder into owned immutable string; reuse allocation only when layout/lifetime/allocator permit |
| finish_utf8() | Consume builder into owned byte region/buffer with logical length, never expose unused capacity |
| TextSink.append(char/string/StringView) | Synchronous, exclusive receiver, checked errors, no suspension; implemented by builders and formatter sinks |

A fixed builder cannot transfer borrowed storage into an escaping owned String. Its finish must either be unavailable or explicitly copy into a supplied allocator. Prefer explicit separate copy and consume paths; names not yet ratified. Formatting integers, booleans and other types uses existing core.fmt / explicit formatter contracts, not arbitrary implicit toString, host reflection or allocations. No implicit numeric coercions or normalization. No mandatory fluent mutable-reference returns.

## Invariants and errors

* Representation is valid UTF-8; char is a Unicode scalar (U+0000..U+10FFFF excluding surrogates). Preserve NUL, BOM, combining marks and noncharacters literally. String length counts scalars, not UTF-16 units, bytes, or graphemes.
* Reject malformed UTF-8 (overlong encodings, surrogate encodings, truncated sequences, stray continuations, out-of-range scalars). append_utf8 validates a complete range; an explicit incremental decoder handles split channel frames, bounded pending suffix (0–3 bytes), EOF error and transactional decoder state. Never silently replace or normalize. ByteBuffer remains arbitrary binary.
* Maintain 0 <= byte_len <= capacity <= max_bytes, and exact scalar count. Before writing validate ranges, input, scalar count and checked size arithmetic; reserve quota and storage before publishing. Validate range with offset <= length and count <= length-offset. Preflight bounded input and error precedence: range/type/encoding, then overflow/capacity, then allocation. A failed operation leaves bytes, logical lengths, ownership and capacity unchanged. No host malloc fallback. Growth policy is implementation-specific; amortized linear construction with bounded geometric growth is desirable.
* Mutations require an exclusive loan; no builder/view aliases overlap a mutation. Reject use after finish, escaped borrowed view, cross-actor borrowed storage, and unproven loans across suspension. No builder is implicitly Copy or Sendable. No implicit deep clone, hidden GC, or exposing stale unused bytes. For fixed storage, capacity exhaustion is a recoverable typed error. clear need not erase storage; a distinct explicit zeroization API can be specified later.
* Append operations are non-suspending; do not block scheduler carriers. Work scales with input; enforce tenant byte/CPU budgets and bound bulk work. Do not claim constant-time indexing or zero-copy for all backends.

## Channel and stream interop (std.text / std.io)

Channels of string accept owned immutable snapshots or finished values; channels of char transport individual scalar values; ByteBuffer channels transport owned binary chunks. Use existing typed writech/readch and move/loan contracts rather than new channel operators. For example (illustrative):
```atto
let mut b = StringBuilder.with_capacity(64, 4096, allocator);
b.append("Hello ");
b.append('🌍');
b.append_line("!");
const text = b.finish();
const outcome = try writech text_ch, take! text;
```
Accepted commits exactly once; Full(original) and Closed(original) return the same owned payload. No wait registration on immediate probes. For awaited writes, use existing suspension/future/cancellation semantics; do not retain mutable builder loan or borrowed view across a suspension without checked lifetime proof. A separate TextWriter/AsyncTextSink adapter may own an immutable pending chunk and cooperatively await byte-bounded backpressure; cancellation and partial writes expose committed progress, never imply atomic multi-chunk sends. Channel adapters are hosted std, not core or alloc. A bounded read adapter appends one string/char or validated decoded byte chunk at a time; failure retains/reports the unconsumed owned input, and EOF with incomplete UTF-8 is an error. No unbounded drain or blocking IO by default.

## Verification and rollout

1. Implement fixed-capacity storage and UTF-8 scalar validation, then allocator-backed growth and immutable ownership conversion.
2. Reconcile existing std.buffer ByteBuffer / alloc.ByteRegion and Java strict UTF-8 PR #1363; reuse existing checked range, ownership and UTF-8 operations, not duplicate production primitives.
3. Implement formatting, bounded incremental decoder, string/char/buffer channel adapters, and cancellation/close/backpressure tests.
4. Conformance: empty/ASCII/NUL/BOM/combining/astral/noncharacter inputs; all scalar widths and invalid byte classes; exact-fit/exhaustion, invalid range, checked overflow, allocation failure, overlapping views, use-after-finish, truncated EOF, split scalar at each byte boundary, rendezvous/full/closed and cancellation controls. Test byte and scalar counts, output byte identity, rollback and leak-free retirement.
5. Prove concatenation preserves valid UTF-8, checked capacity arithmetic, failure atomicity, exclusive ownership and exact-once channel disposition. Require real compiled guest positive and semantic-negative execution on Java, Rust, LLVM, Forge, Wasm, .NET, Cranelift and JS; native AOT and no-GC/allocator evidence independently. Host models are not compiler proof. Every guest profile remains NOT_EXECUTED until exact-head stepful receipts exist.
