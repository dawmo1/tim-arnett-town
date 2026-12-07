# Combat

Code: `src/combat.js` (feel, hitboxes, spread, melee combos, hit reactions) and the combat section of `src/main.js`
(`aimRay`, `raycast`, `applyHit`, `fire`, `damageMe`, the `hit` event, lock-on in `findLockTarget` / `lockPos`).
Police tuning lives in `police.js` (`COPS`) and is not part of this file.

## Combat pass 2026-12-07

Dain: "Make combat for pvp and pve way better it feels weird right now with shooting and hitboxes and everything".

| Problem found | Fix | Why |
| --- | --- | --- |
| People were two spheres: body at 1.05 m (r 0.48), "head" at 1.72 m (r 0.26). Nothing below ~0.57 m could be hit, and the head sphere sat mostly above the real head (head bone at 1.52 m, top ~1.75 m). Crouch (remote players), swimming, bikes, knocked-down people and NPC poses were ignored. | `combat.rayPerson`: capsules along the skeleton (torso, arms, thighs, shins) plus a head sphere, read from the bones' world matrices (last frame's pose, i.e. what was drawn). A broad-phase sphere round the hips skips anyone the ray misses. People whose skeleton isn't drawn fall back to stacked capsules from the feet up. | Hits land where the body is on screen, in every pose. |
| Headshot x2 on players, x2.5 on townspeople and officers; no limb zone. | `combat.ZONE_MUL`: head x2.5, body and arms x1, legs x0.75, the same for everyone. | Consistent rules for PvP and PvE. |
| PvP time-to-kill: `damageMe` takes 0.45 of every hit, so a pistol needed ~11 body shots on a player but 2 on a townsperson. | Player-sourced gun and melee hits are scaled by `combat.PVP_MUL` (1.8) before they're sent: pistol ~6 body / 3 head shots, rifle ~4 body. | Police and NPC damage to players is unchanged (the police tuning depends on the 0.45). |
| A PvP hit that had blood and a hit marker on the shooter's screen could do nothing: the victim re-ran the cover check against the shooter's position. | The shooter's ray is the authority (trusted client): `hit` events with `g` and `hy` skip `shotBlocked`. On the shooter's side, someone crouched behind cover (`coverLow`, ducked hostile NPCs, officers in cover) is checked with `cover.blocksAt`, and the round stops in the cover (new hit kind `cover`, sparks / dust). | Shooter decides on what they saw; the victim sees it apply on arrival. |
| The shot came from the camera: the over-the-shoulder camera sees past a corner your body is still behind. | After the crosshair ray, a wall between the gun (or the chest when the gun is inside the wall) and the hit point stops the round there. | No shooting through the corner you hide behind. |
| Spread jittered each axis (a box, corners 1.7x further than the sides); aimed first shots were as wide as later ones. | `combat.coneDir`: a centre-weighted cone; `spreadMul` aimed base 0.6 (was 1), more bloom per shot. The crosshair ticks now sit at the real cone edge. | Aimed taps go near the dot, spraying still spreads. |
| A semi-auto click while the gun was cycling was dropped. Automatics fired at most once a frame (slower on slow computers). | Clicks are buffered for 250 ms; an automatic fires up to 3 due shots in one frame. | Responsive pistol / shotgun; the real rate of fire at low fps. |
| Lock-on aimed at feet + 1.2 m (over a crouched target's head), and pulled the view back from any fine adjustment, so you couldn't move up to the head. | Locks onto the chest bone; small mouse moves become an offset on the target (limited to the body) that the lock keeps; a hard pull still breaks it. | Sticky but steerable aim assist. |
| No kill confirmation in PvP (hit marker always "hit"). | A remote player dying within 3 s of our hit shows the kill marker and sound. Headshots flash the marker gold (`#crosshair.head`). | Feedback. |
| No damage direction. | `ui.hurtFrom`: a red arc round the crosshair pointing at the source, from players (`sx/sz` now sent with gun and melee hits), the police (local and remote) and NPC gunmen / brawlers. The flinch goes away from the shooter, at the height the hit landed (`hy`). | You can tell where you're being shot from. |
| Officers: blood at a fixed y = 1.2 (wrong on hills), flinch at a fixed height, the kill sound read `u.dead` which a non-host doesn't have yet. | Blood and flinch at the hit point; kill sound also on `predDown`. | |
| Remote players' tracers started at a guessed point beside them. | From their gun's muzzle as drawn. | |

Network: the `hit` event gains optional `hy` (hit height above the victim's feet), `sx/sy/sz` on PvP gun and melee hits,
and `m: 1` on melee (never blocked by cover). Older clients ignore them; an older shooter's hits are still cover-checked
and do the old (lower) PvP damage.

Not done: lag compensation beyond "what the shooter
saw" (the remote is drawn ~0.1 s behind; that's the trusted-client trade-off).

## In a vehicle (2026-12-07)

Dain: "I shouldnt be getting killed this easily when in a tank or in any vehicle". Every police, townsperson and remote
gunshot went straight to `damageMe` whatever you sat in (police `damagePlayer`, npc `hitPlayer`, the `hit` event), and a
blast hit the crew at full strength (a rocket beside a tank took 63 HP off its driver). Now (`shotThroughVeh`,
`blastThroughVeh`, `throughGlass` in `main.js`):

| Seat | Gunfire | Blast |
| --- | --- | --- |
| Tank, fighter jet | all into the hull (tank x0.02, jet x0.25 of a car's share); the crew dies when it blows up | none |
| Car, van, truck, bus | `glassChance` 0.2 (x0.25 bulletproofed) goes through a window at 0.8 damage; the rest is 0.3 x dmg on the car (engine dies, burns, blows up) | x0.35 |
| Helicopter, plane, convertible | glass 0.35 / 0.45 | x0.6 |
| Motorbike, scooter, e-bike, boat | as on foot | full |

Blasts on vehicles (`blastVehicle`): helicopters x3, the tank x1.6 (about 6 rockets on the hull, 2-3 shells or
missiles); a car pushed past -0.8 x its hp blows up at once. A vehicle blowing up kills whoever is inside (all but
bikes and boats; before, cars only did a blast's 63 HP).
PvP: our round hitting another player's car in the window band (above 0.55 x its height) goes through at them with
`glassChance` x 2.5 (a sedan: 1 in 2); sent as a `hit` with `wg: 1`, which the receiver doesn't shield again.
