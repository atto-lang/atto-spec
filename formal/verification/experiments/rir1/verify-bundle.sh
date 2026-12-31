#!/bin/sh
# Offline verification. The caller selects the expected profile and IR.
# Supply a trusted, immutable directory of independently built checkers.
set -eu
[ "$#" = 4 ] || exit 2
unset CDPATH
set +f
profile=$1
expected=$2
bundle=$3
tools=$4
export LC_ALL=C
[ -f "$expected" ] && [ -d "$bundle" ] && [ -d "$tools" ] || exit 2
[ ! -L "$bundle" ] && [ -r "$bundle" ] && [ -x "$bundle" ] || exit 1
case "$profile" in
  rir1) names='step.c step.inv step.mjs step.wasm' ;;
  rir1-aarch64|rir1-rv64) names="step.c step.inv step.mjs step.wasm step.${profile#rir1-}" ;;
  rir1-x86) names='step.c step.inv step.mjs step.wasm step.x86' ;;
  rir2) names='step.inv step.mjs' ;;
  *) exit 2 ;;
esac
# Only regular files with exact basenames, no symlinks or hidden supplements.
for path in "$bundle"/* "$bundle"/.[!.]* "$bundle"/..?*; do
  [ ! -L "$path" ] || exit 1
  [ -e "$path" ] || continue
  [ -f "$path" ] || exit 1
  allowed=no; for name in $names; do if [ "${path##*/}" = "$name" ]; then allowed=yes; fi; done
  [ "$allowed" = yes ] || exit 1
done
for name in $names; do [ -f "$bundle/$name" ] || exit 1; done
if [ "$profile" = rir2 ]; then
  "$tools/check-rir2" "$expected" "$bundle/step.inv" "$bundle/step.mjs"
else
  "$tools/check" "$expected" "$bundle/step.inv" "$bundle/step.c" "$bundle/step.mjs"
  "$tools/check-wasm" "$expected" "$bundle/step.wasm"
  if [ "$profile" = rir1-aarch64 ] || [ "$profile" = rir1-rv64 ]; then
    arch=${profile#rir1-}
    "$tools/check-risc" "$arch" "$expected" "$bundle/step.$arch" >/dev/null
  elif [ "$profile" = rir1-x86 ]; then
    "$tools/check-x86" "$expected" "$bundle/step.x86" >/dev/null
  fi
fi
printf 'verified %s\n' "$profile"
