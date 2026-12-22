#!/bin/sh
set -eu
for id in 141 177 205 235 243; do
  idx=$((id - 141))
  x=$((idx % 10 * 120))
  y=$((idx / 10 * 120))
  cwebp -quiet -lossless -crop "$x" "$y" 120 120 dist/art/counters-2-front.webp -o "dist/art/a1/unit-$id.webp"
done
