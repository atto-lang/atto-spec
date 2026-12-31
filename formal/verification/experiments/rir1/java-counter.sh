#!/bin/sh
set -eu
root=$1
dest=$2
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
compile() {
  java -m jdk.compiler/com.sun.tools.javac.Main -source 21 -target 21 -Xlint:all -Werror -d "$d" "$@"
}
compile "$root/experiments/rir2/Rir2Emitter.java"
printf 'RIR2 64 02\na0001\nx0001\n' | java -cp "$d" Rir2Emitter > "$d/Rir2.java"
compile "$d/Rir2.java" CounterTrace.java
java -cp "$d" CounterTrace "$dest"
