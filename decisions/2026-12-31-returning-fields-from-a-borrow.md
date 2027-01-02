# Decision 2026-12-31: returning a field through a borrowed receiver

**Status:** Accepted by the language owner on 2026-12-31. Support is recorded
per backend below.

## Rule

`self` and ordinary parameters are borrowed. What `return self.field` gives the
caller depends on the field's type and on the declared return type.

- **`string` and the scalars** (`int`, `bool`, `double`, `char` and the other
  numeric types) are values. A plain `return self.name` gives the caller its own
  value. The field stays as it was, the borrow ends, and no operator is needed.
  `copy! self.name` means the same and stays legal.
- **Values that can change**, such as class instances, arrays and the mutable
  collections, cannot be returned this way. The return would take the value from
  an object the callable only borrowed, or make a second owner. It is a compile
  error.

```atto
define class Person as
  pub val string name;
  val Address address;

  pub get_name(): string { return self.name; }                // valid
  pub get_address(): Borrow<Address> { return self.address; } // valid: a loan
  pub copy_address(): Address { return copy! self.address; }  // valid if Address can be copied
  // pub take_address(): Address { return self.address; }     // INVALID
end
```

A returned loan is always visible in the signature as `Borrow<T>`
([borrowed results](../language/implicit-argument-borrow-v1.md#lifetime-inference-and-borrowed-results)).
A plain return never becomes a loan silently.

The same rule covers every other use that needs an owned value: binding
`val s = self.name`, passing `self.name` to a parameter, or storing it in
another object.

## Why

A string is an immutable value, and whether two strings share storage must not
be visible ([equality](2026-12-31-equality.md)). Two holders of one string can
never see each other, so requiring `copy!` would protect nothing. The
[copy contract](../language/copyable-ownership-v1.md) already says that a return
duplicates Copy values, and that copying an immutable string reuses its storage.
Two owners of a value that can change would see each other's writes.

## Details

- Actors keep their own rule: state is read through `self.handle_state(...)`,
  which may return a string or a scalar.
- `take! self.name` through a borrow stays an error. Taking would empty a field
  the callable does not own.
- Types not named above keep their existing rules. A generic `T` is not assumed
  to be a value.

## Conformance obligations

- Accept a plain `return self.field` for a string and for each scalar type. Call
  the method twice and read the field afterwards.
- Accept the same read through a borrowed parameter, and as a binding and an
  argument.
- Reject it for a class instance and for an array, before any output is written.
- Reject `take! self.name` through a borrow.

`fixtures/declaration-scope-v1/generic-bare-members.atto` in
atto-platform-conformance already returns a string, an int and a bool this way.

## Support

| Backend | State |
| --- | --- |
| LLVM | Compiles the plain string return, and rejects a class instance. Does not parse `Borrow<T>` as a return type yet |
| Java | Follows the rule, with tests, in [atto-source.java#3982](https://github.com/atto-lang/atto-source.java/pull/3982): plain string and scalar returns compile and run, class instances and arrays are refused, and `take!` cannot empty the field |
| Graal, Cranelift, Rust, .NET, Wasm, JavaScript | Not checked |
