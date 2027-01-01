# Complete cost inventory candidate

The restricted declared-CFG holding-work analyzer may be extended using a
cost row for each exact function/block with one positive cost per event and
one positive terminator cost. Charge the bounded acquisition tail and all
work through physical release; charge each intervening branch/jump and
memory/ownership event. Maximize at joins, use checked addition, reject
missing/duplicate/extra/zero rows and unsupported held effects. Do not
interpret a missing or unknown cost as free work. Distinct cost currencies
or incompatible target/toolchain cost models must not be combined.

The submitted cost table is not an independent proof. A trusted verifier
must bind the exact typed source and complete lowered effect/cost inventory
(including implicit cleanup, allocation, runtime and release operations)
to the exact artifact and target, and attest no unmodeled wait or effect.
Unverified calls, nested potentially blocking acquisitions, suspension,
and unbounded or unknown costs remain unsupported. No new language syntax,
production scheduler policy, timing/WCET claim, or guest parity is implied.
The model here is one weighted diamond with an eight-bit overflow boundary;
the SMT obligations address unsigned 64-bit checked arithmetic locally.
