#!/bin/bash
# Builds every road vehicle from assets/src/cars*.py and writes the files the game loads (assets/models/cars.glb and
# assets/models/cars/<key>.glb: src/carfiles.js, tools/split-cars.mjs). About 15 minutes; one Blender at a time.
#   tools/build-cars.sh            everything
#   tools/build-cars.sh <folder>   keeps the raw exports there; sets already in it aren't built again (delete one to redo it)
set -e
cd "$(dirname "$0")/.."
B=${BLENDER:-/opt/blender-dl/blender-5.2.5-linux-x64/blender}; D=${1:-$(mktemp -d)}; mkdir -p "$D"
for f in cars cars2 cars3 cars4; do
  [ -f "$D/$f.glb" ] && continue
  TAT_ROOT="$PWD/" TAT_OUT="$D/" "$B" -b -P "assets/src/$f.py" | grep -v '^$' | tail -2
  node --max-old-space-size=1536 tools/fix-zfight.mjs "$D/$f.glb"
done
node --max-old-space-size=1536 tools/split-cars.mjs "$D"
node tools/gz-glb.mjs
