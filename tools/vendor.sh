#!/usr/bin/env bash
# Rebuilds web/vendor/three.js (one ES module) and copies the display fonts.
# Only needed to update them; the results are committed so that building the
# game needs nothing but Go.
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules ] || npm install --no-fund --no-audit
out=../web/vendor
mkdir -p "$out" ../web/fonts
npx esbuild ./three-entry.js --bundle --minify --format=esm --legal-comments=eof --outfile="$out/three.js"
cp node_modules/three/LICENSE "$out/LICENSE-three.txt"
f=node_modules/@fontsource
cp $f/shippori-mincho/files/shippori-mincho-latin-{500,700}-normal.woff2 $f/yuji-boku/files/yuji-boku-latin-400-normal.woff2 ../web/fonts/
cp $f/shippori-mincho/LICENSE ../web/fonts/OFL-ShipporiMincho.txt
cp $f/yuji-boku/LICENSE ../web/fonts/OFL-YujiBoku.txt
