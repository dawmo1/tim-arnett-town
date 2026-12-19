# Heists: blueprint (Dain's answers, 2026-12-18)

Online only. First heist: the bank vault in the Davenport Bank Building. Not built yet.

## Who and when

- Crews only. The leader or an officer starts a heist in the phone's Crew app (a new Heists tab).
- 2-4 players: crewmates, and allies' members too.
- A crew can finish one every 4 hours, counted from the last finale that paid out.
- Free for all: there are no fixed roles. Each task (cut the power, drill, watch the hostages, drive) goes to whoever does it.

## The bank

- The Davenport Bank Building (1927 tower, W 3rd St at Main, downtown's tallest), under a parody name.
- The lobby and the vault are built as a room under the door, like the other interiors. Research the real lobby before modelling it.

## Setups (any crewmate, solo or together, any order)

1. **Getaway car:** steal a particular fast car from a guarded lot and park it at the crew's hideout spot near downtown. In the finale it waits by the bank's back door.
2. **Drill:** raid a construction site (or a hardware truck on the move) for the vault drill. Guards fight back, and there's a chance of a tip-off.
3. **Scout the bank:** walk in and take phone photos of the cameras, the guards, the power box and the vault door. A quiet finale needs this one; the photos mark the guards and cameras on the map.

Setups are saved for the crew. A failed finale doesn't lose them.

## Planning (Crew app, Heists tab)

1. Pick the approach: **quiet** or **loud**.
2. The leader sets each player's cut and the treasury's share.
3. Players ready up. A player has to be online and within about 1 km of the bank to join.
4. Launch.

## Finale

- **Quiet:** cut the power box in the alley (hold E) to kill the cameras. Get past the guards: they have sight cones, crouching shortens how far they see, and being spotted fills a suspicion meter. Drill the vault (about 90 s; the drill jams now and then, and E restarts it). Fill the bags, then leave by the back. 2 stars as you leave. If you're spotted or the alarm goes off, it turns loud: 4 stars.
- **Loud:** storm the lobby and keep the hostages down (aim at them, or they run or call it in). 4 stars at once, with SWAT and a helicopter. The drill takes about 120 s while the police close in. Fill the bags and fight your way out to the getaway car.
- **Loot:** each player carries a cash bag, which means slower movement and no sprinting. A dropped bag can be picked up. A bag on a dead player is lost if nobody grabs it before it's gone.
- **Drop-off:** a hideout 2-3 km away (one of a few spots). It opens once the stars are gone. Deliver the bags there.
- **Only the police** are against you; rival crews aren't involved.

## Money

- About $300k-$600k in total. It depends on how much is taken from the vault, on the approach (quiet pays more) and on bags lost on the way.
- At the drop-off, the treasury share goes into the crew treasury, and each player's cut goes into their own bank.

## Failing

- Failing means everyone in the finale is dead or busted at once, or every bag is lost.
- The setups are kept, and the crew can try the finale again after 30 minutes.

## Building notes

- Shared state: `rooms/WORLD/heist/{cid}` (setups done, approach, cuts, players, finale stage, bags). New rules are needed: officers write the plan, the treasury share is tied to the payout like the crew business deliveries, rate stamps go under `rl/`, and cases go in `tools/rules-test.mjs`.
- The finale's guards, hostages and vault are run by the starter's game (handed to another player if the starter leaves). Other players mirror them through events, like the shared townspeople.
- Reuse: `events/kit.js` (markers, scripted people and cars, banner), `events/biz.js` (GPS, mission vehicles), `wanted.js` (`holdStars`), the interiors room system, the guard sight cones and suspicion meter from story M5, `crews.js` / `crewbiz.js` (treasury writes, stamps, the Crew app).

## The Lucky Arnett (casino, 2026-12-19)

The second heist: the vault under The Lucky Arnett casino in Bettendorf (the Isle Casino, renamed in game). Same crew rules, cooldowns and cuts as the bank. Setups: steal the floor manager's keycard (limo chase), steal the getaway boat, scout the casino. Quiet: keycard + camera timing, operator takedown, console hack, laser curtain, two-person reader swipe. Loud: breach charge, thermal charges, SWAT. Out by boat. See CLAUDE.md for the code map.
