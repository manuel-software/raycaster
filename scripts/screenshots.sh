#!/usr/bin/env bash
# Render the images used by the README and docs, headless, with mlx-shot.
# mlx-shot ships in ghcr.io/manuel-software/minilibx; elsewhere run `make docker-shots`.
# Usage: scripts/screenshots.sh ./raycaster assets/maps/example.cub docs/assets
set -euo pipefail
BIN="$1"
MAP="$2"
OUT="${3:-docs/assets}"
command -v mlx-shot > /dev/null || { echo "mlx-shot not found: run 'make docker-shots'" >&2; exit 1; }
mkdir -p "$OUT"

mlx-shot "$OUT/screenshot.png" -- "$BIN" "$MAP"

# A short scripted walk: forward, look around, strafe, back.
KEYS="w w w w w w w w Right Right Right Right Right Right Left Left Left Left \
Left Left Left Left Left Left Left Left a a a a d d d d d d d d s s s s s s"
mlx-shot -n raycaster -k "$KEYS" "$OUT/demo.gif" -- "$BIN" "$MAP"
