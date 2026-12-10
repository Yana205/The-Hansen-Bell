#!/bin/sh
# Builds dist/the-hansen-bell-itch.zip for itch.io (HTML5): index.html at the ZIP root, relative ./assets/ URLs.
# Ships only the game (no editor, tools, source images, docs).
set -e
cd "$(dirname "$0")/.."
OUT=dist/the-hansen-bell
rm -rf "$OUT" dist/the-hansen-bell-itch.zip
mkdir -p "$OUT/engine" "$OUT/data" "$OUT/assets"
cp index.html "$OUT/"
cp engine/engine.js engine/audio.js engine/data.js engine/config.js engine/style.css "$OUT/engine/"
cp data/game.json "$OUT/data/"
# only the assets the shipped game.json references (exact case)
grep -o '"assets/[^"]*"' "$OUT/data/game.json" | tr -d '"' | sort -u | while read -r f; do
  [ -f "$f" ] || { echo "MISSING ASSET: $f" >&2; exit 1; }
  cp "$f" "$OUT/assets/"
done
# no live backend in the jam build
grep -q "SUPABASE_URL: ''" "$OUT/engine/config.js" || { echo "config.js has a Supabase URL; clear it for the itch build" >&2; exit 1; }
(cd "$OUT" && zip -qr -X ../the-hansen-bell-itch.zip . -x '.*')
echo "built dist/the-hansen-bell-itch.zip ($(du -h dist/the-hansen-bell-itch.zip | cut -f1), $(find "$OUT" -type f | wc -l | tr -d ' ') files)"
