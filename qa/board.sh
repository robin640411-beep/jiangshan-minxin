#!/bin/sh
# Keep the print master's native coordinates. The overview remains visible during tile loading.
set -eu
set -- ../map/*_A1*300DPI.jpg
test "$#" -eq 1
src=$1
mkdir -p dist/art/a1
cwebp -quiet -q 82 -resize 2400 0 "$src" -o dist/art/a1/overview.webp
for x in 0 1024 2048 3072 4096 5120 6144 7168 8192 9216; do
  w=1024; if [ "$x" -eq 9216 ]; then w=717; fi
  for y in 0 1024 2048 3072 4096 5120 6144; do
    h=1024; if [ "$y" -eq 6144 ]; then h=872; fi
    cwebp -quiet -q 92 -sharp_yuv -crop "$x" "$y" "$w" "$h" "$src" -o "dist/art/a1/$x-$y.webp"
  done
done
