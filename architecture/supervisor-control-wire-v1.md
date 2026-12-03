# Typed supervisor CONTROL MessagePack candidate v1

Status: PROPOSED / HOST_REFERENCE_ONLY. New opt-in candidate profile, not an existing ABI or permission to deploy it. No guest syntax or runtime behavior changes. Reconcile existing DATA v2 and authenticated IPC before registering a new wire ID.

## Audit findings and scope

The existing [DATA selection](actor-data-codec-selection-v1.md) and [policy](actor-data-codec-policy-v1.md) deliberately exclude CONTROL from user codec selection. [Runtime control loop](../language/runtime-control-loop-v1.md) requires reserved supervisor CONTROL after terminal cleanup and distinguishes in-memory delivery from IPC. [Atto Theater](atto-theater-v1.md) puts authority in Runtime, policy in Director. Java #775 separates DATA and nested supervisor CONTROL and rejects guest codec authority annotations; #1830/#1831 stage DATA decode/fence and authenticated IPC integration. These are related implementation drafts, not proof of a shared CONTROL wire ABI. Code search returned no matches for SupervisorNotice; main runtime codec implementations have not been exhaustively inspected. Do not assume legacy CONTROL currently uses MessagePack.

## Typed contract and configuration

Use a sealed runtime-created terminal Failure notice (not an application message or user-constructible Error class). Fields: child incarnation, immediate supervising incarnation, event sequence, terminal reason. Logical IDs are data, never ActorRef capabilities. Failure reason is a closed enum; all variants have identical terminal semantics (uncaught throw/raise escalated to panic, never a new guest catch path). A typed, bounded detached diagnostics projection may be separately delivered; not required for terminal settlement. Supervisor-facing guest callbacks receive a runtime-issued value only through the authorized handler; no actor receives its own panic. Never encode native pointers, arbitrary objects, live Error instances, closures, heap references or capabilities.

Ordinary supervisor-child application messages remain typed DATA under existing codec selection. In-process CONTROL may use a fixed native record; cross-process CONTROL uses only an independently reviewed and explicitly pinned profile. Proposed trusted launch/endpoint policy fields (metadata, not .atto syntax):
- control_profile = native_local or msgpack_terminal_v1 (candidate; unavailable targets reject)
- diagnostic_detail = none, code_only, redacted_message, or bounded_trace; default code_only. The latter two require separately verified projection, byte/work cap and redaction; no raw trace, secret or guest heap access on failure path.
- max_control_frame_bytes: pinned profile ceiling at most 67 bytes for this record, default 67. A lower cap is invalid for this profile because mandatory terminal delivery must always fit. Reserve capacity for the worst case before child admission.
- profile/version/schema binding is immutable per authenticated session; application ceilings can be narrowed only if mandatory delivery remains possible. No fallback, sniffing, dynamic codec plugins, arbitrary guest encoder or disabling terminal notice. Changing profile needs trusted re-registration and generation/epoch fence; old in-flight receipts remain accounted.

## Candidate byte layout

Exactly one MessagePack fixarray of eight elements (0x98). No maps, strings, ext, nil, signed markers, floats, nested arrays or trailing bytes. Every integer is unsigned, shortest MessagePack representation, exact u64 (positive fixint, uint8/16/32/64, big endian); version, kind and reason have small fixint values. Both IDs are bin8 0xc4 0x10 followed by 16 opaque nonzero bytes (at least one byte nonzero). No endian interpretation of IDs. Field order:
1. version = 1
2. kind = 1 (terminal failure)
3. child logical ID (16 bytes)
4. child generation (1..2^64-1)
5. immediate supervisor logical ID (16 bytes)
6. supervisor generation (1..2^64-1)
7. event sequence (1..2^64-1, unique per child incarnation, never wrap)
8. reason = 1 explicit panic, 2 escalated raise, 3 escalated throw, 4 safe runtime-fatal notice. Unknown values reject. Do not infer runtime classification until mapped against existing failure contract. Child and parent logical ID must differ.

43..67 bytes exactly; no compression. Only candidate inner payload, not network framing or authentication. No existing wire tags are reallocated. STOP, restart, ACK, WAKE and escalation/reassignment transport are outside this profile; define their distinct direction-specific schemas and authority separately after auditing existing protocols. An escalated/reassigned notice needs a separately authorized binding; never rewrite immutable origin as if it were a new failure.

## Admission, lifecycle and pressure

Authenticate transport and peer/session, bind lane, direction, selected profile, tenant, full envelope and payload to integrity protection. Reject DATA->CONTROL confusion even for byte-identical payload. Before decoding: cap frame length, reserve temporary decode/work credits and pre-reserved terminal slot; runtime-issued origin/parent relationship must be verified from authoritative registry and current generations, not supplied by guest. Strict decode returns data only or a typed bounded rejection. Under supervisor failure fence, validate exact origin child, immediate parent, epochs and terminal receipt identity; atomically claim/deduplicate and publish once after terminal cleanup. Old generation/session/replays never trigger a second restart. A real authorized reparenting path must preserve escrow and notice identity. No session or identity check may rely on byte parsing alone.

Invalid/oversize/unauthorized frames reject without mutation or guest callback. Full DATA cannot consume reserved CONTROL. No silent drop of mandatory terminal notices: reserve before admission, and on transport/supervisor failure retain bounded trusted escrow or escalate according to existing supervision rules; no retry storm or heap pin. No premature credit refund during active decode; settle each receipt and physical buffer once. Do not execute supervisor callbacks on child's carrier. Do not use diagnostic projection failure as reason to suppress terminal notice. No new persistence or exactly-once remote delivery guarantee.

## Audit and rollout gates

Existing DATA compatibility unchanged. Reconcile Java #613/#775/#1830/#1831, LLVM #433, Forge #118, conformance #246/#41 and spec #228/#281 before implementation; no duplicate runtime authority mechanisms. Verify main and related draft runtime paths, exact existing bytes, migration IDs, allocation caps, trusted ingress and actual failure emission. The companion standalone reference exercises shape, canonical bytes and rejection, NOT authentication, allocation-free runtime, lifecycle, scheduling, compiler lowering or guest execution. Require independent native/Java/Wasm/.NET/Forge/Cranelift/Rust/JS/HDL target evidence as applicable, exact source head and real stepful CI; unsupported profiles explicitly reject. Add cross-backend golden bytes and fuzz, all truncations, unknown tags, max integers, peer spoof, DATA injection, stale generation, replay, parent death, reservation saturation, cancellation, hot upgrade, nested supervisor and actual guest panic tests. Keep proposed until wire ID and authority contract are reviewed.
