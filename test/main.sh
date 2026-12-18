#!/usr/bin/env bash
# Map validation tests. Every invalid map must be rejected with "Error"
# before a window is opened, so this runs without a display.
# Usage: test/main.sh [path/to/cub3D]
set -u
BIN="${1:-./cub3D}"
pass=0
fail=0

expect_error() {
	local name="$1"; shift
	local out
	out=$(timeout 5 "$BIN" "$@" 2>&1 < /dev/null)
	if printf '%s' "$out" | head -n1 | grep -q '^Error$'; then
		printf '  \033[32mPASS\033[0m %-32s %s\n' "$name" "$(printf '%s' "$out" | sed -n 2p)"
		pass=$((pass + 1))
	else
		printf '  \033[31mFAIL\033[0m %-32s expected "Error", got: %s\n' "$name" "$out"
		fail=$((fail + 1))
	fi
}

echo "Argument errors"
expect_error "no arguments"
expect_error "too many arguments" a.cub b.cub
expect_error "missing file" assets/maps/does_not_exist.cub
expect_error "wrong extension" Makefile

echo "Invalid maps"
for map in assets/maps/invalid_*.cub; do
	expect_error "$(basename "$map")" "$map"
done

echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
