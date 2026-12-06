#!/usr/bin/env bash
set -euo pipefail
mkdir -p docs
export REPO="$PWD"
xsetroot -solid '#101820'
ffmpeg -hide_banner -loglevel error -y -f x11grab -framerate 15 -video_size 1280x800 -i "$DISPLAY" -t 15 -c:v libx264 -pix_fmt yuv420p -movflags +faststart /tmp/DocValueGuard-demo.mp4 &
recording=$!
xterm -fa 'DejaVu Sans Mono' -fs 16 -geometry 84x25+35+40 -bg '#101820' -fg '#e6f0f4' -T 'DocValueGuard demonstration' -e bash "$REPO/scripts/demo_terminal.sh" &
terminal=$!
sleep 7
scrot -o docs/screenshot.png
wait "$terminal"
wait "$recording"
