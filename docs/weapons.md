# Weapon balance (Phase 4 of the studio review, 2026-12-20)

From the review's CMB-12 / CMB-IDEA-3: the Minigun killed in 0.27 s, the Carbine and Auto Shotgun were far ahead, and the
SMG / Micro SMG barely mattered. Range used to be a hard wall (full damage out to `range`, nothing past it).

## The roles

- **Pistols** (Pistol, Heavy Pistol, Revolver): all-rounders, a bit weaker past 30-40 m.
- **SMGs** (SMG, Micro SMG): the strongest guns up close after the shotguns, quick to handle, weak at range.
- **Rifles** (Rifle, Carbine, LMG): mid range. The Carbine is the quicker kill close in, the Rifle keeps its damage
  further out, the LMG is the big-magazine heavy one.
- **Shotguns** (Shotgun, Sawed-Off, Auto Shotgun): brutal close, weak far.
- **Marksman Rifle, Sniper**: long range, no falloff, headshots x3.
- **Minigun**: winds up for 1.1 s before it fires (was 0.55 s), very strong once it's going, but not instant.

## The numbers (`WEAPONS` in `src/main.js`, `fallMul` / `zoneMul` in `src/combat.js`)

- `fo: [start, end, min]`: full damage out to `start` m, then down in a straight line to `min` x at `end` m and beyond
  (up to the weapon's range, where a shot still stops). No `fo` = full damage all the way.
- `hs`: headshot multiplier (the default is 2.5, `ZONE_MUL.head`).
- Falloff is worked out by the shooter's game (`applyHit`, from the hit's distance), on players, townspeople and
  officers alike. It only ever lowers damage, so the receiver's cap (`hitCap` in main.js, from the weapon's `dmg`, and
  `hs` when it's over 2.5) still passes every real hit.

| Weapon | dmg (was) | rate /s (was) | fo | hs |
|---|---|---|---|---|
| Pistol | 22 | 3.5 | 25, 70, 0.6 | 2.5 |
| Heavy Pistol | 32 | 2.8 | 30, 80, 0.6 | 2.5 |
| Revolver | 52 | 1.5 | 40, 110, 0.65 | 3 |
| SMG | 14 (9) | 12 | 15, 45, 0.45 | 2 |
| Micro SMG | 12 (8), price $400 ($550) | 15 | 10, 35, 0.4 | 2 |
| Shotgun | 11 x 8 | 1.1 | 8, 30, 0.25 | 2.5 |
| Sawed-Off | 13 x 10 | 1.7 | 5, 18, 0.2 | 2.5 |
| Auto Shotgun | 8 (9) x 7 | 3 (4) | 7, 25, 0.25 | 2.5 |
| Rifle | 34 | 5 | 50, 150, 0.6 | 2.5 |
| Carbine | 26 (30) | 7 (8) | 40, 120, 0.55 | 2.5 |
| LMG | 22 (26) | 10 (11) | 40, 120, 0.55 | 2 |
| Minigun | 10 (18), spin-up 1.1 s (0.55) | 30 | 30, 100, 0.5 | 2 |
| Marksman Rifle | 72 | 2.2 | none | 3 |
| Sniper | 95 | 0.7 | none | 3 |

## Time to kill

A full-health player with no armour, every shot (and every pellet) landing on the body, standing still, no regen. A
player takes dmg x 1.8 (`PVP_MUL`, shooter side) x 0.38 (`damageMe`) = 0.684 x dmg on the body. Seconds from the first
shot (the Minigun's include its spin-up), shots needed in brackets; a reload is counted when the magazine runs out.
Worked out by a script from these numbers; the per-hit damage formula is the one the review measured in game.

| Weapon | 10 m before | 10 m after | 30 m before | 30 m after | 60 m before | 60 m after |
|---|---|---|---|---|---|---|
| Pistol | 1.71 s (7) | 1.71 s (7) | 1.71 s (7) | 1.71 s (7) | 1.71 s (7) | 2.57 s (10) |
| SMG | 1.33 s (17) | 0.83 s (11) | 1.33 s (17) | 1.17 s (15) | 1.33 s (17) | 1.92 s (24) |
| Shotgun | 0.91 s (2) | 0.91 s (2) | 0.91 s (2) | 6.35 s (7) | out of range | out of range |
| Rifle | 0.80 s (5) | 0.80 s (5) | 0.80 s (5) | 0.80 s (5) | 0.80 s (5) | 0.80 s (5) |
| Sniper | 1.43 s (2) | 1.43 s (2) | 1.43 s (2) | 1.43 s (2) | 1.43 s (2) | 1.43 s (2) |
| Revolver | 1.33 s (3) | 1.33 s (3) | 1.33 s (3) | 1.33 s (3) | 1.33 s (3) | 2.00 s (4) |
| Heavy Pistol | 1.43 s (5) | 1.43 s (5) | 1.43 s (5) | 1.43 s (5) | 1.43 s (5) | 2.14 s (7) |
| Micro SMG | 1.20 s (19) | 0.80 s (13) | 1.20 s (19) | 1.53 s (24) | 1.20 s (19) | 2.00 s (31) |
| Sawed-Off | 0.59 s (2) | 0.59 s (2) | out of range | out of range | out of range | out of range |
| Auto Shotgun | 0.50 s (3) | 0.67 s (3) | 0.50 s (3) | 3.33 s (11) | out of range | out of range |
| Carbine | 0.50 s (5) | 0.71 s (6) | 0.50 s (5) | 0.71 s (6) | 0.50 s (5) | 0.86 s (7) |
| Marksman Rifle | 0.91 s (3) | 0.91 s (3) | 0.91 s (3) | 0.91 s (3) | 0.91 s (3) | 0.91 s (3) |
| LMG | 0.45 s (6) | 0.60 s (7) | 0.45 s (6) | 0.60 s (7) | 0.45 s (6) | 0.70 s (8) |
| Minigun | 0.82 s (9) | 1.57 s (15) | 0.82 s (9) | 1.57 s (15) | 0.82 s (9) | 1.70 s (19) |

Not in the table: shotgun pellets spread (at 30 m far fewer land), aim spread and recoil, armour (100 armour about
doubles every number), headshots.

## Explosions (review CMB-02)

A blast's damage to a player (before the x0.38) is 290 within 1.2 m of the body's middle (x sqrt(size)), then falls off
with the square of the distance to nothing at the blast's edge (7.5 m x sqrt(size)): `blastHurt` in main.js
(`BLAST_HURT`, `BLAST_CORE`), still shaded 85% by a wall (Phase 3's `blastShade`).

| Distance from the body's middle | 0-1.2 m | 2 m | 3 m | 4 m | 5 m | 6 m |
|---|---|---|---|---|---|---|
| Before (140 x (1 - d / 7.5) x 0.38) | 53-45 | 39 | 32 | 25 | 18 | 11 |
| After | **110 (kills)** | 84 | 56 | 34 | 17 | 6 |

A rocket in the chest, a grenade or sticky at someone's feet (about 0.9 m from the body's middle) or a tank shell kills a
full-health player without armour; with full armour they live on about 33 health.
