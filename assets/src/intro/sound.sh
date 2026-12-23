A=$(dirname "$0")/../../sfx; T=$1 # total seconds
ffmpeg -y -loglevel error -i $A/amb_wind.mp3 -i $A/ship_horn_1.mp3 -stream_loop 3 -i $A/siren_wail.mp3 -stream_loop 5 -i $A/eng_sport_hi.mp3 -stream_loop 3 -i $A/eng_jet.mp3 -i $A/amb_crowd.mp3 -i $A/boom_1.mp3 -i $A/boom_2.mp3 -i $A/whoosh_1.mp3 -i $A/wasted_hit_1.mp3 -i $A/metal_1.mp3 -i $A/metal_2.mp3 -i $A/metal_1.mp3 -i $A/thunder_1.mp3 -i $A/amb_fire.mp3 -filter_complex "
[0]atrim=0:1.4,volume=1.2,afade=t=in:d=0.3[a0];
[1]atrim=0:1.5,volume=0.5,afade=t=out:st=1.1:d=0.3[a1];
[2]atrim=0:1.2,volume=0.55,adelay=1333|1333[a2];[3]atrim=0:1.2,volume=0.8,adelay=1333|1333[a3];
[4]atrim=0:0.95,volume=1.5,afade=t=in:d=0.12,afade=t=out:st=0.35:d=0.55,adelay=2533|2533[a4];
[5]atrim=0:0.87,volume=1.0,adelay=3466|3466[a5];
[6]volume=1.3,adelay=4500|4500[a6];[7]volume=0.8,adelay=4700|4700[a7];
[8]volume=1.4,adelay=5450|5450[a8];
[9]volume=1.5,adelay=5866|5866[a9];[13]atrim=0:3,volume=0.8,afade=t=out:st=1.5:d=1.5,adelay=5866|5866[a13];
[10]volume=0.9,adelay=6260|6260[a10];[11]volume=0.9,adelay=6460|6460[a11];[12]volume=1,adelay=6660|6660[a12];
[14]atrim=0:3,volume=0.35,afade=t=out:st=2:d=1,adelay=6000|6000[a14];
[a0][a1][a2][a3][a4][a5][a6][a7][a8][a9][a10][a11][a12][a13][a14]amix=inputs=15:normalize=0,alimiter=limit=0.85,apad,atrim=0:$T,aresample=44100[o]" -map "[o]" -ac 2 $2
