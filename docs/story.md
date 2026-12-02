# Story mode

Nothing is built yet. This is Dain's outline (2026-12-02); it replaces every earlier draft (the old "Dead Dad Walking" plot is scrapped).

## Decided (Dain)

- **Single player:** story mode is played alone, separate from the shared online world. Anything the story changes (the WaterTwerks safehouse blowing up, the rage meter) is local to the story player and never touches online.
- **Main character:** Flynn Arnett, 17, Geneseo, IL. Tim Arnett is his dad. Based on real people, with permission; everything exaggerated GTA-style.
- **Tone:** drama-comedy GTA satire.
- **Real people:** only what Dain tells us goes in; no online lookups of private people. Friends and their families go in this public repo by first name (Dain's rule, 2026-11-26).
- **Locations:** real Geneseo houses Dain models himself are the backbone (list and files in `docs/geneseo-models.md`): Flynn and Tim's house is 931 Robin Ct; 313 East Pearl St is the villain WaterTwerks safehouse (later in the story, it blows up in a mission).
- **National chains** get parody names in game, as everywhere else (Sephora and Subway below are placeholders until named).

## Flynn

- 17, Geneseo. Dishwasher at GBC (Geneseo Brewing Company) until he's fired in Mission 2.
- Drives Tim's **black Toyota Tacoma** (without asking) and his own **white 2009 Ford Escape**.
- Carries a **Midwestern Iron** duffle bag; hangs out with Tae at Midwestern Iron.
- Vapes. Energy drinks and Zyn cans under the bed.

## New mechanics the outline needs

- **Rage meter:** Flynn has to hit his vape (buy vapes at stores) at least every **5 minutes** of freeplay. If the meter runs out he blacks out, goes into **rage mode** (red vision, he wrecks everything nearby), and comes to with everything around him destroyed. The meter **pauses during missions' story parts and cutscenes** and only runs in freeplay. It also triggers scripted moments (Mission 3).
- **Mission fast travel:** when a drive would be long at 1:1 scale, a fade cuts to the destination (Mission 1 after losing the guards; Mission 2's trip to Gavin's).
- **Segway mall guards** as chasers that can be outrun.
- **Blackout and wake-up** (after a PIT manoeuvre, after rage mode).
- **TV footage cutscene** (Tim plays the news footage of the Tacoma chase).
- **"James Roodhouse Town 5":** a short playable mock game on Flynn's TV, a bad knock-off of TAT V, for a minute or two.
- **Phone texts** from Tim with drop addresses.
- **Duffle bag / loot carrying** (cologne, coke bricks, cash).

## Mission 1: Cologne run

1. Flynn robs the **Sephora in East Moline**, cleaning out the cologne into his Midwestern Iron duffle bag.
2. He escapes in Tim's black Tacoma while **mall guards on Segways** chase him.
3. **Essential:** on the way he runs over **two people** (a mission objective).
4. After he loses the Segway guards (about **2 minutes**), it fast-travels him to **Breeze Market in Davenport**.
5. Drop-off: he hands all the cologne to **Gavin**. Gavin talks about the **possum hiding in his backyard** and asks Flynn to get rid of it.
6. After the talk Flynn walks into Breeze Market and buys a **vape**: this introduces the **rage meter**.

## Mission 2: The possum, the firing and the family business

1. Flynn fast-travels to **Gavin's house**, finds the possum in the backyard and puts it down.
2. **Lisa**, his boss at **Geneseo Brewing Company (GBC)**, pulls up and asks what he was doing with that slightly warm possum, then says never mind and asks him to cover **Dylon's** shift at GBC.
3. Flynn complains that Dylon is 40, doesn't know why he works there and should find a real job. Lisa tells him to stop complaining and help his coworkers. Flynn tells her to f*** off and gets **fired**.
4. Flynn drives home to **931 Robin Ct** and walks in. Tim says hi and asks what he did all day. Flynn says he was hanging out with **Tae at Midwestern Iron**.
5. Tim flips out: he knows Flynn is lying and pulls up the **TV footage** of Tim's black Tacoma outrunning the cops and the Segway guards. He goes off about Flynn taking his truck, and about the **energy drink and Zyn cans under Flynn's bed**.
6. Flynn says whatever, goes to his room and plays **"James Roodhouse Town 5"** (a bad copy of TAT V) for a minute or two.
7. Tim walks in and says they need to talk. He reveals he runs the **coke operation out of United Township High School**. He's seen Flynn's successful petty heists and invites him to be his **Cocaine Cowboy**. Flynn accepts, and Tim sends him on his first job.

## Mission 3: The first drop

1. After a while of freeplay, Tim **texts** Flynn the address of a drop.
2. In the garage Flynn loads **bricks of cocaine** into his **white 2009 Ford Escape**.
3. He drives to **Subway** and meets **Connor**. He recognises Connor from school and is surprised he buys from Tim. Connor starts tweaking, is angry that Flynn is involved, and says Flynn is getting into stuff he won't be able to get out of. Flynn brushes him off, takes the money and drives back.
4. On the way back he sees his former job, the car detailing company **WaterTwerks**, tailing him in their **white company truck**. He thinks nothing of it, until the truck **PIT-manoeuvres** him and he **blacks out**.
5. He wakes to **Chris**, his former boss, searching the back of the Escape: "I can't find the bricks, this is the car doing the drop, right?" Flynn gets out and asks what the hell he's doing. Chris, surprised: "We have the wrong car. Flynn can't be the one doing the drop, he's a loser."
6. Chris mockingly asks how being a dishwasher at GBC is going; Flynn says it's going good. Chris knows he got fired and mocks him.
7. Flynn gets pissed and, not having hit his vape, his **rage meter drops**: his vision goes red and he beats the s*** out of Chris (a fight). Chris starts crying, runs back to the company truck and tells Flynn to f*** himself as he drives away.
8. Flynn **calls Tim** and tells him. Tim is pissed and tells Flynn he has a lot to learn about WaterTwerks.

## Open questions for Dain

- **Names:** the public repo uses first names for real people (your rule). Do you want full names in the game itself (Gavin Hintgen, Connor Webster, Chris Still, Dylon Deboof)? Do the real people know?
- **Real businesses as villains or crime scenes:** WaterTwerks (villains), United Township High School (the coke operation), GBC, Midwestern Iron, Breeze Market. Keep the real names or use parody names like the chains?
- **Parody names** for Sephora and Subway.
- **Which Sephora:** is there a real one in East Moline, or should it be a store at a mall in East Moline?
- **Gavin's house:** which address (another model coming?).
- **Rage mode:** how big is "everything around him destroyed" (cars, people, props in a radius)? Do cops come after a rage blackout?
- **Running over two people:** fail the mission if he doesn't, or just required to move on?
- **Mission 3's "after a while of freeplay":** how long (a timer, or a set number of things done)?

## Proposed code layout

```
src/story/
  index.js          mission runner: offers, steps, pass/fail, saves, map blips
  missions/
    act1-*.js        one file per mission (data + small step functions)
  cutscenes.js      camera shots and dialogue lines
```

### Mission shape

```js
export default {
  id: 'a1-welcome',          // stable: it's what the save remembers
  act: 1,
  title: 'Welcome to Davenport',
  giver: 'Tim Arnett',       // its first letter becomes the map blip
  start: { x: 258, z: 89, name: 'Hotel Blackhawk' }, // map metres: x east, z south of the origin
  requires: [],              // missions that must be done first
  reward: 500,
  steps: [
    { goal: 'Drive Tim to @Modern Woodmen Park@.', setup(m) {}, update(m, dt) { /* return 'next' | 'fail' */ }, cleanup(m) {} },
  ],
};
```

### How it should plug in

- **Reuse the street-event toolkit** in `src/events/kit.js`: `marker`, `person`, `car`, `goTo`, `drive`, `stay`, `timer`, `mission()` (the banner, with `*bold*` / `#italic#` / `@underlined@`), `win` / `fail`. Give each running mission an event-style object (`{ marks: [], people: [], cars: [], props: [] }`) so those helpers work unchanged.
- **Blips:** yellow letter blips for missions you can start, plus the current step's target. Push them next to `eventBlips()` in the two blip loops in `main.js`.
- **Update:** call `updateStory(dt)` right after `updateEvents(...)` in `main.js`'s `update()`.
- **Pause street events** while a mission runs. Events already go quiet while you're wanted; add a story check the same way.
- **Saving:** completed missions go into the online profile. That needs a `story` field (a list of mission ids) in `database.rules.json` under `profiles/$uid`; publish the rules with the code.
- **Admin console:** add `mission <id>` (start or skip) and `story reset` commands in `src/admin.js` for testing.

## Later

- **Cutscenes:** camera shots plus dialogue in the GTA subtitle style.
- **Failing:** checkpoints and retry after a fail.
- **Phone:** calls and texts from mission givers.
- **Menus:** a replay list in the pause menu, and a "Story Mode" entry in the main menu.
