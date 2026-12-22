# People style: PS2-era, San Andreas-like

Dain wants the people (players and NPCs) to look like GTA San Andreas pedestrians, not modern realistic ones.
Cars and everything else stay as they are. This note collects what makes that look, and how our people
(`assets/src/people/`, `src/people/*`) follow it. Reference shots were used for style only: every person in the
game is an original Quad Cities local, with our own names, clothes, faces and textures.

## What the San Andreas look is made of

**Budgets.** No official numbers exist. Community figures put San Andreas's main characters at roughly 2,000 polygons
with a single 256×256 8-bit texture, and background pedestrians at about 1,200 polygons
([Polycount thread](https://polycount.com/discussion/comment/718209)). The PS2 had 32 MB of RAM shared across everything, so
each area streamed only a handful of pedestrian models, picked to suit the neighbourhood
([GamesRadar](https://gamesradar.com/games/grand-theft-auto/on-its-20th-anniversary-gta-san-andreas-veteran-shares-the-open-world-was-originally-split-into-three-maps-memory-was-very-tight-on-the-ps2),
[GamePro](https://www.gamepro.de/artikel/ps2-32-mb-ram-gta-san-andreas-tricks,3413612.html)). Peds stayed around Vice City's
polygon counts ([Guru3D](https://guru3d.com/review/grand-theft-auto-san-andreas/page-3)), and players noted they look odd up close.
That's part of the charm.

**How the models were built.** Each ped is one skinned mesh (RenderWare DFF) on a shared ped skeleton, with its textures in a
texture dictionary (TXD) and referenced by name ([MultimediaWiki: TXD](https://wiki.multimedia.cx/index.php/TXD),
[GTAForums rigging tutorial](https://gtaforums.com/topic/265657-the-simplest-rigging-tutorial-in-the-universe/)). Because the skeleton is shared,
any ped can play any animation. The main character's body could also be reshaped (fat and muscle), which is the same idea as our
body-type morphs.

**Silhouette and proportions** (from looking at reference shots):
- The head is a little big for the body (about 1:7 of the height, against a realistic 1:7.5–8), which helps read faces at distance.
- Broad, squarish shoulders and a boxy chest, a narrower waist and simple tube limbs with few joints' worth of rings.
- Hands are chunky blocks: a palm, the fingers as one or two curled slabs, and a separate thumb. Feet are big blocky shoes.
- Builds read from the silhouette alone. *Heavy* has a round belly, wide hips, thick arms and a short-looking neck.
  *Slim* is narrow and stringy. *Muscle* has a big wedge of a chest and shoulders with thick forearms. Women have a narrower
  waist, wider hips and a simple bust shape.

**Faces, hair, clothes: painted, not modelled.**
- The head is a low-poly ball with only the big shapes modelled: brow ridge, a wedge of a nose, the chin and jaw, and blocky ears.
- Eyes, brows, lips, stubble, wrinkles and much of the shading are painted into the face texture: strong dark brows, simple eyes,
  a defined lip line, and baked light on the forehead and cheekbones with shadow under the brows, nose and jaw.
- Hair is a chunky shell over the skull (or a few big clumps), with strands painted in. Only a few styles get extra pieces:
  ponytail, bun, dreads, caps.
- Clothes are mostly texture: seams, folds, pockets, logos, collars and stripes are painted, with heavy baked folds and darkening
  at the sides and under the arms. A few things are real geometry: caps and hats, hoods, collars, a skirt, a tactical vest.
- Textures are low-res and a bit crunchy. Many SA ped textures were later upscaled by modders because the originals are so small
  ([LibertyCity](https://libertycity.net/files/gta-san-andreas/59015-original-skin-pack-for-gta-sa.html)).

**Colour and light.** The 2004 game had a warm, orange-tinted palette, which the 2021 remaster lost and was criticised for
([PCGamesN](https://www.pcgamesn.com/grand-theft-auto-san-andreas/definitive-edition-update)). Much of it came from the time-cycle
colours and a PS2 colour filter ([SkyGFX](https://github.com/aap/skygfx)). On PS2, peds and vehicles always get a light source, so
they never go muddy-dark ([80.lv](https://80.lv/articles/here-are-some-fun-facts-about-gta-san-andreas-insides)). Clothing colours are
mostly muted and earthy (denim, khaki, browns, greys, faded primaries), with a few loud gang and sports colours.

**Animation.** Walks come in groups chosen per ped type: civilian, gang (two swaggering styles), fat, old, old-fat, drunk, shuffle,
jogger, and women's normal, shopping, busy, "sexy", professional, old and fat walks
([MTA wiki: Animation Groups](https://wiki.multitheftauto.com/wiki/Animation_Groups)). Motion is exaggerated and readable rather
than subtle: big arm swings, bouncing gang walks with a lean back and rolling shoulders, a side-to-side waddle for the fat walk,
and a stooped shuffle for old people. Idles are a short loop of breathing, a weight shift and the odd look around. Actions such as
entering cars, punching, hands up and buying snap through clear key poses with quick blends.

## What was wrong with our people before 1.0.00

Dain (2026-12-21): "this doesnt feel like san andreas it feels super bad and worse compared to it". Side by side, in the game:
mannequin torsos with rib-like painted folds; square shoulder slabs and a gap at the neck; clothes painted onto a body with no
hem, hang or thickness; tube limbs, wedge feet, mitten hands; tiny blurred textures with jagged mask edges; flat staring faces
without sockets, lips or ears; helmet hair; a stiff A-frame stance; one silhouette for everybody.

## How our people are made now (Phase 11)

- **Pipeline:** `assets/src/people/make.py` (Python + numpy, no Blender) takes MakeHuman's CC0 base person, shapes 8 bodies and 15
  faces (`bodies.py`), fits real garments over them (`cloth.py`, `wear.py`, `extra.py`), builds our own shoes, hats, glasses, beards,
  masks and most hair (`forms.py`), relaxes the hands (`hands.py`) and paints every skin, face and cloth (`skin.py`, `wear.py`).
  `build.py` / `simplify.mjs` / `pack.py` write two sets of files. Before play: `assets/models/folk.bin` (the mid and far levels of
  everything) and `assets/textures/folk_ls.webp` + `folk_ms.webp` (every picture at 192 px), 1.2 MB in all. Right after the menu
  loads: `folk_near.bin` (the finest level's extra corners) and `folk_l.webp` + `folk_m.webp` (512 px), 2.6 MB; Low never fetches
  these. A sheet has about 100 layers, each a light and a tint. Run it with `MH_DATA=<makehuman/data> PEOPLE_WORK=<cache folder> python3 make.py
  <layers to repaint | none>`, about a minute. MakeHuman's data (300 MB) isn't in the repo.
- **At run time:** `src/people/folk.js` puts one person together from their look (`wardrobe.js` says what each look wears): one
  skinned mesh, one material, one draw. The levels are index ranges of the same mesh. One body
  is put together at a time with a rest in between (`pump`, about 1.5 ms each; nobody is drawn before theirs is ready; you and the
  creator's person go first: `hurry`), and the finest level only within about 9 m. Shadows always use the far shape. Bodies
  are cached by look and counted.
- **Budget:** about 6,000 triangles near on Medium / High, about 4,000 on Low, about 1,100 far off and in the shadow, 1 draw each;
  the painted sheets are 160 px on Low, 384 on Medium, 512 on High and Ultra.
- **`people.glb`** is now only the 19-bone skeleton and the held props (`acc_*`). After re-exporting it from `assets/src/people.py`
  run `assets/src/people/slim.mjs` and `tools/pack-glb.mjs` on it.
- **The look array hasn't changed** (`src/people/looks.js`): every slot, number and creator option means what it did, so saved
  characters load as themselves. Tattoos sit on the arms.
- **Style rules:** bold silhouettes and baggy street clothes, broad soft folds, warm skin with painted shadow and colour in the
  cheeks, nose and knuckles, little shine, earthy cloth colours. Faces rest neutral to friendly. Hands hang relaxed.
- **Animation** (`pose.js`): the pose is worked out in scratch quaternions and written to each bone once (every write to a three.js
  bone quaternion also recomputes its Euler angles: that was half the cost). Weight on one leg at rest, a rolling swagger, heavier
  builds bounce, old people shuffle; `rig.js` `faceLife` blinks, looks about and opens the mouth to talk.
- **Checking:** `tools/people-preview.html` draws any looks and poses without starting the game.

## Sources and licences

Each MakeHuman file below carries its own licence field: author MakeHuman Team, licence CC0, (c) www.makehumancommunity.org
2001-2020. They come from the MakeHuman 1.2.0 release's own `data` folder (https://github.com/makehumancommunity/makehuman); none of
the community asset packs (some are AGPL or CC-BY) are used.

| Item | Used for | Licence |
|---|---|---|
| `3dobjs/base`, `targets.npz`, `rigs/default` + weights | bodies, faces, how the skin follows the bones | CC0 1.0 |
| `clothes/male_casualsuit02`, `03`, `04`, `05` | the cut of tees, long sleeves, hoodies, shirts, jeans, shorts, sweats, baggy trousers | CC0 1.0 |
| `clothes/male_elegantsuit01`, `female_elegantsuit01` | suit, slacks, blouse, skirt | CC0 1.0 |
| `hair/short02`, `long01`, `ponytail01`, `bob01`, `bob02` | short, long, ponytail, bob, wavy and shoulder-length hair | CC0 1.0 |
| `eyebrows/eyebrow001`, `002`, `003`, `005`, `007`-`010` | brows painted into the faces | CC0 1.0 |
| `skins/textures` young, middle-aged and old, light and dark, men and women | the ground under our painted skin | CC0 1.0 |

Everything else (shoes, hats, glasses, beards, vests, masks, the other hair, every print, badge and cloth picture) is made by our
own scripts. Credit line: MakeHuman (CC0 1.0; Data Collection AB, Joel Palmius, Jonas Hauquier and the MakeHuman Community).

## Flynn Arnett (story lead)

Look array `FLYNN_LOOK` in `src/story/cast.js`: heavy body, teen face (10), light skin, blonde (hair colour 6). At rig scale 1.0 he
stands about 1.78 m (5'10").
