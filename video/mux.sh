#!/bin/zsh
# mux.sh in.mp4 out.mp4 — adds the ambient bed with fade-in/out matched to the video length
set -e
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1")
ffmpeg -v error -y -i "$1" -i "$(dirname $0)/out/bed.m4a" -filter_complex "[1:a]atrim=0:$D,afade=t=out:st=$(echo "$D-3" | bc):d=3[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -movflags +faststart "$2"
echo "$2 ($D s)"
