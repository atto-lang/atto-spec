# Direct RIR2 trace drivers

Run from experiments/rir1. Supply absolute checkout paths and new output names.
Use a C11 compiler, Java 21 with jdk.compiler, GraalVM 25 native-image on PATH
and the .NET 10 SDK for the corresponding commands. Keep trace outputs in a
fresh directory. Always check driver exit status before comparing files.

```sh
set -eu
out=$(mktemp -d)
sh c-counter.sh "$c" "$out/c.trace"
sh java-counter.sh "$java" "$out/java.trace"
sh net-counter.sh "$net" "$out/net.trace"
sh net-native-counter.sh "$net" "$out/net-native.trace"
sh graal-counter.sh "$java" "$out/java-native.trace"
test "$(wc -c < "$out/c.trace")" -eq 16000000
for lane in java net net-native java-native; do
  cmp "$out/c.trace" "$out/$lane.trace"
done
```

Each emitter reads the exact 64-bit, two-slot RIR2 program in counter-traces.md.
The C driver requires atto-source.c experiments/rir2/emit.c. It checks that the
message is preserved and writes every state explicitly in little-endian order.
The GraalVM driver excludes the Java emitter classes and disables JVM fallback.
These are direct transition tests. They do not exercise a guest parser, mailbox,
or scheduler. The .NET native driver requires Linux x64, Clang and Native AOT packs. See mailbox-counter.sh for mailbox coverage.
