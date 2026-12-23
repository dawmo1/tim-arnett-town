# The boot intro

1. Clips: `SPOT=5501,455 node film.cjs shots/A.js film` (A and P 5501,455 (P at `SIZE=1600x900`), B 180,300, C 150,240, D 520,440, E 180,310).
2. Logo: `blender -b -P logo.py -- ultra.ttf pricedown.woff logo 0 112 20 1280` (Ultra from Google Fonts; about 8 s a frame).
3. `python3 join.py film logo pricedown.woff cut` (`ONLY=1` for a quick look), `bash sound.sh 9.2 sound.wav`.
4. `ffmpeg -framerate 30 -i cut/%04d.png -i sound.wav -c:v libx264 -crf 26 -preset slow -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 128k -shortest ../../intro/tatv.mp4`, and the same with `-c:v libvpx-vp9 -crf 42 -b:v 0 -cpu-used 3 -pix_fmt yuv420p -c:a libopus` (without the pix_fmt it is three times the size) for `tatv.webm`.

The hits in `logo.py` (HIT, TAGS) and `join.py` must match; the sounds in `sound.sh` follow the clip lengths in `join.py` (CUT).
