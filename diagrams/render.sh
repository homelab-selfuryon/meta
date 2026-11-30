#!/usr/bin/env bash
# Renders diagrams/src/<name>.html to diagrams/<name>-light.png and <name>-dark.png.
# Usage: diagrams/render.sh [name...]   (all diagrams without arguments)
# Needs Chrome or Chromium (CHROME=<path> to pick one) and ImageMagick; fonts come from Google Fonts.
set -euo pipefail
cd "$(dirname "$0")"
chrome=${CHROME:-$(command -v chromium || command -v google-chrome || command -v google-chrome-stable || true)}
[ -n "$chrome" ] || { echo "Chrome or Chromium not found; set CHROME" >&2; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
for src in src/*.html; do
  name=$(basename "$src" .html)
  if [ $# -gt 0 ] && [[ " $* " != *" $name "* ]]; then continue; fi
  width=$(grep -o 'data-width="[0-9]*"' "$src" | grep -o '[0-9]*' || echo 960)
  for theme in light dark; do
    "$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
      --default-background-color=00000000 --virtual-time-budget=8000 --window-size="$width,2000" \
      --screenshot="$tmp/$name.png" "file://$PWD/$src?theme=$theme" >/dev/null 2>&1
    magick "$tmp/$name.png" -trim +repage -bordercolor none -border 8 -strip "$name-$theme.png"
  done
  echo "$name"
done
