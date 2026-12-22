# Handling: per-class targets and measured numbers

The driving tuning pass of 2026-12-20 (studio review Phase 4: DRV-01, -02, -04, -05, -09, IDEA-1, -2, -3).
Arcade, GTA V style: still quick and responsive, but each class feels like what it is.

**2026-12-22:** steering and speed turned up again (players: "any turn past 30 mph is very hard"): `LAT_K` 1.6, `TURN_K` 1.45, `BIKE_LOCK`, `SPEED_K` 1.12, `ACC_K` 0.58. The bands in the bench were moved to match; the tables below are the older numbers. A sedan turns 90 degrees at 30 mph in 23 ft (was 33), a motorbike in 19 (was 29).

## How to measure

`node tools/handling-bench.mjs` drives every wheeled type through the same tests on flat tarmac with
`src/handling.js` `driveCore`, the exact function `vehicles.js` `stepVehicle` runs for anything on wheels (only the
world part, ground height, walls and body lean, is left out). Before this pass the bench drove `driveStep`, which the
game never called (DRV-02); that code is gone. Options: `--dt=1/20`, `--brakes=0-3` / `--engine=0-4` (mod-shop
levels), `--json`, and type names or indexes. The last column flags anything outside its class band below.

- **0-100**: seconds from a standstill, full throttle.
- **Stop**: metres from 100 km/h (or the top speed if lower) to a standstill, brake held.
- **Lat g**: the most sideways g at 80 km/h (or 80% of top), full lock, 60% throttle, over 2 s.
- **Kept**: speed left after those 2 s, as a share of the entry speed (over 100% = gaining speed mid-corner).
- **Turn R**: turning radius at 15 km/h on full lock.

In the game (2026-12-20, headless, flat ground in Davenport, the real `stepVehicle` called step by step): 0-100,
stop, turning radius and lateral g matched the bench to the decimal for sedan, sports car, bus, SUV, pickup,
supercar, sport bike, police car and interceptor, old build and new. A soak-bot drive at up to 140 km/h on real streets
ran clean. A 3-star chase driven by the soak bot was inconclusive in both builds (the bot ends up out of the car within
seconds to a minute, old build too): police keeping up is from the chase sim below, not a real chase.

## Targets (the class bands in the bench)

| Class | Examples | 0-100 s | Stop from 100 m | Lat g at 80 | Turn R m |
|---|---|---|---|---|---|
| Super | Supercar, Grand tourer | 2.5-3.2 | 24-30 | 1.6-2.2 | 4.2-6 |
| Sports | Sports car, Interceptor, Hot hatch, Rally, Electric sedan, Coupe | 2.8-5 | 25-33 | 1.4-2.0 | 4.2-6 |
| Muscle | Muscle car, Pony car, '70s muscle | 3-5 | 26-35 | 1.2-1.7 | 4.6-6.5 |
| Car | Sedan, Hatchback, Compact, Police car, wagons, cruisers | 4.5-9.5 | 28-38 | 1.1-1.6 | 3.6-6 |
| SUV / pickup | SUV, Pickup, Minivan, Crossover, Off-roader, Monster truck | 4.5-9 | 29-40 | 1.0-1.5 | 4.6-7.5 |
| Van | Van, Limo, Hearse, Cargo minivan, High-roof van | 6.5-11 | 30-42 | 0.9-1.35 | 5-9 |
| Truck | Truck, Tow truck, Ambulance, Semi, box trucks | 7+ (0-60 5-9) | 34-55 | 0.7-1.15 | 6-12 |
| Bus | City bus, School bus, Garbage truck, Fire truck, shuttles | 9+ (0-60 5-10) | 34-55 | 0.6-1.0 | 8-13 |
| Bike | Motorbike, Sport bike, Dirt bike, Cruiser, Scooter | 2.4-9 | 26-38 | 1.2-2.0 | 1.5-4 |

For scale: a real family sedan does 0-100 in 8-9 s and stops from 100 in 36-40 m; GTA V's everyday cars are about
4-7 s and 25 m. Before this pass every road car beat a real supercar off the line (sedan 2.5 s, supercar 1.15 s),
stopped from 100 km/h in 6-15 m (3-6 g), held 2.3-6.3 g in corners and turned round in half its real circle.

## Measured (node bench, dt 1/60; before = the build before this pass, Phase 3 included)

