# Weapon wheel: references and design notes (2026-12-09)

Dain asked for a better-looking wheel based on GTA VI, with the drug stash moved into it (no more phone app).
Code: `src/wheel.js` (built into `#wheel`), styles under "weapon wheel" in `style.css`, wiring in `main.js` (`openWheel` / `closeWheel` / `openStash` / `takeDrug`).

## GTA V (2013)

- Hold the button: a ring of **8 category slots**, clockwise from the top: handguns, SMGs / MGs, assault rifles, sniper rifles, heavy weapons, throwables, melee, shotguns; items (binoculars, parachute) bottom right. Several weapons share a slot; you cycle inside it.
- **Centre panel**: weapon name, ammo (clip and total), and a stats block (damage, fire rate, accuracy, range) as thin white bars; attachments listed.
- **Slot look**: light-grey translucent segments with dark silhouettes; the hovered segment goes white with a teal / blue arc on its outer edge.
- **Time slows** while it's open in story mode; GTA Online keeps running.
- The world behind stays visible, lightly darkened.

## GTA VI (trailers 1-2, the screenshots, the 2026 extended look)

What the footage and the write-ups show (Rockstar never published a full spec, so this is what's visible):

- Still a wheel: Rockstar tried "trays and webs" and other replacements and came back to it (Bloomberg / TechRadar).
- **Circular, but made of rectangles**: each slot is its own rounded card on a ring, not a pie slice.
- Slots are **labelled by role** (Unarmed, Sidearm, Explosives, body armor), each with its own count on the card (for example `20/80` clip / reserve, or a throwable count).
- **Tabs** across the top: Weapons and Items (healing pills, energy shots), switched with a shoulder button. Consumables live in the same wheel as the guns.
- **Colourful object-art icons** (fans called them "indie-like"), clean sans type, Pricedown kept for big titles.
- The **world blurs** behind it with a coloured filter / tint; the HUD (stars, cash) stays readable. The game doesn't pause.
- General HUD direction (Rockstar UI leads, Creative Bloq / TechRadar): minimal, modern, contextual, keeps the series' heritage.

## What we built (original art, nothing copied)

- **Cards on a circle** (GTA VI): 13 dark-glass cards (12 weapons + Stash), grouped clockwise from the top: Pistol, SMG, Shotgun, Rifle, Sniper, RPG, Grenade, Molotov, Stash, Fists, Knife, Bat, Crowbar. Each card: role label (or the weapon's name when two share a role), its silhouette (`src/weapon-icons.js`; new stash / drug / back icons drawn in `wheel.js`), and the count (`mag/∞`, or `×n`). A small teal dot marks the weapon in your hands.
- **Selection**: the picked card turns white, lifts a little and gets a coloured underline (teal for weapons, green for the stash, the drug's own colour in the stash); a pointer on the hub's rim swings round to it.
- **Centre panel** (GTA V): role, the name in Pricedown, ammo in clip / reserve, stat bars (damage, fire rate, range, accuracy). On the Stash card: what you carry. On a drug: its effect, strength and how close you are to an overdose.
- **Tabs** (GTA VI): Weapons / Stash above the ring, with the stash count.
- **Background**: blur + slight saturation, a dark vignette and a faint pink-to-teal tint (our nod to GTA VI's coloured filter).
- **Motion**: fade in, the ring scales up from 90 %, the cards pop out one after another on a mode change; turned off for reduced motion.
- **Slow motion** while open, solo only (as GTA V story vs Online): `dt *= 0.3` in `main.js`.
- **Input**: point the mouse (pointer locked) or hover (unlocked / trackpad), scroll or two-finger swipe steps one card, arrow keys step, click or Enter picks, letting go of Tab / Q equips. No right click needed.
- **Stash**: let go on (or click) the Stash card and the ring becomes the stash: Kush, Happy Pills, Snow, Blue Ice and Back. It stays up until you take something (click / Enter / Space), go back (Back card or Backspace) or close it (Tab, Q, K or Esc). K opens it straight on the stash.
- **Sizes** follow the ring (container units), so it fits 640-780 px tall windows.

## Sources

- TechRadar / Bloomberg on the weapon wheel's development: https://www.techradar.com/gaming/rockstar-spent-months-if-not-years-trying-a-million-different-things-that-would-replace-the-weapon-wheel-to-make-loadouts-more-realistic-in-gta-6
- Kotaku, fans on the GTA VI UI ("circular, but made up of rectangles", coloured filter): https://kotaku.com/fans-online-are-debating-if-gta-6s-ui-is-too-simple-and-boring-looks-undercooked-2000729307
- Notebookcheck, the extended look's wheel (boxes, blurred background): https://www.notebookcheck.net/GTA-6-preview-had-one-major-let-down-and-fans-hate-it.1381986.0.html
- allthings.how, wheel and inventory breakdown (role slots, counts, Weapons / Items tabs): https://allthings.how/gta-6-how-the-weapon-wheel-and-inventory-work/
- Creative Bloq on the GTA VI interface (Pricedown kept, modernised): https://creativebloq.com/news/how-gta-6s-interface-kept-the-classic-pricedown-font-but-still-managed-to-feel-modern
- GTA wiki, GTA V weapon wheel (slots, slow motion in story mode): https://gta.wiki/w/Weapon_Wheel
- gtabase, GTA V HUD and wheel slots: https://www.gtabase.com/articles/grand-theft-auto-v/gta-5-features-guide-gameplay-hud-combat-money
