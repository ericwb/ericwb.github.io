#!/bin/bash
# Builds dist/share-card.gif, the animated link preview for the home page:
# the share card (2.5s), then each game cover (1.2s), looping.
# Run from the repo root after rebuilding dist/share-card.jpg. Needs ffmpeg.
set -euo pipefail
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
covers=(atlantis/cover.png cosmic-ark/cover.png double-dragon/cover.png fishing-derby/cover.png
  assets/frogs-and-flies-cover.png japanese-n4/cover.png demolition-derby/cover.png mahjong/cover.png
  mahjongg-1998/cover.png moon-patrol/cover.png scorched-earth/cover.png seaquest/cover.png
  solitaire/cover.png sopwith/cover.png spy-hunter/cover.png zaxxon/cover.png)
cp dist/share-card.jpg "$tmp/f00.jpg"
{ echo "file '$tmp/f00.jpg'"; echo "duration 2.5"; } > "$tmp/list.txt"
i=0
for c in "${covers[@]}"; do
  i=$((i + 1)); n=$(printf %02d $i)
  ffmpeg -loglevel error -y -i "dist/$c" -vf "scale=1260:630,crop=1200:630" "$tmp/f$n.jpg"
  { echo "file '$tmp/f$n.jpg'"; echo "duration 1.2"; } >> "$tmp/list.txt"
done
echo "file '$tmp/f00.jpg'" >> "$tmp/list.txt"
ffmpeg -loglevel error -y -f concat -safe 0 -i "$tmp/list.txt" \
  -vf "scale=800:420:flags=lanczos,split[a][b];[a]palettegen=stats_mode=single:max_colors=256[p];[b][p]paletteuse=new=1:dither=bayer:bayer_scale=3" \
  -fps_mode vfr -loop 0 dist/share-card.gif
