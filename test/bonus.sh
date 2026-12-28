#!/usr/bin/env bash
# Bonus tests. The mandatory binary must reject bonus maps (doors and
# sprites are bonus-only elements). The bonus binary must render them: the
# minimap, a textured door and a see-through sprite, checked by pixel colour
# on a virtual display (needs Xvfb and ImageMagick; skipped if absent).
# Usage: test/bonus.sh [path/to/raycaster] [path/to/raycaster_bonus]
set -u
BIN="${1:-./raycaster}"
BONUS="${2:-./raycaster_bonus}"
pass=0
fail=0

ok() { printf '  \033[32mPASS\033[0m %-32s %s\n' "$1" "${2:-}"; pass=$((pass + 1)); }
ko() { printf '  \033[31mFAIL\033[0m %-32s %s\n' "$1" "$2"; fail=$((fail + 1)); }

echo "Mandatory binary rejects bonus maps"
for map in assets/maps/bonus.cub assets/maps/bonus_door.cub; do
	out=$(timeout 5 "$BIN" "$map" 2>&1 < /dev/null)
	code=$?
	if [ "$code" -ne 0 ] && printf '%s' "$out" | head -n1 | grep -q '^Error$'; then
		ok "$(basename "$map")" "$(printf '%s' "$out" | sed -n 2p)"
	else
		ko "$(basename "$map")" "expected Error, got exit $code: $out"
	fi
done

echo "Bonus binary still rejects invalid maps"
for map in assets/maps/invalid_*.cub; do
	out=$(timeout 5 "$BONUS" "$map" 2>&1 < /dev/null)
	code=$?
	if [ "$code" -ne 0 ] && [ "$code" -lt 124 ] \
		&& printf '%s' "$out" | head -n1 | grep -q '^Error$'; then
		ok "$(basename "$map")"
	else
		ko "$(basename "$map")" "expected Error, got exit $code"
	fi
done

# pixel <png> <x,y> -> "r,g,b"
pixel() {
	convert "$1" -format "%[fx:int(255*p{$2}.r)],%[fx:int(255*p{$2}.g)],%[fx:int(255*p{$2}.b)]" info:
}

# expect_pixel <png> <label> <x,y> <r,g,b>
expect_pixel() {
	local got
	got=$(pixel "$1" "$3")
	if [ "$got" = "$4" ]; then
		ok "$2" "($3) = $got"
	else
		ko "$2" "($3) expected $4, got $got"
	fi
}

echo "Bonus rendering (headless)"
if ! command -v Xvfb > /dev/null || ! command -v import > /dev/null; then
	echo "  skipped: needs Xvfb and ImageMagick (run 'make docker')"
else
	DISP=":$((RANDOM % 500 + 100))"
	SHOT=$(mktemp --suffix=.png)
	Xvfb "$DISP" -screen 0 1200x800x24 -nolisten tcp > /dev/null 2>&1 &
	XVFB=$!
	trap 'kill $XVFB 2> /dev/null; rm -f "$SHOT"' EXIT
	sleep 1
	DISPLAY="$DISP" "$BONUS" assets/maps/bonus_door.cub > /dev/null 2>&1 &
	app=$!
	sleep 1.5
	if kill -0 "$app" 2> /dev/null; then
		ok "bonus_door.cub" "draws and stays open"
		DISPLAY="$DISP" import -window root "$SHOT"
		expect_pixel "$SHOT" "minimap wall cell" "75,45" "221,221,221"
		expect_pixel "$SHOT" "door is textured" "525,450" "154,102,52"
		expect_pixel "$SHOT" "sprite drawn" "600,390" "255,246,200"
		magenta=$(convert "$SHOT" -fill black +opaque '#FF00FF' -fill white -opaque '#FF00FF' -format '%[fx:int(mean*w*h)]' info:)
		if [ "$magenta" -eq 0 ]; then
			ok "sprite key colour hidden" "0 magenta pixels"
		else
			ko "sprite key colour hidden" "$magenta magenta pixels on screen"
		fi
		kill "$app"
	else
		ko "bonus_door.cub" "exited early"
	fi
	wait "$app" 2> /dev/null
fi

echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
