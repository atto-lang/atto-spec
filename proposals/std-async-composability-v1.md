# std.async composability v1

Status: draft target; NOT_EXECUTED. No new grammar or existing support claimed. Reconcile with canonical await/with, callable types, actor scheduling and effects before normative adoption.

## API inventory
Public fnc/mtd identifiers snake_case; types UpperCamelCase. Reuse Future, TaskFuture, ActorFuture, Channel and Stream rather than duplicate types. Future: all, all_settled, any, race, map, flat_map, on_complete, from_callback. Orchestration: parallel, parallel_limit, map_limit, each_limit, filter_limit, retry, timeout. AsyncQueue: submit, try_submit, drain, pause, resume, close, shutdown. Rx: map, filter, flat_map, concat_map, switch_map, merge, zip, combine_latest, buffer, window, debounce, throttle, subscribe. No waterfall or series; native sequential control flow suffices.

## Semantics
Future.all aggregates existing handles; parallel_limit/map_limit admit deferred operations with at most N active jobs; reject N <= 0. Preserve input order for ordered maps. Specify fail-fast versus all-settled, cancellation of owned children only, deadline inheritance and cleanup before scope exit. Optional typed completion callbacks observe the same operation, never start a second operation; terminal state linearizes once; registration before/after completion delivers once per accepted registration. No duplication of linear results: callbacks and await require explicit ownership-safe observation or transfer. Foreign callback adapters tolerate duplicate/late callbacks without double completion; unregister or fence on cancellation. Never invoke user code under internal locks. Actor callbacks execute in authorized actor context; no cross-actor borrowed captures.

Queues distinguish pending capacity from active concurrency; admission is bounded; drain means pending and active both zero; close rejects new admission; shutdown policy explicit. Streams distinguish cold/hot, single/multiple subscribers, demand and bounded overflow; no implicit unbounded buffering. Subscription cleanup and error/termination propagation are deterministic. Shared scheduler contracts support single/multi-thread modes, explicit suspension effects, zero-GC-capable AOT; fusion only if observable ordering/effects preserved.

## Acceptance
Canonical positive/negative guests, exact-head execution across Tier-1, race/cancellation stress, allocation accounting, formal terminal-state and queue bounds proofs. Related #905 #906; atto-platform-conformance#2327; atto-formal-verification#125.
