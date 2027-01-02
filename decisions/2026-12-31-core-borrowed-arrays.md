# Decision 2026-12-31 — `core` may borrow arrays

**Status:** Normative from 2026-12-31. The language owner approved the rule. The
details were chosen to complete it, and the owner can change them.

## Rule

A function in `core` may take an array that its caller lends to it. `core` still
allocates nothing.

```atto
// core: reads the caller's array
define pub module array_ops as
  pub fnc sum(Array<int> values): int {
    let int total = 0;
    for (let int i = 0; i < values.size; set i <- i + 1) { set total <- total + values[i]; }
    return total;
  }
end
```

This lets units that only read or write a caller's array, such as searching,
comparing and sorting, run on targets without a heap and in actor-free compilers.

## Details

- The parameter borrows the array. A `mut Array<int> values` parameter may also
  change the elements, and the caller lends with `f(borrow! values)`
  ([decision](2026-12-31-ownership-operators-call-site-only.md)).
- In `core`, an array cannot be created, resized, returned, stored in a field or
  taken over from the caller. Those need `alloc`.
- The rule is for `Array`. `List`, `Map`, `Set`, `String`, `Box` and `Arc` stay out
  of `core`.
- The caller owns the storage. On a target without a heap it is a fixed array in a
  frame or a static area, and in other programs usually an array from `alloc`.

## Conformance obligations

- Accept a `core` unit that reads a borrowed array, and one that writes elements
  through a `mut` parameter. Run both on a target without an allocator.
- Reject a `core` unit that creates, returns, stores or takes ownership of an array.

Host-only models are not guest evidence.
