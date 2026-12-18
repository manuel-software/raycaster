#!/usr/bin/env bash
# Map validation tests. Every invalid map must be rejected with "Error"
# before a window is opened, so this part runs without a display. Then each
# valid map must open and keep running on a virtual display (needs Xvfb;
# skipped if absent, e.g. run `make docker`).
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

echo "Rendering valid maps (headless)"
if ! command -v Xvfb > /dev/null; then
	echo "  skipped: Xvfb not installed (run 'make docker')"
else
	DISP=":$((RANDOM % 500 + 100))"
	Xvfb "$DISP" -screen 0 1200x800x24 -nolisten tcp > /dev/null 2>&1 &
	XVFB=$!
	trap 'kill $XVFB 2> /dev/null' EXIT
	sleep 1
	for map in assets/maps/example.cub assets/maps/cube.cub assets/maps/obvious_walls.cub; do
		DISPLAY="$DISP" "$BIN" "$map" > /dev/null 2>&1 &
		app=$!
		sleep 1.5
		if kill -0 "$app" 2> /dev/null; then
			printf '  \033[32mPASS\033[0m %-32s draws and stays open\n' "$(basename "$map")"
			pass=$((pass + 1))
			kill "$app"
		else
			printf '  \033[31mFAIL\033[0m %-32s exited early\n' "$(basename "$map")"
			fail=$((fail + 1))
		fi
		wait "$app" 2> /dev/null
	done
fi

echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
