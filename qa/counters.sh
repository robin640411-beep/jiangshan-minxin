#!/bin/sh
set -eu
for n in 1 2 3; do
 for face in front back; do
  cwebp -quiet -q 89 -crop 295 431 1890 2646 -resize 1200 1680 "../print/counter_sheets_300dpi/sheet_"$n"_"$face".png" -o "dist/art/counters-"$n"-$face.webp"
 done
done
