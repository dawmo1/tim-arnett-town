# Running Tim Arnett Town V

Notes for whoever runs the server and works on the code. The player-facing page is the [README](../README.md); the full handoff for development is [CLAUDE.md](../CLAUDE.md).

## Server setup (already done once)

The game uses Google Firebase (anonymous and email/password sign-in plus Realtime Database). [`src/firebase-config.js`](src/firebase-config.js) holds the web config; with `null` there the game runs in solo mode. The security rules are in [`database.rules.json`](database.rules.json): after changing them, paste the file into **Realtime Database → Rules** in the Firebase console and click **Publish**. Keep anonymous-account auto clean-up off, because saves are keyed by the anonymous account. The config values aren't passwords: they're meant to be in the website's code, and the rules keep it safe.

## Admin console

Press **~** and type the admin code to unlock the admin commands (`help` lists them, `help <command>` explains one). Wherever a command takes a **[player]** you can type a name (any case, or just the start of it; put a name with spaces in "quotes"), the **#number** from `players`, a uid (6+ characters), `me`, or `all` (everyone else online; not for kick). Tab completes command and player names.

- **On you or another player:** `god`, `heal`, `armor`, `money [player|all] <n|+n|-n>` (set, add or take cash), `give <player|all> <n>`, `weapons`, `wanted [player|all] <0-5>`, `neverwanted`, `speed [player|all] <mult>` (on-foot speed), `superjump`, `boost` (nitro and a launch for the car they're driving), `kill`, `reset` (all of their cheats off); `god`, `neverwanted`, `superjump` and `freeze` take an optional on / off.
- **Moving people:** `tp <x z | waypoint | place | player>`, `tp <player> <player|me>`, `goto <player>`, `bring <player|all>`, `spectate <player>`, `freeze <player|all|time>`, `unfreeze <player|all>`, `kick <player> [reason]`.
- **Just you:** `noclip`, `gravity`, `car <type>`, `fix`, `flip`, `explode`, `killpeds`, `clearcops`, `cleartraffic`, `places <text>`.
- **Everyone:** `time`, `weather`, `slowmo` (game speed), `announce`, `clearchat`.
- **Info:** `players` (numbered, with uid and where they are), `netinfo` (shared traffic on or off, your group and who runs its police, mirrored people and cars, data received), `pw <account | list>`.
- **Car pictures** (players' own uploaded decal images, which everyone sees): `decalimg near` (the picture ids on cars around you), `decalimg list <player|uid>`, `decalimg del <picture id|player|uid>` (cars wearing a deleted picture show their paint there).

## Bandwidth

The database bills by downloaded data (the free Spark plan includes 10 GB a month and 100 players connected at once). Each player only gets the full detail for what's around them (within about 600 m to 1.2 km), so a group of 17 players all in the same few blocks uses roughly 0.5 GB an hour (it used to be about 3.3 GB), and players spread around the map use far less. You can check usage in the Firebase console under **Realtime Database → Usage**.

## Run it on your own computer

```bash
python3 tools/serve.py 8765
```

Then open http://localhost:8765. Use two different browsers to test online play (two tabs of the same browser are the same player, and the game allows one tab at a time).

## How it works

- Plain HTML + JavaScript with no build step. Libraries are bundled into `vendor/` (three.js for 3D, Rapier for ragdoll physics), so the game itself loads no code from CDNs (the Firebase SDK comes from gstatic.com and the Pricedown font from cdnfonts.com). To update them: `cd tools && npm install && npm run vendor`.
- **The map** is baked once from OpenStreetMap and open elevation data by `tools/build-map.mjs` into `data/`: 200 m tiles (ground heights and land use, building footprints, trees, parking spots), the road graph in 2 km chunks loaded on demand (lanes, one-ways, signals, stop signs, names, bridges), the railways and a low-detail overview. It covers the whole Quad Cities region: Davenport, Bettendorf, Le Claire, Port Byron, Rock Island, Moline, East Moline, Milan, Silvis, Colona, Coal Valley and Geneseo, with every river bridge drivable. The game streams tiles around you (a small first load, the rest in the background) and builds each one a few milliseconds per frame. To rebuild it: `cd tools && npm install && npm run fetch && npm run map`.
- **Graphics settings:** Low (no shadows or bloom, shorter view, fewer cars and people) is meant for school Chromebooks; Auto drops a level if the game runs slowly. **Dynamic resolution** (on by default) draws a little less sharp for a while when the graphics card can't keep up, before Auto drops a whole level.
- **Online data:** the map is cut into 600 m squares. Your full-detail position goes into your square and you listen to the 3 by 3 squares around you, so you get everyone near you in full and everyone else only every few seconds (enough for the map and the player list). Nothing is sent while you stand still, and moving players and cars only send an update when the others' guess (where you'd be at your last speed and turn) would be off, at most 10 times a second. Cars, planes (with pitch and bank), the tank's turret, the jet's gear, afterburner and missiles, and car mods (paint, rims, tint, neon, ride height, plate) sync the same way. Minigames, the phone, being drunk and broken props stay on your own screen. The player who started playing first runs the police for everyone near them; if they leave, the next player takes over.
- **Townspeople and traffic:** alone, your browser runs the people and cars around you. When other players are near (a group of players within about 1.2 km of each other), the player who started first runs them for the whole group, around every player in it, and the others show that player's people and cars: the same person is rebuilt from a number (their look, clothes, props and dog), and after that only their moves are sent, when they change direction, stop, run, fall or die. Parked cars come from the parking spot itself, so they're the same everywhere without sending anything. A car you crash into or steal becomes a normal shared car, as before. Traffic lights, trains, barges, time and weather run on a shared clock, so everyone sees the same thing.
- It trusts each player's own computer, which is fine for friends but not cheat-proof.

