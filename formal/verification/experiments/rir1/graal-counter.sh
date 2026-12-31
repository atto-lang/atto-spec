#!/bin/sh
# Require GraalVM native-image on PATH. No JVM fallback or compiler on image classpath.
set -eu
root=$1
dest=$2
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
mkdir "$d/emit" "$d/classes"
javac_main() {
  java -m jdk.compiler/com.sun.tools.javac.Main "$@"
}
javac_main -d "$d/emit" "$root/experiments/rir2/Rir2Emitter.java"
printf 'RIR2 64 02\na0001\nx0001\n' | java -cp "$d/emit" Rir2Emitter > "$d/Rir2.java"
javac_main -d "$d/classes" "$d/Rir2.java" CounterTrace.java
(cd "$d" && native-image -J-Xmx2300m --parallelism=2 -Ob --no-fallback -cp classes CounterTrace counter)
"$d/counter" "$dest"
