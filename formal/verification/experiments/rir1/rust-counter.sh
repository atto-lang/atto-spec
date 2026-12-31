#!/bin/sh
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
cp counter-trace.rs "$1/src/actor_arena.rs" "$d/"
mkdir "$d/actor_arena"
cp "$1/src/actor_arena/upgrade_v1.rs" "$1/src/actor_arena/transfer.rs" "$d/actor_arena/"
rustc --edition=2021 -O -Dwarnings "$d/counter-trace.rs" -o "$d/trace"
"$d/trace" "$2"
