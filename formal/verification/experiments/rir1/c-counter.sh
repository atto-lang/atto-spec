#!/bin/sh
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
compile() {
    "${CC:-cc}" -std=c11 -O2 -Wall -Wextra -Werror "$@"
}
compile "$1/experiments/rir2/emit.c" -o "$d/emit"
printf 'RIR2 64 02\na0001\nx0001\n' | "$d/emit" > "$d/kernel.c"
compile "$d/kernel.c" counter-trace.c -o "$d/run"
"$d/run" "$2"