| Type | 0-100 s before → after | Stop m before → after | Lat g before → after | Kept before → after | Turn R m before → after |
|---|---|---|---|---|---|
| Sedan | 2.48 → 5.92 | 11.3 → 31.6 | 3.05 → 1.29 | 112% → 86% | 2.9 → 5.4 |
| Hatchback | 2.48 → 6.17 | 11.3 → 31.1 | 3.22 → 1.38 | 110% → 87% | 2.6 → 4.8 |
| Police car | 2.28 → 5.33 | 10.6 → 29.2 | 3.30 → 1.52 | 114% → 84% | 2.7 → 5.6 |
| SUV | 2.72 → 6.67 | 12.2 → 32.2 | 2.81 → 1.16 | 109% → 86% | 3.1 → 5.6 |
| Pickup | 2.72 → 7.28 | 12.2 → 33.7 | 2.67 → 1.06 | 111% → 87% | 3.2 → 6.4 |
| Minivan | 3.02 → 7.83 | 13.3 → 32.7 | 2.67 → 1.22 | 106% → 87% | 3.1 → 5.8 |
| Van | 3.40 → 9.25 | 14.5 → 34.3 | 2.31 → 1.09 | 105% → 85% | 3.5 → 6.3 |
| Limo | 3.40 → 8.63 | 14.5 → 35.2 | 1.99 → 1.03 | 108% → 90% | 4.2 → 8.7 |
| Muscle car | 1.53 → 3.27 | 7.5 → 30.4 | 3.98 → 1.44 | 138% → 92% | 2.8 → 5.6 |
| Sports car | 1.38 → 2.92 | 6.8 → 28.1 | 4.73 → 1.98 | 140% → 86% | 2.4 → 4.9 |
| Interceptor | 1.53 → 3.25 | 7.5 → 27.9 | 4.36 → 1.67 | 134% → 91% | 2.6 → 5.5 |
| Grand tourer | 1.25 → 2.82 | 6.2 → 27.2 | 5.05 → 1.76 | 147% → 93% | 2.4 → 5.1 |
| Supercar | 1.15 → 2.62 | 5.7 → 26.7 | 5.35 → 1.98 | 152% → 88% | 2.4 → 5.0 |
| Sport bike | 1.25 → 2.62 | 6.2 → 31.0 | 6.28 → 1.47 | 132% → 99% | 1.8 → 2.7 |
| Motorbike | 1.53 → 3.27 | 7.5 → 30.6 | 5.12 → 1.55 | 124% → 91% | 2.0 → 2.7 |
| Truck (0-60) | 2.42 → 5.22 | 15.4 → 30.7 (from 90) | 1.81 → 0.91 | 102% → 86% | 4.0 → 8.1 |
| Semi truck | 5.40 → 14.7 | 20.1 → 45.7 | 1.67 → 0.80 | 97% → 83% | 4.7 → 8.1 |
| City bus (0-60) | 3.40 → 7.67 | 15.5 → 26.6 (from 79) | 1.24 → 0.75 | 100% → 87% | 5.2 → 11.8 |
| Garbage truck (0-60) | 3.40 → 10.2 | 15.5 → 23.0 (from 72) | 1.24 → 0.70 | 100% → 86% | 5.2 → 10.0 |
| Fire truck (0-60) | 2.82 → 6.03 | 18.5 → 39.7 (from 94) | 1.40 → 0.73 | 101% → 90% | 5.3 → 10.9 |
| Rollback (0-60) | 2.60 → 5.52 | 18.7 → 39.3 (from 97) | 1.73 → 0.84 | 99% → 87% | 4.4 → 9.4 |
| Airport shuttle (0-60) | 2.60 → 4.42 | 18.7 → 39.4 | 1.86 → 0.90 | 98% → 88% | 4.1 → 8.1 |

Top speeds are unchanged (they come from each type's `max`). Mod-shop brakes now add 10% a level (was 20%: Race
brakes take a sedan from 31.6 m to about 24.5 m). The full table for every type: run the bench.

DRV-09, types that were mechanically identical:
- **SUV / Pickup:** Pickup acc 12 → 11, max 31 → 32, grip 6.8 → 6.6. Now 6.7 s vs 7.3 s, 112 vs 116 km/h, 1.16 vs 1.06 g.
- **City bus / Garbage truck:** Garbage truck acc 6 → 5, max 22 → 20. 0-60 7.7 s vs 10.2 s, 79 vs 72 km/h.
- **Rollback / Airport shuttle:** Shuttle acc 7.5 → 9, max 27 → 29. 0-60 5.5 s vs 4.4 s, 97 vs 105 km/h.
- Sedan and Taxi stay the same car on purpose.

## The model (src/handling.js)

