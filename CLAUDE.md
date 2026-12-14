# Tim Arnett Town V: handoff for new sessions

This file is the starting point for any new session working on this repo. Read it first, then `README.md` (player-facing features, controls, how online works).

**What it is:** a free, GTA V-style 3D open-world sandbox in the browser, set in a 1:1 Quad Cities (Davenport, Bettendorf, Rock Island, Moline and 8 more towns) built from OpenStreetMap. One shared online world for everyone.
**Live:** https://dawmo1.github.io/tim-arnett-town/ (GitHub Pages from `main`, deploys about a minute after a push).
**Owner:** Dain. He playtests and sends bug lists and roadmaps; he wants work pushed once it's done and tested.

## Working with Dain

- **Pushes (Dain, 2026-12-13):** he asked to hold pushes while story mode is being built, then said "push all" for 0.9.05. Commit locally and push only when he says so.
- **Story Mode lock (Dain, 2026-12-13, live in 0.9.02):** Story Mode is greyed out with SOON until the Debug code box in Settings gets TIMSTORY (checked as a hash, `DEV_HASH` in main.js; unlocks this browser via localStorage `tat-dev-story`). `index.html` ships the locked look so a stale cached script can't show it open. The repo is public, so anything pushed (story mode included) can be read by anyone.
- **Play chooser (Dain, 2026-12-13, 0.9.03):** Story Mode and Online are no longer main-menu entries (the buttons are parked hidden). Play opens `#mmMode` (`modePick` in main.js): two big cards, Story Mode left (art1, greyed until unlocked), Online right (art3, player count; no tag: Dain doesn't want the five-years line shown). A pick in the other mode reloads (`switchMode`) and `modePick.resume()` carries on with it (sessionStorage `tat-go`), so no second click. Online goes on to the town map (its Esc comes back to the chooser); in story mode Play opens the same screen and Online reloads into the online world. **Lore: TATV Online takes place 5 years after TATV Story Mode.**
- **Menu music:** Dain asked for an orchestral cover of GTA IV's "Soviet Connection"; refused (copyrighted composition and recording). He said to leave music alone for now.
- **Push when done and tested.** Work on a branch, test in a browser, merge into `main` and push. He often asks "is it all pushed?"; answer with `git status` and the last commit.
- **New build stamp on every push to main:** run `node tools/bump-build.mjs` first. It writes `version.json` and the `tat-build` meta in `index.html`; open games check every 2 minutes and reload into the new version (`src/updater.js`: at once in the menu, after a minute's notice in play, later if wanted or dead; at most one try per build per 10 minutes, so a stale CDN can't loop).
- **Update log and version:** every pushed update adds an entry at the top of `src/updates.js` with a version `v` and a few plain player-facing bullets (no file names or code terms). Versions (Dain, 2026-12-09): `0.MINOR.PATCH` with a two-digit patch; a big update raises MINOR and resets PATCH to 00, a patch adds 1; **1.0.00 is the story-mode launch**. Thursday's cars and people update is planned as 0.8.00, Friday's weapons and apartments as 0.9.00. `UPDATES[0].v` is the game's version: it shows only at the bottom of Settings (`.verTag`), in the Updates popup per entry, and `bump-build.mjs` copies it into `version.json` (the update notice says "Version x is out"). The log feeds the Updates popup and its NEW tag (seen = newest version, localStorage `tat-updates-seen`).
- **No tutorial pop-ups**: keys go in the Controls panel only. One exception (Dain, 2026-12-08): the top-left help box shows "Press [E] to ..." while you stand at a property door or For Sale sign, at your garage spot in a car, and at the door inside your place (`propertyHint` in `main.js`, `ui.doorHint`). No hints anywhere else.
- **Realism:** everything as close to 1:1 with the real Quad Cities as possible (real roads, real places, real business spots with parody names for national chains). Research references before modelling a landmark.
- **GTA V look:** Pricedown font, GTA V-style HUD, menus and loading screen. The loading screen is hands-off unless he asks for a change.
- **Model style (Dain, 2026-11-26):** people and players look like GTA San Andreas (PS2-era stylised proportions, painted-texture faces, chunky hair and clothes; research notes in `docs/people-style.md`). Cars, bikes, props and interiors keep the detailed style. Original designs only, never copied GTA assets. The HUD and menus stay GTA V style.
- **Helper agents:** as few as possible, each on Opus 5.5 at medium effort, unless he asks for more (he did once: one agent per town).
- **This Mac has 8 GB RAM:** only one Blender at a time (background `blender -b -P script.py`, never the shared Blender UI window for agents) and light node scripts (`--max-old-space-size=1024`). Locks used by parallel agents: `mkdir /private/tmp/claude-501/tat-blender.lock` and `tat-node.lock`.
- **Project board:** https://claude.ai/artifact/QhDWP3JvmEHRs6c7vbxot4, doc `projects/harbor-city`. Tick steps there when they're done (update `steps`, pinned with `if_version`).
- **Downloads:** free licenses only (CC0 preferred), and credit them in the menu's Credits panel (`index.html`, `#mmCredits`).

## Run and test

```bash
python3 tools/serve.py 8765
```

- Open http://localhost:8765 (the no-cache server means you don't need hard reloads).
- **Two players:** use two different browsers (for example the built-in browser pane plus Chrome). Two tabs of the same browser share one player.
- **Debugging:** a temporary hook appended to `src/main.js`, like `window.__dbg = { me, vehicles, net, ... }; // TEMP-DBG`, lets you drive the game from the console. Remove every `TEMP-DBG` line before committing (`grep -rn TEMP-DBG src`).
- **Syntax check:** run every changed file through `node --input-type=module --check < file.js`.
- **Map data checks:** `cd tools && npm run checks`, which runs check-roads and scan-placement. Both must pass after any builder change.
- A hidden browser pane runs very slowly; prefer a visible Chrome tab for timing-sensitive tests.

## Architecture (plain ES modules, no build step)

- `index.html`: the loading screen (the `tatNextArt(n = 10)` shuffle bag over `assets/load/art1-10.jpg`), the main menu and the panels.
- **Main menu** (`#menu`; code in `main.js` from `mmItems` / `mmShow` to `startGame`): Play, Online, Character (creator + account), Settings (Settings / Controls tabs, borrowed from the pause menu and handed back by `giveBack`), Updates, Credits (with the legal text). `MM_PANELS` says what each panel borrows. The backdrop is the loading art (`.mmArt`, same `tatNextArt` bag, Ken Burns + crossfade); nothing 3D is drawn behind the menu (`frame()` only streams the streets round `menuFocus`, the likely spawn), except the creator's lineup. Play opens `src/startmap.js` (a map of `W.startTowns()` drawn by `ui.drawPickMap`, plus Last location and Random); a pick runs `startGame(id)` with `spawnFor(id)`.
- `style.css`: all UI styling.
- `vendor/`: bundled three.js r160 and Rapier. Rebuild with `cd tools && npm run vendor`.
- `src/main.js`, about 2,700 lines, the hub:
  - player, input, camera, combat and robbery
  - vehicles in and out (passengers too)
  - the menu, loading flow and spawn camera
  - the online wiring
  - the `update()` loop
- Feature modules, all fed by `main.js` through small context objects:
  - **Vehicles:** `vehicles.js` (physics), `carmodel.js`, `carlights.js`, `carmods.js`, `garage.js`
  - **Aircraft and Arsenal hardware:** `planes.js` (`stepPlane` flies the prop planes and the jet; `solidTop` = landmark collision roofs via `W.solidTopAt`), `heli.js` (helicopter hit zones), `military.js` (fighter jet and tank: models from `assets/models/military.glb` built by `assets/src/military.py`, parked at Rock Island Arsenal by the museum on Rodman Ave, jet gear / afterburner / cannon / homing missiles with lock-on, tank turret and shells, HUD lock box). Types `Fighter jet` (26, `T.jet`, also `T.plane`) and `Tank` (27, `T.tank`), both `T.mil`. Taking one is crime `military` (5 stars). Network: tank turret in the vehicle record's `p` / `r`, jet gear / afterburner / missiles fired in `l` from bit 18, shells and missiles as `nade` events (`k: 'shell' | 'missile'`, `id`, `tg`), the cannon as `mg` on/off, big blasts as `boom` with `s` (size). No rules change was needed.
  - **Crashes:** `main.js` `planeCrash` explodes a plane / the jet on a hard hit (over 14-16 m/s: building, nose-in or wheels-up landing, vehicle, the river), or on any touchdown once it's shot to pieces; `explodeVehicle(v, size)` / `boom(..., size)` make a bigger blast (radius 7.5 m x sqrt(size), scorch mark, water column) and planes, helicopters and tanks leave a burning wreck and kill whoever's aboard.
  - **NPCs and traffic:** `npc.js` (pedestrians), `traffic.js`
  - **Police and crime:** `police.js`, `wanted.js`, `gangs.js`, `carjack.js` (locked cars, window smash, hotwire, alarms, jacked drivers' reactions, gunpoint holdups of drivers, shot tyres / windows / fuel tank; its state rides in the vehicle record's `l` bits from 256 up)
  - **World:** `daynight.js`, `planes.js`, `breakables.js`, `interiors.js`, `venues.js` (bars and casino), `landmarks.js` (lazy-loaded GLB landmarks)
  - **Money and ownership (2026-12-08):** `src/web/browser.js` is the phone's full-screen browser; sites are `src/web/sites/*.js` registering through `src/web/registry.js` (imported by `src/web/index.js`), helpers in `src/web/dom.js`. Bank (`eco.bank`, `addBank`, `payFromBank`) in `economy.js`, ATMs `atm.js` (region `atms`), stock market `market.js` (seeded from the clock, same prices for everyone). Cars: `garage.js` (40 cap: 12 + property slots, `where`, `storeCar`, `carsAt`, `spawnAt`, `sellCar`, `claim`), `carshop.js`, `carthumbs.js`, `web/cars.js`. Property `property.js` (region `props`, save `prop`): the home and the garage are separate rooms built under the door one at a time (closed walls, `room.ceil` caps the camera), picked from a small menu at the door / the exit inside (`choose` in `main.js`); leaving puts you at `property.doorOut`. Businesses `biz.js` and drugs `drugs.js` / `dealers.js` (region `biz` / `dealers`, saves `biz` / `drg`). The phone's Business app (`src/web/sites/rookco.js`, home-screen app) runs every business; phone-only hustles are `phonebiz.js` (saved in the same `biz` list with ids `ph_...`: s = fuel, k = account in $25 units, max 16 businesses in all). Business jobs (`events/biz.js`: supply run, sell run, phone errands) set the GPS waypoint (`waypoint` / `clearWaypoint` in the events context), a `mveh` / `mdrop` blip and a mission line that stays up; their vehicle has `v.mission` until the job ends. A building's front income goes into its safe (saved as the biz entry's `c`, whole dollars; rules field added 2026-12-08, with a copy in localStorage `tat-biz-safe`). New save keys `bank`, `inv`, `prop`, `biz`, `drg` and the wider `gar` need the rules published; until then `net.js` retries a refused save without them (the browser copy keeps everything).
  - **Player car market (Craig's Lot, 2026-12-11):** `src/carmkt.js` + the phone site `src/web/sites/craigslot.js`. Listings at `rooms/WORLD/carmkt/{id} = { s, n, p, c (JSON of the cleaned garage record), t }` (only the seller creates / cancels; listing takes the car out of the garage only after the write succeeded; 3-day expiry, then the seller's game takes it back; not wiped by `dailyRefresh`). A sale is one multi-path update: the listing goes and `payouts/{sellerUid}/{id} = { a, w: 'car', n, b, bn, t }` appears (the rules tie the two together, check the price and the 3 days, and refuse a second buyer or your own car). The seller's game banks each payout once (minus 5%, ids in localStorage `tat-carmkt`) once the profile is loaded, then deletes it. $100-$5,000,000, 5 listings each. Refused (rules not published): the site says the market is closed and nothing moves. `garage.js` `takeCar` / `putCar` / `recAt` / `slotOf` / `isWaiting`, `net.js` `fbDb()`.
  - **0.9.01 (2026-12-13):** contracts (`src/bounty.js`, site `web/sites/looseends.js`; `rooms/WORLD/bounties/{target}`, the victim's game confirms the kill and writes `rooms/WORLD/payouts/{uid}/{id}` banked by `src/payouts.js`); shared stock moves (`rooms/WORLD/mkt/{tk}`, `market.setShared` / `bumpMarket`); daily bank interest (`economy.js` `tickInterest`); `biz.sell` / `phonebiz.sell`; spawn protection (`SPAWN_SHIELD`, state bit 128); seat aiming (state bit 256); rollback towing (`rollback` / `carryLoad` / `dropLoad` in main.js); hangar fronts (`src/city/hangars.js` makes those footprints metal sheds in tile.js, `makeFront` in property.js adds the doors); remote players deeper than 60 m below the water line never swim (rooms), and `inOtherRoom` hides players in a different room.
  - **Mod shops (2026-12-08):** `src/modshop.js`: all 44 mechanic shops (door table from `tools/plan-modshops.mjs`) are drive-in Los Santos Customs-style shops: stop facing the roll-up door, a short drive-in cut-scene, a workshop room under the street with the car on a turntable and the `garage.js` mod menu, then a drive-out. The door stays shut while cops can see you; a respray inside clears the stars.
  - **Player features:** `phone.js`, `radio.js`, `drunk.js`, `economy.js`, `cover.js` (take cover; also finds cover for NPC gunmen), `swim.js` (swimming, diving, breath, climbing out)
  - **Effects and sound:** `fx.js` holds both the visual effects and all sound (see below)
- `src/ui.js`: HUD, minimap and big map (zoom levels, blip tiers, legend), feed, player list.
- `src/events.js` + `src/events/*.js`: street events (47 types). `src/events/kit.js` is the toolkit: markers, scripted people and cars, the mission banner, win/fail. Story mode reuses it.
- `src/minigames/*`: pool, darts, slots, blackjack, roulette.
- `src/admin.js`: the ~ console and admin commands. Commands on other players travel as `adm` events (`{ op, to: uid | '*' }`; '*' = every other player); the receiver applies them only when `net.admins[e.from] === true` (main.js) and only to itself (`onAdminEvent`). Player lookup (`matchPlayers`): me, #n (the `players` list order: by name, then uid), uid prefix, exact name as shown or as typed (`p.rn`, the uncensored name kept by net.js), the name with spaces / punctuation ignored, then a unique start or part; names with spaces need quotes, or `takeTarget` takes the longest run of words that is exactly a name. `netinfo` samples received bytes (`net.rx` counts only while `net.rxOn`). `adminNote()` shows admins (only) things like the cells being refused.
- `src/net.js` + `database.rules.json`: online play (see below).
- `src/city/*`, `src/world.js`, `src/regions/*`: map streaming and building.
  - `data/` holds 200 m tiles plus road chunks in `data/roads/*.json`.
  - Map coordinates are metres: x east, z south from the origin at lat 41.5236, lon -90.5776.
  - Each town has a module in `src/regions/<id>.js`: `{ id, name, bounds, names, places, models, notes }`. See `src/regions/README.md`.
- `tools/`: the map builder.
  - `build-map.mjs` turns the OSM PBF extracts plus Microsoft building footprints in `tools/cache` (git-ignored) into `data/`.
  - Rebuild with `cd tools && npm run map`; it needs about 1.3 GB RAM and 50 s.
- `assets/`:
  - `models/*.glb` and `models/regions/<town>/*.glb`, built from the Blender Python sources in `assets/src/`
  - `sfx/` and `music/`
  - `load/`: the loading art

### Things that bite

- **Shadows:** never toggle `castShadow` at runtime, because it recompiles every material and freezes the game. Shadows switch off by collapsing the sun shadow camera's far plane (`daynight.js`).
- **Spawn loading (2026-12-13):** the game clock caps a frame at 1/20 s, so anything timed with `dt` crawls while frames are slow (the spawn swoop once hung overhead for half a minute while the town built). The swoop runs on real time (`frameRaw`), the loading pictures wait for the preload (up to 90 s) and then `settled()` (10 quick frames, at most 15 s) before they lift.
- **Shader prewarm** (`prewarmShaders` in `main.js`) compiles only its own group. An object without geometry elsewhere in the scene once blocked Play.
- **Landmark GLBs:** Blender 5.2 exports real colours in `COLOR_1`, and the repack step must keep them, or the landmarks come out all white.
- **After re-exporting any GLB:** run `node tools/fix-zfight.mjs <file>` (lifts coplanar overlays such as windows, trim and glass off their surface so they don't flicker) and then `node tools/pack-glb.mjs <file>` (meshopt; every GLB in `assets/models` is packed). `tools/glb-lib.mjs` `readGlb` decodes packed files for the tools.
- **File cache and compressed models (2026-12-09):** `sw.js` is a service worker (registered from `index.html`, not on localhost unless `?sw=1`): files are stamped with the page's build and served from the browser's cache while the build is the same; after a new build each is revalidated once (ETag, 304). It leaves alone other sites, `version.json`, `assets/music/` and range requests. `tools/gz-glb.mjs` writes `<model>.glb.gz` copies plus `assets/models/gz.json` (sha1 of each source); `src/assets.js` loads the `.gz` through `DecompressionStream` (GitHub Pages doesn't compress .glb; about 9 MB less on a first visit), not on localhost unless `?gz=1`. `bump-build.mjs` runs gz-glb, so the copies always match what goes live.
- **Progress wipe:** raising `SAVE_V` in `net.js` makes every older save (Firebase and the browser copy) be ignored; it was set to 2 for Dain's fresh start on 2026-12-01.
- **Profile saves are strictly validated** (`profiles/$uid`, `$other: false`). Any new saved field needs a rules change, published by hand.

## Online (Firebase)

- **Service:** Firebase Realtime Database plus anonymous auth, on project `tim-arnett-town`. The console is on Dain's BizarreHC Google account (console URL prefix `/u/1/`).
- **Plan:** free Spark plan, which allows 100 concurrent connections and 10 GB a month.
- **Data layout:** one room, `rooms/WORLD`, holding `players`, `vehicles`, `cells`, `cops/{hostUid}`, `events` and `chat`. Outside the room:
  - `profiles/$uid`: saves
  - `admins`, `adminKeys` and `secret`: the admin console
- **Changing `database.rules.json`:** paste it into Realtime Database → Rules in the console and publish, in step with the code push.
- **Admin code:** stored only in `secret/adminCode`, which Dain set by hand in the Data tab. Never put it in the repo; the repo is public. The rules compare `adminKeys/{uid}` against it.
- **Interest management (`src/netsync.js`, pure, also runs in node):** the map is cut into 600 m cells. `cells/{cell}/p/{uid}` holds a player's full-rate state (the 24-entry `s` array plus velocity at 24-25), `cells/{cell}/v/{vid}` a car's motion, `cells/{cell}/a/{uid}` the townspeople and traffic that player simulates. Each client listens to the 3x3 cells around it (a group host also to its players' own cells, for the cops). `players/{uid}/s` is now a slow copy (every 4 s, or at once when car, death, stars, seat or away change): the player list, map blips and `hostUid()` grouping. `vehicles/{vid}` is the full car record, written when something about the car changes and every 5 s while it moves. Fast records are dead-reckoned (sent only when the receivers' extrapolation would be off, at most 10 Hz, nothing while still) and written as deltas with `update()`. Receivers merge by newest (`p.sAt`, the record's `t`). `crowd` (send fast at all) = anyone in a touching cell or a group of 2+.
- **Daily world refresh (`dailyRefresh` in `net.js`):** playing, visible clients stamp `meta/active` (server time) every minute. When a client joins and nobody has been active for 5 minutes, and `meta/reset` is from before today's midnight (Central, UTC-6), it clears `vehicles`, `cells`, `cops`, `events` and `world` in one update with `meta/reset` = server time. Players, chat and profiles stay. The rules only allow those parent deletes inside such a refresh (`newData.parent().child('meta/reset').val() === now`) and check both conditions on `meta/reset`; tested on the emulator.
- **Fallback:** if the database refuses a `cells` write (rules not published), `net.cells` goes false and everything goes back to the old full-rate `players`/`vehicles` writes, and every client runs its own crowd again.
- **Measured** (2026-11-30, 17 simulated players on the RTDB emulator, real websocket bytes received): 17 players bunched used 3.3 GB/hour before, 0.38 GB/hour now (0.53 with shared townspeople and traffic); spread over the map 0.36 before, 0.08 now.
- **Shared townspeople and traffic (`src/ambnet.js`):** alone nothing changes (local crowd, nothing sent). In a group (`net.group`, same as the cops) only the host spawns, around every group player (`foci()`, each with their own view for spawning out of sight), and every client publishes whatever people and traffic it simulates (the host's crowd, anyone's leftovers, a driver they dragged out). Others mirror them: `npc.js` walkers in mode `'net'` (built by `addMirror` from the same seed: `netsync.withSeed` seeds `Math.random` but passes three.js's own uuid calls through, or looks drift), street scenes rebuilt from `g/{gid}` with `mirrorScene`, traffic as `mode: 'traffic'` cars with `v.amb` that drive along the sent arc. Hurting a mirror sends a `pedHit` event to its owner, who runs the reaction (`hurtWalker(..., from)`: they get no kill, the person's `foeUid` makes them go after the shooter); the shooter predicts the death locally (kill report, cash). Hitting or carjacking a mirrored car turns it into a normal shared vehicle (`freeTraffic` clears `v.amb`). A follower only stops spawning once its host's (or an earlier joiner's) data is arriving (`mirroring()`), and drops its own calm leftovers once nobody in the group can see them. Records owned by a player who left: the visible ones are adopted (walk on / join traffic), the rest go.
- **Shared traffic check (2026-12-04, "cars aren't on everyone's screen"):** headless, two clients on the mock with the cells accepted: every traffic car near either player was on both screens (11/11 close together, 15/15 after moving apart and back, 14-15/15 after a tab-out and back), including cars spawned before the second player arrived; when the host left, the other player took over and kept the mirrored cars. With the cells refused every client runs its own traffic (nothing mirrored), which is exactly Dain's symptom: so it's the rules not being published, not a code bug. Admins now get a console line when that happens, and `netinfo` shows cells ON/OFF. Not checked: real frame rates, and how fast the host fills in traffic round a player 400 m-1 km off (thin in headless, where frames are slow).
- **Parked cars** have ids from their spot (`k<tile>_<i>`) and looks from the spot hash, so every client agrees on them without any traffic; a spot whose car went off with someone stays empty (`takenSpots`).
- **Police:** each group of players within about 1.2 km has one host running its cops. All tuning by star level is the `COPS` table at the top of `police.js` (units, delays, aim, damage, shooters at once, roadblocks, SWAT, helicopter, how long until they give up). New units only appear where `hiddenSpawn` allows (no player within 250 m in sight, or 400 m off); finished units go once `unseen` (beyond 350 m, or out of sight). Caps: `MAX_UNITS` / `AREA_CAP` stop new spawns, `trim()` clears anything over `HARD_CAP`. The cop record's a[17] is an officer's car, so a client that takes over hosting keeps the cars' officer lists. A host that tabs out leaves its last `cops/{uid}` up for the next host to carry on with; coming back it mirrors the stand-in host for 2.5 s (`hostHold`) before taking over. The 2026-12-04 "100 cops" bug: roadblocks, wrecks and cars heading home only went once no player had a line of sight, which never happens on open ground, the river or unloaded streets, so a long chase piled up 60+ units in 5 minutes; and a host change reset every car's officer list, so each change sent out another pair per car.
- **Presence heartbeat (ghost players, 2026-12-04):** every connected client (menu or playing) writes `players/{uid}/h` = server time every 30 s. `net.js` keeps every record in `raw` and only puts live ones in `net.players` (`alive()`: heartbeat under 2 min old; once our own heartbeat is accepted, a record with none is an old client and counts while it changes within 3 min; with the rules unpublished (`net.hb === false`) a playing record unchanged for 10 min is hidden), so ghosts are out of the list, the count, blips and the cop / traffic host election. Records whose heartbeat is over 5 min old may be deleted by anyone (rules; every client sweeps once a minute), and the daily refresh also takes records with no heartbeat. Needs the `players/$uid` `.write` and `h` rules from that day published; until then ghosts are only hidden. A deleted live player puts its record back (`onChildRemoved` → `restorePresence`).
- **Passengers:** they sit in player-state slot 20 (`s[20]`). Only the driver's client simulates the car.
- **Chat** keeps the last 100 messages. `src/chatfilter.js` `censor()` stars out hard slurs (Dain: cussing is fine) and the name Lorece, on send, on display and in player names (`up()` in net.js, `cleanName`). The lists are base64 in the file; long words also match with look-alike characters, repeats and dots/spaces between letters, short ones only as whole words.
- **Shared world state:** `rooms/WORLD/world` holds admin time offset, frozen clock, weather and game speed (admins only); `admin.js` applies it on every client.
- **Accounts:** guests are anonymous auth; the menu's Character panel (Account part, `account.js`) makes an account name + password (Firebase email/password under `name@players.tim-arnett-town.local`, never shown; needs the Email/Password provider on). Creating one links the guest, so the uid and progress stay. `usernames/$name -> uid` reserves names (lower case, write-once); `accountPw/$uid = { n, p, t }` keeps the password for admins only (Dain asked for it, to help people who forget): console `pw <name>` / `pw list`.
- **Trust model:** it trusts clients, which is fine for friends but not cheat-proof.

## Sound

- **Code:** `src/sound.js` (all effects, ambience, engines, sirens; re-exported by `fx.js`, so callers use `fx.soundX`), `src/soundscape.js` (positional world sources: traffic engines, sirens, police helis, trains, crossing bells, barges, car doors; `updateSoundscape()` from `updateWorldLife`), `src/radio.js` (streamed radio).
- **Files:** one-shots `assets/sfx/<name>_<n>.mp3` (`CORE` loads at unlock, `LAZY` on first use), loops `assets/sfx/<name>.mp3` with 0.1 s wrap padding (`LOOPS` holds each loop's length; never re-encode a loop without regenerating that). `TRIM` holds measured per-file dB trims so code volumes are comparable. The old synth plays until a file loads. Sources and licences (all CC0): `docs/audio-credits.md`.
- **Positional:** pass x/z (`soundShot(kind, 0, x, z)`, `soundCrunch(p, d, x, z)`, `soundHorn(0, x, z)`, `fx.emit()` loops): distance fade, air low-pass, pan from the camera, speed-of-sound delay for far shots and booms, doppler on emitters. Master bus ends in a limiter; `fx.meter()` reads the final mix level.
- **Radio:** 5 stations of FreePD (CC0) tracks in `assets/music/radio/` (64 kbps, ~21 MB total, streamed one track at a time), each station on its own clock; the old procedural music is the fallback.
- **Loading and menu music:** `assets/music/menu.mp3`, the TATV soundtrack Dain uploaded (2026-12-13; trimmed to 2:49.8 for a clean loop, loudness matched to the old track at about -13.5 LUFS). It replaced Mesostic's CC0 "Friendly Evil Gangsta Synth Hip Hop". Dain made it himself (credited in the menu's Credits). `fx.setMusic()` is called from `loading()`.
- **Still synthesized on purpose:** hit marker, melee swish, turbo, hotwire sparks, gasp, WASTED chord (over a recorded hit), stunt jingle, e-bike whine, custom horns, casino win/lose jingles.
- Night crickets are random short chirps. Don't go back to a held tone; Dain heard it as ringing.

## Story mode (Missions 1-3 built, not pushed)

- **Plot:** Dain's outline of Missions 1-3 (2026-12-02) in `docs/story.md`; every older draft (including "Dead Dad Walking") is scrapped. It lists the new mechanics (rage meter + vape, mission fast travel, Segway guards, blackouts, TV footage, the "James Roodhouse Town 5" mock game) and open questions.
- **Single player (Dain, 2026-12-02):** story mode is played alone, separate from the shared online world. Story changes (like the 313 East Pearl St WaterTwerks safehouse blowing up) are local to that player and never touch online.
- **The plot is Dain's call.** Build what the outline says; ask him about anything it doesn't cover.
- **Status:** Dain answered the open questions and gave the go to start on 2026-12-13 (see `docs/story.md`). Plan: stage 1 base (Story Mode menu entry, single-player world, Flynn, own save and money, mission runner, cutscenes, phone texts), stage 2 the new mechanics, stage 3 Missions 1-3.
- **Stage 1 (2026-12-13, committed locally, not pushed):** `src/story/mode.js` (`STORY` from sessionStorage `tat-mode`, `switchMode` reloads, `skey()` turns `tat-` keys into `tat-story-` so profile, garage, biz safe and interest are separate; `net.js` `connect()` refuses in story mode, so it's always offline). Menu: Story Mode under Play; in story mode Online / Character are hidden and that button reads Online (back). `cast.js` (Flynn's look, 931 Robin Ct, the driveway), `cutscene.js` (shots with eased camera moves, subtitles, title card, letterbox; Space / Enter / Esc skips; swallows input), `index.js` (runner: yellow F start blip + marker, walk in to start, `run.cut` / `line` / `pass` / `fail`, death fails, failing brings the blip back after 4 s; progress in localStorage `tat-story-progress`), `missions/m1.js` (id `m1a`: intro cutscene, Tim's black pickup, GPS to SouthPark Mall, arrival scene, pass). Street events go quiet during a mission. Flynn's intro lines are placeholders for Dain to rewrite.
- **Stages 2-3 (2026-12-13, committed locally, not pushed):** all of Missions 1-3 are in.
  - Mission 1 has `auto: true`: a new story starts on its intro cut-scene as play begins (spawned at home, no swoop; `autoNext()` in index.js, once a session; after a fail it's the usual marker). Dain 2026-12-13.
  - `missions/m1.js` (id `m1`, Cologne Run): Tim's pickup (getting in plays `backOut`: it reverses down the driveway, then a fade puts it at the light on 41st Ave Dr at 38th St, `LIGHT`, ~1.5 km east of SouthPark; Dain 2026-12-13), Eau Bro (story-only `cologne` interior in `interiors.js`, `props.js` shopfront on SouthPark's north wall, hold-up through `updateRobbery`'s `st.story` branch), Segway guards (`segway.js`), fade to Breeze Market (economy.js renames the Davenport Kwik Shop spot in story mode), Gavin, the vape.
  - `missions/m2.js` (id `m2`, Possum Problems): start moves (Breeze lot, or Gavin's once you're in Geneseo); possum (`kit.js` CRIT `possum`; hits come through `story.shot` / `story.melee`, hooked in main.js `fire()` and `meleeLand()`), carried by the tail, Lisa pulls up and fires him, drive home, Tim inside 931 Robin Ct (scripted people indoors need `w.floorY`), the TV footage and "James Roodhouse Town 5" (`screens.js`, canvas in a TV frame, holds the game's keys), the reveal.
  - `missions/m3.js` (id `m3`, The First Drop): `wait: 390` s of freeplay (`prog.free`) then Tim's text (`M.text`); bricks at the garage, Subpar, Connor, the WaterTwerks van tailing on a breadcrumb trail and the PIT (kinematic), blackout, Crisp, `rage.start({ wreck: false })` fight (Crisp `provoke`d with 4000 hp; beaten after 5 hits), the phone call, +$1,000.
  - `rage.js`: the meter (5 min of freeplay, V = a vape hit, 10 per vape from any corner store's counter), red, rage (x6 melee, faster sprint, fists dent cars), blackout, wreck and a tip-off (2 stars). The yellow bar under the minimap shows it on foot.
  - `cutscene.js`: `each(k, dt)` per shot, `sub(who, text)` for subtitles without a scene, and the camera is kept out of vehicles (`clear`) and, indoors, inside the room (`inRoom`). main.js `camOutOfCars` does the same for the play camera (the see-through truck roof).
  - **Story save on the account (2026-12-13):** every `tat-story-*` browser key goes up as one copy to `storySaves/{uid} = { v, t, d }` (`net.js` `storyPush`: every 20 s if changed, after a mission pass, on pagehide). `src/boot.js` (now the page's module script, then main.js) runs `storyPull` first in story mode: signs in only (no room, no presence), newer copy wins, another account's local copy is set aside (`tat-storybak-<uid>`), 6 s cap; a late or refused answer turns uploads off for the session. Needs the `storySaves` rule published. Tested on the emulator with the real rules (two browsers, same uid; other uid / bad fields refused).
  - Placeholders for Dain: every line of dialogue, the mission names, Gavin's $750, Tim's $1,000 cut, Breeze Market's spot, the TV station "Quad 7".
  - **Story polish (2026-12-13, local, not pushed):** story starts at 10:00; Esc pauses and freezes the world in story mode (`update` skipped, audio suspended), and its pause Online tab shows Go Online / Main Menu (`#storyLeave`); cut-scene cameras stay out of walls (`blocked` in `cutscene.js`, eased reach) and shots without a move drift; `cut.hold(cam, look)` is a fixed camera with no bars or input grab. M1: guards radio dispatch, real cops (`ctx.callCops`), lose them, then a blue arrow over Gavin (`kit.js` `headArrow`) and the vape lesson at Breeze Market (`rage.setLevel`). M2: Flynn throws the possum at Lisa (`ctx.throwAt`); Flynn's room is the blue-bed room at the front upstairs (`ROOM` in m2.js; the old spot was the closet); the news footage and James Roodhouse Town 5 draw on TVs in the house (`screens.js` `screenMesh`, `{ world: true }`). Captions use `--caption` (Chalet-NineteenSixty if installed, else Figtree; Chalet is paid, not bundled).
  - **Checkpoints (Dain, 2026-12-14: "if you fail a mission you just can't continue"):** a mission calls `run.checkpoint(id, data)` at each stage (saved as `prog.cp`); a fail shows MISSION FAILED, waits out the respawn if he died, then `restart()` in `index.js` fades, clears what a half-played stage leaves (cut-scene, TV, rage, room, car, stars) and runs `M.begin(run, id, data)`, which sets that stage up behind the fade (`resume()` in each mission; `ctx.seat(v)` puts Flynn at the wheel, `ctx.eject()` gets him out at once). Quitting mid-mission resumes from the checkpoint next time. M1: truck, mall, door, chase, meet, vape, practice. M2: possum, home, house. M3: garage, back, crisp.
- **Also 2026-12-13 (local):** everyone spawns with fists out; Option / Ctrl + click aims on a trackpad (`padAim`); Loose Ends pays the target if they stay alive 15 minutes of online play with a contract on them (`bounty.js` `SURVIVE`, the target deletes their own bounty, no rules change); phone taxis have a 3-minute cooldown (`phone.js` `TAXI_WAIT`).

- **Unlimited ammo** is `UNLIMITED_AMMO` in `main.js` (the reserve isn't spent; saves still clamp it under the rules' 100000). **Health regen** is `REGEN` in `main.js` (delay, rate, cap).

## Population density (Dain, 2026-12-09, done)

- `src/density.js`: `density(x, z)` from Dain's ranked map (Davenport, Bettendorf, Moline 5; Rock Island, East Moline, Riverdale 4; Silvis, Milan, Le Claire, Port Byron, Geneseo, Panorama Park 3; Colona, Coal Valley and the villages 2; country 1; Moline's south-east fades to 4). Rank to share: 5 = 100%, 4 = 70%, 3 = 45%, 2 = 25%, 1 = 8%. Blended over rings 300 / 600 m out, never below the town's own rank; only the built-up middle of a town counts (East Moline's limits run miles into farmland). Scales walkers (`npc.js`), traffic (`traffic.js`) and parked cars (`manageParked` in `main.js`: deterministic per spot, so every client agrees).
- Rural tiles were measured (2026-12-09): 30 s in the country downloads about 0.2 MB of map (tiles + roads, before the server's compression), against 1.3-2.9 MB in town, and draws far less; nothing worth slimming there.

## Roadmap for this week (Dain, 2026-12-09): notes only, don't start until he says

**Wednesday evening: patches**
- Stop signs are doubled up: fix.
- Skim every model: nothing doubled up, flickering (z-fighting) or weird. Find optimizations that don't cost quality.
- For future updates: when a player first gets on after an update, a pop-up showcases the big new things. (A deliberate exception to "no pop-ups": it's an update showcase, not a tutorial.)

**Thursday: cars and people update** (pushed live as 0.8.00 on 2026-12-10; Dain was given the full rules to publish: `reports`, chat `.indexOn` + the 60 s delete, `prop.m`, mods `smoke` / `xenon`)
- 30+ new cars.
- Every car model heavily improved.
- The mod shop looks much better, with more options.
- An upgrade to add a mod shop to your own garage.
- Better car visual effects and sounds.
- Much better character models and animations for all players.
- Chat no longer saves: each message disappears after a minute (Dain, 2026-12-09). Today `net.js` loads the last 30 on join (`limitToLast(30)`) and prunes to 100; the rules let anyone delete a message only once it's an hour old (`chat/$m` `.write`, `t < now - 3600000`). Needs: skip messages over 60 s old on join (by server time), fade lines out of the chat box after 60 s, have clients delete messages over a minute old, and change that rule to `now - 60000` (rules publish).

**Friday: weapons and apartments update** (pushed live as 0.9.00 on 2026-12-11)
- Done: 15 weapons appended to `WEAPONS` (indices 12-26; models `assets/src/weapons.py`, icons `weapon-icons.js`, hold data `HOLD` / `LONG` in `character.js`, stances `STANCE` in `people/pose.js`), `START_OWNED = [0, 2]` + saved `wo`, `UNLIMITED_AMMO = false`, class weapon wheel (`wheel.js`), `NADE_FUSE = 4`, NPC hit reactions, Geneseo condos (`regions/geneseo.js`), furniture (`furniture.js`, `furnstore.js`, `web/sites/smashley.js`, save `fur`). `net.js` `V09_KEYS` drops `wo` / `fur` and trims ammo to 40 when the rules refuse them.
- Checked headless: every gun fires and hurts, sticky bombs, flame on people / cars / ground, taser, aim and carry poses of every new gun, remote players' new weapons (a fake `net.players` record), furniture + owned weapons surviving a reload, hangar Customize camera, both shop sites at phone width. Not checked: real frame rates, two real browsers.
- Condos in Geneseo.
- Furniture and decor stores, so apartments and garages are fully customisable.
- 15 new weapons, including a minigun and a flamethrower.
- Everyone starts with only a pistol and buys the rest.
- Ammo is limited again and must be bought (`UNLIMITED_AMMO` in main.js).
- Better weapon animations, sounds and effects.
- Better NPC reactions when hurt by weapons and vehicles.
- A longer grenade fuse.

## Done earlier (was the 2026-12-01 priority)

- **Missions start when you walk up to someone, not at random** (done in 0.6.08: the orange ! givers). Today street events and side jobs (`src/events.js`, `src/events/*.js`) start on their own while you walk around. Change them so a mission is offered by a person you approach: a mission-giver standing somewhere in the world (marked on the map/minimap like GTA's mission letters), and walking up to them starts it. No tutorial pop-ups; keys stay in the Controls panel. Keep the 47 event types and the `kit.js` toolkit; story mode will reuse the same approach.

## Roadmap (Dain, 2026-11-25), in no fixed order

1. **E-bikes:** a rideable e-bike vehicle type (bike physics like the motorbike, quiet motor sound, pedal animation), parked and ridden around town, rentable at real bike-share spots.
2. **Much better car models:** redo every car GLB with real proportions and detail: body panels, proper wheels and tyres, lights, interiors, LODs. Keep the parts contract `carmodel.js` expects (seats, doors, lights, sign boxes).
3. **Better animations for everything interactive:** entering and exiting cars, opening doors, robbing, buying at counters, sitting, minigames, phone, climbing, punching, reloading, ragdoll recovery.
4. **Better character models:** bodies, faces, hair and clothes (`src/people/*`, `assets/src/` person builders), while keeping the mix-and-match looks system and its performance.
5. **Enterable landmarks:** finish interiors for the remaining landmarks: Vibrant Arena, Old Main, Circa '21, Deere HQ, Clock Tower, the airport, NorthPark, the Black Hawk lodge and Riverdale HS (see `docs/landmarks-references.md`).
6. **Enterable select houses:** a set of real houses you can walk into (safehouse candidates for story mode), built with the interiors system.
7. **Story mode:** plan the plot with Dain, then build it following `docs/story.md`.

### Future plan: self-hosted game server (Dain, 2026-11-30, saved for later, not started)

- If Firebase can't keep up, move only the live player / car / ambient updates to a Node.js WebSocket server (plain `ws` or Colyseus) on Dain's home desktop PC (32 GB DDR5, probably Windows; ask), reached through Cloudflare Tunnel (`cloudflared`, free, gives a `wss://` address so the HTTPS site can connect, no router ports, hides the home IP).
- Keep Firebase for auth, profiles, admin and chat; fall back to Firebase when the PC is off. Server sends each player only what's nearby and could run the shared peds and traffic itself. Deliver a Windows setup guide, services that start at boot (Node + cloudflared), and a small status page (players online, bandwidth).
- Rough need: 17 players about 2-3 Mbit/s upload. Turn off PC sleep; wired network preferred.
- Alternatives considered: Firebase Blaze (about $1/GB), a cheap VPS (Hetzner about $5/month), Cloudflare Durable Objects.

### Older open items (also on the board)

- Fountain, playground and billboard place kinds; Welcome to Iowa / Illinois bridge signs.
- Tractor and semi-trailer vehicle types; Lock & Dam 15 lock animation; exact Channel Cat landings.
- **0.10.00 activities update (Dain, 2026-12-09; no date yet, after Friday's 0.9.00):** golf, bowling, fishing, the drive-in, tractor pulls, trap shooting at Bi-State Sportsman's in Colona.

### Known limits and loose ends

- Admin moderation (kick, freeze) only works on unmodified clients.
- Shadow-pass shaders and the tracer material aren't prewarmed.
- Licence plate and taxi-sign text use the same fix as the bus sign, which reads correctly in-game ("12 ARNETT AVE"); the plates and taxi sign weren't checked in-game themselves.

## Session status (2026-11-27, end of day)

- **Merged and live before today's playtest:** roadmap items 1-5 (e-bikes, car models, animations, San Andreas people, enterable landmarks; Riverdale HS skipped, outside the map), carjacking (`carjack.js`), combat feel (`combat.js`), take cover (`cover.js`), NPC melee (`npc.js` `brawl`), swimming (`swim.js`), witness police (`wanted.js`, units from real stations, 1 star = arrest), casino / phone-car / store-counter fixes, solid bridge decks with piers, tab-out reconnect, smooth shared cars, the GTA V top-right HUD.
- **Playtest pass (branch `claude/modest-mayer-aphv17`, headless with the Firebase mock):** every vehicle type, all 12 weapons and melee, all 47 street events, witness 911 calls, arrest, cop arrival, store counter and hold-up, bars (drinks, pool, darts, seats, passing out), the Arnett Belle and Isle Casino games, 13 walk-in landmarks, phone apps and car buying, pause and main-menu panels, the admin console (every command), radio, mechanic, taxi side job, Tim's Threads, Arnett Arms, e-bike dock rental, swimming, cover, profile save and reload, and two players (passenger ride, tab-out, the host's cops hitting and busting the other player).
- **Fixed in that pass:**
  - Corner store hold-ups: aim at the clerk (right mouse), or (2026-12-08, Dain plays on a trackpad) press E at the counter with a firearm out; E with fists still opens the counter menu. Bullets now hit everyone inside a room (clerks, bartenders, the casino cashier).
  - The roof helicopter never appeared (the helipad wanted a 25 m OSM roof; the towers are landmark models now). `landmarks.js` `buildHelipad` takes the tallest flat roof from 15 m up that fits the pad and the stair hut.
  - Cop melee (`police.js` `officerStep`; synced as cop record fields 15-16; lands through the `hit` event): at 1 star a suspect who won't stand still is shoved down and cuffed, from 2 stars it's a pistol-whip. Officers jog after a walking suspect.
  - A broken-into station cruiser leaves its spot empty (`s.gone`) until everyone has left.
  - Bridge piers have collision (`pier` boxes, skipped by height-less pushes so people on the deck aren't shoved).
  - Arnett Auto ring: after the mod shop, E gets you out (superseded 2026-12-08 by the drive-in mod shops, `src/modshop.js`).
  - Casino and bar games fit 640-780 px tall windows; main-menu Controls descriptions were pushed out of sight; the feed showed through shop menus; the window smash is a side-on elbow; no crouch prompt; README and Credits cover the whole Quad Cities.
- **Checked, left alone:** `tools/scan-solids.mjs` lists 12 landmark boxes on OSM service lanes (Express Lane forecourt, Camden Park path, convention centre drive, alleys). They match the models, and traffic doesn't use service lanes.
- **Not verified:** anything with two real browsers or real frame rates (headless renders at about 1 fps); plane take-off (the parked prop plane crashed on the apron in the test); a boat hitting a pier mid-river (few piers stand in open water); how the new smash pose looks beyond headless shots.
- **Still open:** river banks are slopes, so climbing out needs a quay wall; two players breaking into the same car each run their own copy; alarm timing on remote screens is local.
- **Dain:**
  - Publish the `database.rules.json` from the earlier session if that's not done yet (no rules change today).
  - Run `cd tools && npm run checks` on the Mac (scan-placement passes here; check-roads needs `tools/cache`).
- The dark-blue box in headless screenshots is a quirk of headless software rendering (Dain doesn't see it).
- Blender 5.2.5 is installed in the cloud container at `/opt/blender-dl`; scripts read the repo root from `TAT_ROOT` (`TAT_ROOT=$PWD/ blender -b -P assets/src/<script>.py`).
