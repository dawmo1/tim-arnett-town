# Audio credits and sources

Every sound and piece of music in the game is free to use, and almost all of it is **CC0** (public domain
dedication: no attribution required, commercial use fine). We credit everyone anyway. Nothing comes from GTA or
any other game. The menu's Credits panel (`index.html`, `#mmCredits`) has the short version.

How the files were made: the originals were downloaded (Freesound's high-quality previews, FreePD's MP3s via the
Internet Archive mirror), then trimmed, made mono (sound effects), loudness-matched and encoded as MP3 by the
scripts described at the bottom. The game code is in `src/sound.js` (effects, ambience, engines, sirens),
`src/soundscape.js` (positional traffic, trains, sirens, doors) and `src/radio.js` (the car radio).

## Radio music (`assets/music/radio/`): CC0 from FreePD.com, plus two stations from mixes Dain supplied

FreePD (Kevin MacLeod's public-domain music site, closed in 2025) published every track as CC0; the files came
from its Internet Archive mirror, https://archive.org/details/freepd (and the CC0-labelled mirror
https://archive.org/details/abook-music-freepd-cc0).

| File | Track | Artist | Station |
|---|---|---|---|
| `timfm_1` | City Sunshine | Kevin MacLeod | Tim FM |
| `timfm_2` | Funshine | Kevin MacLeod | Tim FM |
| `timfm_3` | Feel Good Feel | Jason Shaw | Tim FM |
| `lofi_1` | Study and Relax | Kevin MacLeod | Bayside Lo-Fi |
| `lofi_2` | Chill Beat | Frank Nora | Bayside Lo-Fi |
| `lofi_3` | Urban Soft Groove | Frank Nora | Bayside Lo-Fi |
| `country_1`-`country_21` | "Modern Country & Instrumental Folk (No Copyright, 1 Hour Music)", cut into 3-minute parts | supplied by Dain (2026-12-14), a "no copyright" YouTube mix; source and artists still to be credited | Gator Country |
| `beats_1`-`beats_21` | "Non-Stop Hip-Hop For Streamers (No Copyright Worries!)", cut into 3-minute parts | supplied by Dain (2026-12-14), a "no copyright" YouTube mix; source and artists still to be credited | QC Beats 563 |
| `rock_2` | Limit 70 (first 3 minutes) | Kevin MacLeod | 97.3 The Other Side |
| `rock_3` | Rebel (first 3 minutes) | Splintered Gypsy | 97.3 The Other Side |
| `rock_4` | Careless Riot (first 3 minutes) | Kevin MacLeod | 97.3 The Other Side |
| `rock_5` | Uberpunch | Alexander Nakarada | 97.3 The Other Side |

Loading and menu music (`assets/music/menu.mp3`): the Tim Arnett Town V soundtrack, made by Dain
(2026-12-13). It replaced "Friendly Evil Gangsta Synth Hip Hop" by Mesostic (CC0).

## Sound effects added in the audio overhaul (`assets/sfx/`), all CC0 from Freesound

Each row is checked CC0 on its Freesound page ("Creative Commons 0"). Names are the game's file names
(`name.mp3` for loops, `name_1.mp3`... for one-shots; `_1..n` means several takes cut from one recording).

| Game file(s) | Original | Source | Licence |
|---|---|---|---|
| `amb_birds` | "Birds Chirping 03" by swiftoid | https://freesound.org/people/swiftoid/sounds/182501/ | CC0 |
| `bird_1`-`bird_3` | cut from the same "Birds Chirping 03" by swiftoid (the loud call, as one-shots) | https://freesound.org/people/swiftoid/sounds/182501/ | CC0 |
| `amb_city` | "Seamless City Loop" by qubodup | https://freesound.org/people/qubodup/sounds/223093/ | CC0 |
| `amb_crowd` | "Crowd walla" by knufds | https://freesound.org/people/knufds/sounds/504906/ | CC0 |
| `amb_fire` | "Ambiance_Fire_Bushes_Loop_Stereo.wav" by Nox_Sound | https://freesound.org/people/Nox_Sound/sounds/564621/ | CC0 |
| `amb_rain` | "Slowly Raining Loop" by unfa | https://freesound.org/people/unfa/sounds/177479/ | CC0 |
| `amb_rainheavy` | "Heavy_Rain_Loop.wav" by Rubaoliva | https://freesound.org/people/Rubaoliva/sounds/624645/ | CC0 |
| `amb_rainroof` | "Rain on car roof interior / Regen auf Autodach" by Borgory | https://freesound.org/people/Borgory/sounds/650774/ | CC0 |
| `amb_river` | "Water_Lapping_River.wav" by ceich93 | https://freesound.org/people/ceich93/sounds/318064/ | CC0 |
| `amb_under` | "Underwater Ambience" by Fission9 | https://freesound.org/people/Fission9/sounds/504641/ | CC0 |
| `amb_wind` | "Wind through trees (loop)" by NomadApe | https://freesound.org/people/NomadApe/sounds/444921/ | CC0 |
| `amb_work` | "Jackhammer and compressor.wav" by the_yura | https://freesound.org/people/the_yura/sounds/156893/ | CC0 |
| `backfire` | "BACKFIRE.ogg" by CeebFrack | https://freesound.org/people/CeebFrack/sounds/105351/ | CC0 |
| `backfire_2` | "S012_Engine_Backfire_Mono.wav" by Pól | https://freesound.org/people/P%C3%B3l/sounds/385935/ | CC0 |
| `bat` | "Hit by metal baseball bat" by trader_one | https://freesound.org/people/trader_one/sounds/684607/ | CC0 |
| `bike_bell` | "bicycle-bell_19.wav" by newagesoup | https://freesound.org/people/newagesoup/sounds/383631/ | CC0 |
| `bodyfall` | "Body fall.wav" by DylanTheFish | https://freesound.org/people/DylanTheFish/sounds/417994/ | CC0 |
| `bodyfall_2` | "Body fall_01.wav" by deleted_user_2104797 | https://freesound.org/people/deleted_user_2104797/sounds/346695/ | CC0 |
| `bolt` | ".22 Bolt Action Long Rifle Rechambering" by AlexCoover | https://freesound.org/people/AlexCoover/sounds/706404/ | CC0 |
| `boom_2` | "Explosion 1.wav" by Deganoth | https://freesound.org/people/Deganoth/sounds/165911/ | CC0 |
| `boom_3` | "large explosion 1" by V-ktor | https://freesound.org/people/V-ktor/sounds/482993/ | CC0 |
| `bottles` | "Empty Beer Bottles Clinking, Clanking.wav" by Fugeni | https://freesound.org/people/Fugeni/sounds/416288/ | CC0 |
| `bullet_1..n` | "VisceralBulletImpacts.wav" by u1769092 | https://freesound.org/people/u1769092/sounds/423301/ | CC0 |
| `car_alarm` | "Car Alarm.flac" by qubodup | https://freesound.org/people/qubodup/sounds/185474/ | CC0 |
| `car_lock` | "Car Lock" by hz37 | https://freesound.org/people/hz37/sounds/396448/ | CC0 |
| `card` | "Playing Card Deal Variation 1" by el_boss | https://freesound.org/people/el_boss/sounds/571577/ | CC0 |
| `card_2` | "Card Deal" by RealSquink | https://freesound.org/people/RealSquink/sounds/787405/ | CC0 |
| `cash` | "Cash Register Purchase" by Zott820 | https://freesound.org/people/Zott820/sounds/209578/ | CC0 |
| `casing_1..n` | "Brass bullet shell casing drop onto concrete, multiple takes" by GrayJoy | https://freesound.org/people/GrayJoy/sounds/210102/ | CC0 |
| `chatter` | "Police Chatter" by -Andreas | https://freesound.org/people/-Andreas/sounds/648463/ | CC0 |
| `chips` | "AllInPushChips.wav" by Joma86 | https://freesound.org/people/Joma86/sounds/532861/ | CC0 |
| `chips_2` | "AllInPushChips2.wav" by Joma86 | https://freesound.org/people/Joma86/sounds/532860/ | CC0 |
| `chirp` | "Police Radio Chirp" by jimmefer | https://freesound.org/people/jimmefer/sounds/825989/ | CC0 |
| `clink` | "glasses clinking" by waheegle | https://freesound.org/people/waheegle/sounds/738633/ | CC0 |
| `coins` | "handful-of-coins-007" by ilyaShevelev | https://freesound.org/people/ilyaShevelev/sounds/847350/ | CC0 |
| `crank` | "Car not starting.wav" by Ika.Komura | https://freesound.org/people/Ika.Komura/sounds/520773/ | CC0 |
| `crash_4` | "Clank Car Crash Collision" by qubodup | https://freesound.org/people/qubodup/sounds/151624/ | CC0 |
| `crash_5` | "Car Crash" by squareal | https://freesound.org/people/squareal/sounds/237375/ | CC0 |
| `crash_6` | "Car Crash (with Glass)" by magnuswaker | https://freesound.org/people/magnuswaker/sounds/592388/ | CC0 |
| `cricket_1..n` | "Single Cricket Chirping, Close Perspective 01" by HECKFRICKER | https://freesound.org/people/HECKFRICKER/sounds/753271/ | CC0 |
| `dart_1..n` | "dart hits.wav" by bsumusictech | https://freesound.org/people/bsumusictech/sounds/62455/ | CC0 |
| `door_close` | "Car_Door_Close_01.wav" by BenDrain | https://freesound.org/people/BenDrain/sounds/488053/ | CC0 |
| `door_close_2` | "Car_Door_Close_02.wav" by BenDrain | https://freesound.org/people/BenDrain/sounds/488052/ | CC0 |
| `door_handle` | "Car Door Handle.wav" by RutgerMuller | https://freesound.org/people/RutgerMuller/sounds/50697/ | CC0 |
| `door_open` | "Car_Door_Open_01.wav" by BenDrain | https://freesound.org/people/BenDrain/sounds/488057/ | CC0 |
| `dryfire` | "handgun-dryfire.wav" by davdud101 | https://freesound.org/people/davdud101/sounds/119168/ | CC0 |
| `eng_bike_hi` | "motorbike throttling.1.wav" by overmedium | https://freesound.org/people/overmedium/sounds/651750/ | CC0 |
| `eng_bike_idle` | "Harley_01.wav" by allencote | https://freesound.org/people/allencote/sounds/81068/ | CC0 |
| `eng_boat` | "boat motor.wav" by pawsound | https://freesound.org/people/pawsound/sounds/154833/ | CC0 |
| `eng_car_hi` | "Car_interior_driving.wav" by Lydmakeren | https://freesound.org/people/Lydmakeren/sounds/510479/ | CC0 |
| `eng_car_idle` | "Vehicle_Car_Peugeot_308_Idle_Interior_Loop_Mono_.wav" by Nox_Sound | https://freesound.org/people/Nox_Sound/sounds/522223/ | CC0 |
| `eng_diesel` | "Diesel engine operation" by nomerodin1 | https://freesound.org/people/nomerodin1/sounds/723104/ | CC0 |
| `eng_jet` | "Jet Turbine Noise.flac" by qubodup | https://freesound.org/people/qubodup/sounds/205581/ | CC0 |
| `eng_outboard` | "outboard motor boat onboard high speed.flac" by kyles | https://freesound.org/people/kyles/sounds/637744/ | CC0 |
| `eng_tractor_hi` | "Tractor engine working" by bruno.auzet | https://freesound.org/people/bruno.auzet/sounds/718409/ | CC0 |
| `eng_tractor_idle` | "tractor idle engine motor close1.flac" by kyles | https://freesound.org/people/kyles/sounds/637883/ | CC0 |
| `eng_v8_hi`, `eng_v8_idle` | "Open header V8 cars idling and revving" by holderall | https://freesound.org/people/holderall/sounds/432508/ | CC0 |
| `eng_heli` | "Helicopter Loop.flac" by qubodup | https://freesound.org/people/qubodup/sounds/187678/ | CC0 |
| `eng_loco` | "three_diesel_locomotives_idling_loop1.wav" by themanitou | https://freesound.org/people/themanitou/sounds/146326/ | CC0 |
| `eng_muscle_hi` | "v8 engine rev.wav" by overmedium | https://freesound.org/people/overmedium/sounds/651534/ | CC0 |
| `eng_muscle_idle` | "Classic Car Idle.wav" by jackthemurray | https://freesound.org/people/jackthemurray/sounds/348430/ | CC0 |
| `eng_plane` | "Prop Plane" by Mozfoo | https://freesound.org/people/Mozfoo/sounds/440163/ | CC0 |
| `eng_scooter` | "Vespa Driving" by derjuli | https://freesound.org/people/derjuli/sounds/448130/ | CC0 |
| `eng_sport_hi`, `eng_sport_idle` | "Car Engine: Maserati GranTurismo Switch to Sport Mode and Launch" by myeclecticself | https://freesound.org/people/myeclecticself/sounds/585215/ | CC0 |
| `eng_truck_hi` | "Bus Motor/Engine Sound Loop" by qubodup | https://freesound.org/people/qubodup/sounds/54909/ | CC0 |
| `eng_truck_idle` | "Diesel Truck Idling Front.wav" by ibirdfilm | https://freesound.org/people/ibirdfilm/sounds/128160/ | CC0 |
| `gulp` | "Drink gulp.wav" by ZacMakesLOUDNoises | https://freesound.org/people/ZacMakesLOUDNoises/sounds/187951/ | CC0 |
| `horn_car` | "Car Horn sound" by Legnalegna55 | https://freesound.org/people/Legnalegna55/sounds/545015/ | CC0 |
| `horn_truck` | "powerfull horn" by trezz77 | https://freesound.org/people/trezz77/sounds/546528/ | CC0 |
| `icecream` | "Ice Cream Truck Melody" by cogitoandcradle | https://freesound.org/people/cogitoandcradle/sounds/152362/ | CC0 |
| `loop_freewheel` | "Freewheel clicks.wav" by donkpow | https://freesound.org/people/donkpow/sounds/156996/ | CC0 |
| `loop_scrape` | "Scraping of a metal lattice.wav" by tgerginov | https://freesound.org/people/tgerginov/sounds/580468/ | CC0 |
| `loop_squeal` | "Chrysler LHS tire squeal 04 (04-25-2009).wav" by audible-edge | https://freesound.org/people/audible-edge/sounds/71739/ | CC0 |
| `mission_pass` | "Level Up / Mission Complete" by Beetlemuse | https://freesound.org/people/Beetlemuse/sounds/528958/ | CC0 |
| `notify` | "Notification Sound" by yfjesse | https://freesound.org/people/yfjesse/sounds/235911/ | CC0 |
| `pool_clack` | "pool ball hits pool ball.wav" by Hankof | https://freesound.org/people/Hankof/sounds/655629/ | CC0 |
| `pool_hit` | "pool-ball-strike.wav" by mccarthy@bedmas.com | https://freesound.org/people/mccarthy@bedmas.com/sounds/42365/ | CC0 |
| `pool_pot_1..n` | "Potting snooker balls.mp3" by Caitlin_100 | https://freesound.org/people/Caitlin_100/sounds/365525/ | CC0 |
| `pump`, `pump_2` | "Shotgun Pump.wav" by Dentrabert | https://freesound.org/people/Dentrabert/sounds/673320/ | CC0 |
| `punchheavy` | "Punch 2 - Heavy.ogg" by steveuk87 | https://freesound.org/people/steveuk87/sounds/490769/ | CC0 |
| `radio_tune` | "radio_tuning.wav" by Eirikr | https://freesound.org/people/Eirikr/sounds/185905/ | CC0 |
| `reload_pistol` | "pistol reload sound.mp3" by GFL7 | https://freesound.org/people/GFL7/sounds/276959/ | CC0 |
| `reload_rifle` | "Assault Rifle Reload" by Kodack | https://freesound.org/people/Kodack/sounds/256912/ | CC0 |
| `ric` | "bullet ricochet.wav" by aust_paul | https://freesound.org/people/aust_paul/sounds/30932/ | CC0 |
| `ric_2` | "ricochet.mp3" by cedarstudios | https://freesound.org/people/cedarstudios/sounds/148840/ | CC0 |
| `ric_3` | "Ricochet 2.wav" by morganpurkis | https://freesound.org/people/morganpurkis/sounds/392975/ | CC0 |
| `ringtone` | "Generic Ringtone.wav" by Hupguy | https://freesound.org/people/Hupguy/sounds/138272/ | CC0 |
| `roulette_ball` | "Casino_RouletteSound_ball-damping" by poenia | https://freesound.org/people/poenia/sounds/709623/ | CC0 |
| `roulette_spin` | "roulette_casino_evian.aif" by f_ilippo | https://freesound.org/people/f_ilippo/sounds/59194/ | CC0 |
| `roll_gravel` | "Tires on Gravel Road 2" by OBXJohn | https://freesound.org/people/OBXJohn/sounds/251662/ | CC0 |
| `roll_road` | "Interior sound of a moving car" by artemditkovsky | https://freesound.org/people/artemditkovsky/sounds/860717/ | CC0 |
| `ship_horn` | "Ship Horn.mp3" by Grotelue | https://freesound.org/people/Grotelue/sounds/64601/ | CC0 |
| `siren_hilo` | "Two-Tone Siren Hi-Lo" by Qvantor | https://freesound.org/people/Qvantor/sounds/882917/ | CC0 |
| `siren_wail` | "Whelen Wail.wav" by Jefflix | https://freesound.org/people/Jefflix/sounds/157867/ | CC0 |
| `siren_yelp` | "Whelen Yelp.wav" by Jefflix | https://freesound.org/people/Jefflix/sounds/157866/ | CC0 |
| `slot_payout` | "slot machine payout.wav" by jack126guy | https://freesound.org/people/jack126guy/sounds/361346/ | CC0 |
| `slot_spin` | "slot machine reels sound.m4a" by aghirlandaio | https://freesound.org/people/aghirlandaio/sounds/415074/ | CC0 |
| `start` | "engine start BMW 320 VG91.wav" by joanfelipsound | https://freesound.org/people/joanfelipsound/sounds/57939/ | CC0 |
| `step_gravel_1..n` | "Hiking Boot Footsteps on Gravel" by Fission9 | https://freesound.org/people/Fission9/sounds/521588/ | CC0 |
| `step_metal_1..n` | "Footsteps on Metal Floor" by nate_asdfg | https://freesound.org/people/nate_asdfg/sounds/463811/ | CC0 |
| `step_puddle_1..n` | "puddle footsteps.wav" by patchytherat | https://freesound.org/people/patchytherat/sounds/531566/ | CC0 |
| `step_wood_1..n` | "Hiking Boot Footsteps on Wooden Planks" by Fission9 | https://freesound.org/people/Fission9/sounds/521589/ | CC0 |
| `thunder` | "Thunder 12" by LukaCafuka | https://freesound.org/people/LukaCafuka/sounds/795412/ | CC0 |
| `thunder_2` | "Thunder 07" by Emulius | https://freesound.org/people/Emulius/sounds/744722/ | CC0 |
| `thunder_3` | "long thunder edited.wav" by Littlebrojay | https://freesound.org/people/Littlebrojay/sounds/195436/ | CC0 |
| `thunder_4` | "Short_Thunder_Deep.wav" by SholeColtis | https://freesound.org/people/SholeColtis/sounds/683420/ | CC0 |
| `train_horn` | "Train Horn 70 (Clean).mp3" by FunWithSound | https://freesound.org/people/FunWithSound/sounds/591874/ | CC0 |
| `train_roll` | "Passing freight train" by videog | https://freesound.org/people/videog/sounds/149377/ | CC0 |
| `wasted_hit` | "FX-Sound Design Impact 1" by CAT-FOX_ALEX | https://freesound.org/people/CAT-FOX_ALEX/sounds/843632/ | CC0 |
| `whiz` | "Real Bullet Flyby Sound" by qubodup | https://freesound.org/people/qubodup/sounds/855248/ | CC0 |
| `whoosh` | "whoosh_short_mid.wav" by DJT4NN3R | https://freesound.org/people/DJT4NN3R/sounds/449996/ | CC0 |
| `whoosh_2` | "Whoosh For Whip Zoom" by BennettFilmTeacher | https://freesound.org/people/BennettFilmTeacher/sounds/486234/ | CC0 |
| `xing_bell` | "Railway Crossing Warning Bell / Signal" by mycompasstv | https://freesound.org/people/mycompasstv/sounds/457125/ | CC0 |

## Sound effects from before the overhaul (kept), all CC0

| Game files | Source | Licence |
|---|---|---|
| `gun_*`, `gunfar_*` (pistol, SMG, shotgun, rifle, sniper; close and distant takes) | The Free Firearm Sound Library (Still North Media) | CC0 |
| `click_*`, `back_1`, `confirm_1`, `error_1` | Kenney Interface Sounds, https://kenney.nl/assets/interface-sounds | CC0 |
| `punch_*` | Independent.nu hits and punches, https://opengameart.org/content/37-hitspunches | CC0 |
| `step_*`, `stepsoft_*` | Fantozzi's Footsteps (Grass/Sand & Stone), https://opengameart.org/content/fantozzis-footsteps-grasssand-stone | CC0 |
| `metal_*`, `crash_1..3`, `glass_*`, `boom_1` | "100 CC0 SFX" and "75 CC0 breaking / falling / hit SFX" by rubberduck, https://opengameart.org/content/100-cc0-sfx and https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx | CC0 |
| `splash_*`, `swim_*`, `bubble_*` | "40 CC0 water / splash / slime SFX" by rubberduck, https://opengameart.org/content/40-cc0-water-splash-slime-sfx | CC0 |

## What's still synthesized (on purpose)

The hit-marker tick, melee swishes, the turbo whistle and blow-off, hotwire sparks, the underwater gasp, the
WASTED chord (layered over a recorded hit), the stunt jingle, the e-bike motor whine, the customisable horns
from Arnett Auto (the stock horn is recorded) and the casino win / lose jingles. Every recorded sound also keeps
its old synthesized version as the fallback until its file has loaded (or if it can't load), and the radio falls
back to its old procedural music the same way.

## How the files were processed (for anyone adding more)

Scratch scripts, not part of the repo (Python with numpy, plus ffmpeg):

- One-shots: trimmed at -50 dB, short fades, peak-normalised to -1 dBFS, mono, 44.1 kHz, 64 kbps MP3. Several
  takes from one recording are cut at the onsets.
- Loops: the steadiest stretch of the recording (lowest loudness variance), the loop length nudged (by waveform
  correlation, or by whole periods for sirens and bells) to where the end best matches the start, an equal-power
  crossfade of the tail into the head, then 0.1 s of wrap-around padding saved at both ends. The game plays them
  with `loopStart = 0.1` and `loopEnd = 0.1 + length` (lengths in `LOOPS`, `src/sound.js`), so the MP3 encoder's
  padding never reaches the loop point. RMS-normalised, mono, 64 kbps.
- Levels: each file's short-term loudness was measured and the difference to a common reference stored as a dB
  trim (`TRIM` in `src/sound.js`), so the volumes in the code mean the same thing for every sound. The final mix
  runs through a limiter.
- Radio tracks: leading silence cut, capped at 3 minutes with a fade, loudness-normalised to -16 LUFS, 64 kbps
  stereo MP3.