- Acceleration: `acc x ACC_K`, tapering to `(1 - TAPER)` of that at top speed, and cut by up to `CIRCLE` when the tyres
  are already at the sideways limit (a traction circle, so full throttle mid-corner doesn't gain speed).
- Braking: `brakeOf(T)` = (4.2 + grip) m/s² x a weight factor (x0.88 bikes), x `brakeMul`, x `BRAKE_G`. Never from the
  engine (the old brake was acc x 2.4, so the fastest cars stopped hardest).
- Cornering (DRV-IDEA-2): the turn rate the steering asks is held under what the tyres carry sideways, `latGOf(T)`
  (0.26 x grip - 0.52 g, x feel, x a weight factor, x0.92 SUVs / pickups, x0.85 bikes), through a soft limit
  (`tanh`), so at the limit the nose runs gently wide. Weight transfer: braking raises that limit up to 20% (brake into
  a corner and it turns in), power lowers it up to 15%. Rear-drive cars without traction control (sports, muscle,
  monster, drift coupe) on more than half throttle get up to 12% more turn and a looser rear: the tail steps out a
  little and the countersteer assist catches it. A turn near the limit costs speed (`CORNER_DRAG`).
- Turning circle (DRV-05): at low speed the turn is no tighter than `wheelbase / TAN_LOCK` (wheelbase 0.6 x length).
- The handbrake keeps its Phase 3 numbers and ignores the sideways limit (the tail comes round).
- Police (`v.mode === 'cop'`) get `COP_ACC` x1.2 pull and `COP_GRIP` x1.15 grip; police.js and emergency.js brake for
  the turns on their route ahead with `cornerSpeed()` (with real grip limits a computer driver that didn't brake ran
  13-27 m wide at junctions, into buildings in the game).

Main tuning values (top of `src/handling.js`): `ACC_K` 0.5, `TAPER` 0.5, `BRAKE_G` 1, `LAT_K` 1.05 (steering response `gripK` = grip x 2, was 1.4; the ask drops 35% at top speed, was 45%: Dain 2026-12-21 "rough and slow"), `TAN_LOCK` 0.57,
`CORNER_DRAG` 0.07, `CIRCLE` 0.5, `COP_ACC` 1.2, `COP_GRIP` 1.15. Per type: `acc`, `max`, `turn`, `grip`, `mass`, and
the optional overrides `brake` (m/s²), `latG` (g), `wb` (m), `brakeMul`.

## Police keeping up

`cornerSpeed` and the cop multipliers were checked with a chase sim (a bot in a fast car on an 8 km street course of
straights and junction turns, a cruiser 150 m behind driven by police.js's car logic: same inputs, 88% pedal, 90% top
speed). Gap at the end, before → after: Sports car vs Police car 3.0-3.2 km → 2.0-2.2 km; vs Interceptor 1.5-1.7 km →
0.6 km; Supercar vs Interceptor 2.1-2.4 km → 1.0 km; Sedan vs Interceptor caught in 18-50 s both ways. A cruiser can't
outrun a sports car on its own now either (it never could: 33 vs 46 m/s top speed), but it loses ground about a
third slower, and the cops' spawns, roadblocks and spikes do the rest. Path tracking: the cruiser's worst distance off
the route was 4-7 m before, 13-27 m with the new grip and no corner braking, 4-5 m with `cornerSpeed`.

## Plane landing aid (DRV-IDEA-3)

Low (under 180 m) and slow (under 2.4 x stall) in a plane, the dial shows the sink rate (green under 55% of what the gear
takes, amber under 85%, red above: the crash limit is 6.5 m/s, 7.5 for the jet), and when lined up within ~35° of a
runway (Quad City International's 9/27, plus any runways the map lists) its distance, a steer cue towards the centreline
and HIGH / ON PATH / LOW against a 3° glide path to 250 m past the threshold (`planes.js` `approach`, `ui.js`
`setSpeedo`). Rollout: with the throttle closed the plane slows at 1.2 m/s² (was 0.4) and S brakes once the lever is
under 15% (it waited for exactly 0). Crash thresholds unchanged.

## Steering, round 2 (2026-12-21)

`TAN_LOCK` 0.68, `TURN_K` 1.25 (the wheel asks for more turn), the ask falls 25% by top speed (was 35%), the soft cornering limit `STEER_GRIP` 1.12x `latGOf`, yaw response grip x 2.5. Steady latG is now about 12-15% over the real-car bands in the bench (on purpose: Dain found the steering slow); turning radii are 10-15% tighter. Sedan: turn radius 4.5 m, 1.57 g (was 5.3 m, 1.37 g).
