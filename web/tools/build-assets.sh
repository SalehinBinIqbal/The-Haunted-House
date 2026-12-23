#!/usr/bin/env bash
# Rebuilds web/assets from the original game's Pic and Sound folders. Needs ffmpeg.
set -euo pipefail
cd "$(dirname "$0")/../.."
P="The Haunted House(Project)/Pic/Pic"; A="The Haunted House(Project)/Sound/Sound"
I=web/assets/img; S=web/assets/audio
jobs_=()
ff(){ ffmpeg -nostdin -threads 2 -v error -y "$@" & jobs_+=($!); [ $(( ${#jobs_[@]} % 6 )) -ne 0 ] || finish; } # six at a time
finish(){ for j in "${jobs_[@]}"; do wait "$j"; done; jobs_=(); }
# Lossless: the torch brightens the shadows enough to show compression blocks.
webp(){ ff -i "$P/$1.bmp" -vf "${3:-null},format=bgr24,format=bgra" -c:v libwebp -lossless 1 -compression_level 5 -update 1 "$I/$2.webp"; }

webp HauntedHouse house
webp HHFrontDoor planks
webp door2 door
webp Living living
webp Bath1 bath
webp Bath3 bath-blood
webp Bedroom bedroom
webp Balcony balcony
webp HHvoot scare "crop=1280:688:0:0"
webp HHcred graves
webp picliv portrait "crop=328:478:475:120"
webp notebath3 bloodnote "crop=624:720:328:0"
webp diarybed diary

# The four diary notes share one sheet of paper: the lightest pixel of each wipes out the ink.
ff -i "$P/noteliv1.bmp" -i "$P/noteliv2.bmp" -i "$P/notebath1.bmp" -i "$P/notebath2.bmp" -filter_complex \
 "[0]format=gbrp[a];[1]format=gbrp[b];[2]format=gbrp[c];[3]format=gbrp[d];[a][b]blend=all_mode=lighten[x];[x][c]blend=all_mode=lighten[y];[y][d]blend=all_mode=lighten,crop=468:700:406:10,split[m][n];[n]crop=460:700:8:0,pad=468:700:0:0[o];[m][o]blend=all_mode=lighten,format=rgb24" \
 -c:v libwebp -quality 90 -update 1 "$I/paper.webp"
# Torn sheet: grow the light areas over the thin red writing, then soften.
ff -i "$P/notebed.bmp" -vf "format=gbrp,crop=404:596:442:62,dilation,dilation,dilation,dilation,dilation,erosion,erosion,erosion,gblur=1.2,format=rgb24" \
 -c:v libwebp -quality 90 -update 1 "$I/torn.webp"

# Cut-outs: brightness becomes transparency.
cut(){ ff -i "$P/$1.bmp" -vf "format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='min(255,$3*max(r(X,Y),max(g(X,Y),b(X,Y))))'${4:-}" -c:v libwebp -quality 92 -update 1 "$I/$2.webp"; }
cut Hammer hammer 9
cut key1 key 6 ",crop=480:190:398:270"
cut devil1 sigil1 1
cut devil2 sigil2 1
cut devil3 sigil3 1
# The original hand lettering is whatever differs between the two title pictures.
ff -i "$P/HauntedHouse2.bmp" -i "$P/HauntedHouse.bmp" -filter_complex \
 "[0]format=gbrp,split[a][b];[1]format=gbrp[h];[b][h]blend=all_mode=difference,format=gray,lut=y='clip((val-18)*2.4,0,255)'[m];[a][m]alphamerge,crop=400:500:0:40" \
 -c:v libwebp -quality 95 -update 1 "$I/title.webp"

mp3(){ ff -i "$A/$1.wav" -ac 2 -ar 44100 -b:a "${3:-128k}" "$S/$2.mp3"; }
mp3 HHsmenu menu; mp3 ConvoPlay convo; mp3 Playmusic credits; mp3 Insects insects; mp3 Rain rain
mp3 Scare scare 160k; mp3 Scare2 scare2 160k; mp3 Scare3 scare3 160k; mp3 Door1 hit 160k; mp3 BreakDoor break 160k
finish
