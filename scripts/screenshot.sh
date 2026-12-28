#!/usr/bin/env bash
# Render a map headless (Xvfb) and save a PNG, or a short walk-through GIF.
# Usage: scripts/screenshot.sh <raycaster> <map.cub> <out.png|out.gif>
# Needs: Xvfb, ImageMagick (import). GIF also needs xdotool and ffmpeg.
set -euo pipefail
BIN="$1"; MAP="$2"; OUT="$3"
DISPLAY_NUM=":$((RANDOM % 500 + 100))"
TMP=$(mktemp -d)

Xvfb "$DISPLAY_NUM" -screen 0 1200x800x24 > /dev/null 2>&1 &
XVFB=$!
cleanup() { kill "${GAME:-}" "$XVFB" 2> /dev/null || true; rm -r "$TMP"; }
trap cleanup EXIT
export DISPLAY="$DISPLAY_NUM"
sleep 1

"$BIN" "$MAP" &
GAME=$!
sleep 1
kill -0 "$GAME"   # fail loudly if the game crashed on start

mkdir -p "$(dirname "$OUT")"
case "$OUT" in
	*.gif)
		WIN=$(xdotool search --sync --name 'raycaster')
		# A short scripted walk: forward, look around, strafe, back.
		KEYS="w w w w w w w w Right Right Right Right Right Right Left Left Left Left \
Left Left Left Left Left Left Left Left a a a a d d d d d d d d s s s s s s"
		i=0
		for k in $KEYS; do
			xdotool key --window "$WIN" "$k" 2> /dev/null
			sleep 0.05
			import -window root "$TMP/$(printf '%04d' $i).png"
			i=$((i + 1))
		done
		ffmpeg -loglevel error -y -framerate 12 -i "$TMP/%04d.png" \
			-vf "scale=480:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" \
			"$OUT"
		;;
	*)
		import -window root "$OUT"
		;;
esac
echo "Saved $OUT"
