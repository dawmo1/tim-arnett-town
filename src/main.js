import * as THREE from 'three';
import { density } from './density.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { gradedOutputPass } from './grade.js'; // (also patches the fog chunks: import before anything compiles)
import * as W from './world.js';
import { makeCharacter, animateCharacter, placeCharacter, randomLook, nameTag, disposeTag, disposeCharacter, mat, initCharacters, normLook, setProp, muzzleOf, rearOf, weaponModel } from './character.js';
import { SKIN as SKIN_TONES, TOPS, BOTTOMS, HAIRS, HATS, CLOTH, HAIRC, SHOES, BEARDS, GLASSES, MASKS } from './people/looks.js';
import { spotClear, freeSpot } from './carspace.js';
import { createAllVehicles, makeParked, makeVehicle, V, TYPES, initFarCars, farCarsBegin, farCarAdd, farCarsEnd, stepVehicle, collideVehicles, pushCharOut, circles, charVehicle, damageZone, applyDamageVisual, repair, applyBump, animateDamage, tipLift } from './vehicles.js';
import { initTraffic, updateTraffic as tickTraffic, bumpTraffic, scareTraffic, updateSignals, traffic, patrolViewers } from './traffic.js';
import { initWalkers, updateWalkers, walkers, panicNear, spawnFleeing, scare, provoke, setNpcContext, cartNear, revive, incident, witnessFlee } from './npc.js';
import { joinTraffic } from './traffic.js';
import { GANGS } from './gangs.js';
import { initEmergency, updateEmergency, reportDown } from './emergency.js';
import { initLandmarks, updateLandmarks, doors, closedCrossings, trainCars, bargeList, landmarkMats, setModelState } from './landmarks.js';
import { updateSoundscape, engineKind } from './soundscape.js';
import * as interior from './interiors.js';
import { standHeight, camReach, camCap, floorAt } from './modelfloors.js';
import { initVenues, useVenue, updateVenues, seatNear, barMenu } from './venues.js';
import { initEvents, updateEvents, eventBlips, toggleJob, offerHint, acceptOffer, forceEvent } from './events.js';
import { onInvite as jobInvite } from './jobnet.js'; // co-op job invites (Phase 8)
import { say, line } from './npc.js';
import { initDayNight, updateDayNight, sky as weather, clockText, view as fogView, DAY_SECONDS, weatherAt, todAt, msToHour } from './daynight.js';
import { createStartMap } from './startmap.js';
import { listingMap } from './listmap.js';
import { initAccount } from './account.js';
import { initWelcome } from './welcome.js';
import * as proPanel from './profile.js'; // the main menu's Profile: stats, friends, messages (Phase 9)
import * as pubcard from './pubcard.js'; // public profile cards (pub/{uid})
import * as pmsg from './pmsg.js'; // player conversations kept (the menu Profile's Messages tab)
import * as lstats from './stats.js'; // lifetime stats (the menu Profile, Phase 9)
import * as friends from './friends.js'; // the friends list and last online (Phase 7)
import { drawFriends } from './web/sites/friends.js';
import { initFriendsMenu } from './friendsmenu.js'; // I > Friends
import * as meet from './meetup.js'; // join a friend, the ?join link, a new player's first spot (Phase 7)
import { UPDATES } from './updates.js';
import { initLife, updateLife, startle, updateAnimals } from './life.js';
import { loadAssets, loadLate, geometryOf } from './assets.js';
import { buildCarMesh, animateWheels, setCarLamps, freeCarMesh, initCarEnv, updateCarEnv, setCarQuality, carWet, carWarmMats, warmCarType, carTypeCount, sweepCarTemplates } from './carmodel.js';
import { updateOccupants, emptyCar, setOccupantBudget } from './occupants.js';
import { initCarLights, updateCarLights, setLightQuality, wetUniform } from './carlights.js';
import { initPhysics, updateRagdolls, ragdoll, release, ragPos, syncPhysics, standUp, setFloorFn, setStaggerFns, carHit, fallNet, fallFrom as ragFall } from './ragdoll.js';
import { findLedge } from './people/ledge.js';
import * as brawl from './people/brawl.js';
import * as anim from './anim.js';
import * as combat from './combat.js';
import * as cover from './cover.js';
import * as unstick from './unstick.js';
import * as swim from './swim.js';
import * as sky from './parachute.js';
import { knock, flinch, hitReact, startleNear, incomingSwing, counterHit, unaware, grab } from './npc.js';
import * as police from './police.js';
import * as chase from './chase.js';
import * as trailer from './trailer.js';
import * as farms from './farms.js';
import * as lockdam from './lockdam.js';
import * as storms from './storms.js';
import * as holidays from './holidays.js'; // Phase 10 chases: PIT on your car, the search area, the helicopter's searchlight
import { planeSpots, planeVisual } from './planes.js';
import * as mil from './military.js';
import { initArsenal, updateArsenal, inBase, outsideSpot, warmMats as arsenalMats } from './arsenal.js';
import { warmMats as bankMats } from './heistbank.js';
import { warmMats as casinoBackMats } from './heistcasino.js';
import { warmMats as shopMats, warmInst as shopInst } from './walkin.js';
W.setNoGo(inBase); // (no drop-off, buyer, mission spot or spawn on Rock Island Arsenal: city/data.js noGo)
const MIL_KIND = { jet: V.JET, tank: V.TANK, humvee: V.OFFROAD, truck: V.STAKE, heli: V.HELI }; // (military.js spot kinds)
import { initBreakables, updateBreakables, setBreakQuality, hitByCar, blast as blastProps, shot as shootProps, benchNear, setPumpBoom } from './breakables.js';
import * as fx from './fx.js';
import * as vfx from './vehfx.js';
import { spec as hspec } from './handling.js';
import * as ui from './ui.js';
import { accountSince } from './net.js';
import { net, setIdle, sendReport, watchMktSeed, watchRobCd, shareRobCd, account, accountsOn, connect, joinWorld, startPlaying, sendState, ensurePresence, watchCops, setVehicle, removeVehicle, setCops, sendEvent as netSendEvent, sendChat, sendNotice, watchCrewChat, sendCrewChat, hostUid, setLook as netSetLook, setName as netSetName, setArea, loadProfile, saveProfile, SAVE_V, setInterest, writeFast, dropFast, writeVehFast, dropVehFast, listening, watchMarket, bumpMarket, roomDb, probeRules, presence, stampBk, probeP2, saveLag, releaseVeh, claimSeat, unclaimSeat } from './net.js';
import { cellsAround, cellOf, cellsTouch, stickyCell, playerDelta, vehDelta, vehPredict, LEAD as NET_LEAD } from './netsync.js';
import * as amb from './ambnet.js';
import { clamp, angDiff, rayOBB, fmtDist } from './util.js';
import { initCompass, setCompassOn, setCompassRate, compassMarkers, compassFrame } from './compass.js';
import { heliRay, hit as heliHit, SHAPES as HELI, MUL as HELI_MUL, pilotChance } from './heli.js';
import { wanted, crime, updateWanted as tickWanted, resetWanted, cones, initWanted, callCops, holdStars } from './wanted.js';
import * as cj from './carjack.js';
import { eco, initEconomy, addCash, spend, payCounter, canPayCounter, goalDone, checkCountGoals, GOALS, storeNear, dropCash, updateEconomy, stores, bankData, setBankData, payFromBank, tickInterest, addBank, noteWhy, logCash, takeLogged, cashLogOn, cashLog, setCashLog, setChips } from './economy.js';
import { initAtms, atmNear } from './atm.js';
import * as market from './market.js';
import { updateRadio, nextStation, currentStation, radio as radioState } from './radio.js';
import { drunk, drunkPass, drinkItems, resetDrunk, updateDrunk, wobble, drunkSteer, swayCamera, blackedOut } from './drunk.js';
import * as garage from './garage.js';
import { initFurnThumbs } from './furnthumbs.js';
import { initWeaponThumbs, weaponThumb } from './weaponthumbs.js';
import * as property from './property.js';
import * as fur from './furniture.js'; // furniture and decor for your places (0.9.00)
import * as modshop from './modshop.js';
import * as propcut from './propcut.js';
import { initThumbs } from './carthumbs.js';
import * as ebikes from './ebike.js';
import { applyMods, modsOf, horn as modHorn, armorMul } from './carmods.js';
import { cleanDec, shareImages } from './decals.js';
import * as phone from './phone.js';
import * as pay from './paytx.js';
import * as trade from './trade.js'; // trades with a player next to you
import { initFaults } from './faults.js'; // errors sent in for the admins (console: faults)
import { STORY, switchMode, skey } from './story/mode.js'; // story mode: offline, its own save (docs/story.md)
import * as storyOff from './story/off.js';
// story mode's code (missions, side jobs, rage...) only in story mode; online a stand-in with the same names (review PRF-07)
const story = STORY ? await import('./story/index.js') : storyOff;
import { roodhouse, gameTex, showing as tvGameUp } from './story/screens.js';
import { hold as camHold } from './story/cutscene.js';
import { FLYNN_LOOK, HOME as STORY_HOME } from './story/cast.js';
import { initCarMkt } from './carmkt.js'; // Craig's Lot: the player car market
import { initCoins } from './memecoins.js'; // Moonbarge: player meme coins
import * as bounty from './bounty.js'; // contracts on other players' heads (the Loose Ends site)
import { initDms, sendDm } from './dms.js'; // texts between players (the phone's Messages app)
import { clothesMenu } from './clothesmenu.js'; // the clothing shop by category
import { initGuide } from './guide.js'; // the phone's cast as a guide: first-day texts, tips, reactions
import * as ladder from './ladder.js'; // the goals ladder (the phone's Goals app)
import * as beats from './beats.js'; // Spudify: posted beats and paid listens (src/web/sites/spudify.js, cornloops.js)
import * as statement from './statement.js'; // the bank statement's longer browser copy (src/statement.js)
import * as book from './book.js'; // BETtendorf Sportsbook: fixtures, odds, bets (saved as sb; src/web/sites/bettendorf.js)
import * as luck from './luck.js'; // hidden per-player casino luck (beginner's luck, the big-bet bite; saved as lk)
import * as crews from './crews.js'; // crews, turf and wars (the phone's Crew app, the pause map's TURF view)
import * as crewbiz from './crewbiz.js'; // crew businesses (the Crew app's Business tab)
import * as heist from './heist.js'; // crew bank heists (the Crew app's Heists tab; the bank: src/heistbank.js)
import * as snap from './snap.js'; // Instasnap: the phone's camera and photo feed (the app: src/web/sites/instasnap.js)
import { scoutHint } from './events/heist.js';
import * as cheist from './cheist.js'; // the casino heist (The Lucky Arnett; the place: src/heistcasino.js)
import { cscoutHint } from './events/cheist.js';
import { initPayouts } from './payouts.js';
import { initPoker, recover as recoverPoker } from './poker.js';
import { claimFee, priceOf as carPrice } from './carshop.js';
import * as minigames from './minigames/index.js';
import { adm, initAdmin, isOpen as consoleOpen, openConsole, onAdminEvent, adminNote } from './admin.js';
import { sceneMatrices } from './matrices.js';
import { initShadowCache, placeSun } from './shadowcache.js';
import { view as bankHallView, mats as bankHallMats } from './bankhall.js';
import { initDynRes, dynResFrame, setDynResBase, setDynResOn, dynResAtLowest, dynResScale } from './dynres.js';
import { firstPick, confirmPick, autoState, autoNote, autoFrame, resetAutoWatch } from './autoquality.js';
import { censor } from './chatfilter.js';
import { initUpdater } from './updater.js';
import * as drugs from './drugs.js';
import { createWheel } from './wheel.js';
import { initDealers, updateDealers, useDealer, offer as offerDrugs, dealerBlips } from './dealers.js';
import * as biz from './biz.js';
import * as gunmods from './gunmods.js';
import * as gunbench from './gunbench.js';
import * as gamepad from './gamepad.js'; // controllers (Phase 10) // the gunsmith bench in your garage (Phase 10)
import * as egg from './daleegg.js'; // Uncle Dale's alien easter egg + the raygun
import * as rob from './robbery.js'; // store hold-ups, safes, CCTV, rob with a friend (online; story keeps updateRobbery's own)
import * as robt from './robtargets.js'; // ATMs, the armored truck, the jewellery store and pawn shop
import * as loot from './robloot.js'; // hot goods and the fences
import * as ray from './raygun.js';
import * as passive from './passive.js'; // passive mode (Phase 4): no player damage either way
import { keepPrograms } from './progkeep.js';
import * as imenu from './imenu.js'; // the interaction menu (I): inventory, wardrobe, vehicle, passive, crew, GPS, players
import * as blocks from './blocks.js'; // players you blocked: their chat, texts and Instasnap posts hidden
import './notify.js'; // the phone's notification centre (listens to the feed and the announcements)
import './mapfilter.js'; // the pause map's filter chips and blip names under the mouse
import * as perfStats from './perfwatch.js';
import { M as cityMats } from './city/mats.js';
import { setNamesRenderer } from './city/names.js';
import * as act from './activities/index.js'; // Phase 10 activities: fishing, golf, bowling, the drive-in, tractor pulls, trap, BASE jumps
import * as careers from './careers.js'; // career shifts you clock into at a depot (taxi, tow, delivery, paramedic)
import { items as salonItems } from './activities/salon.js'; // barber shops and tattoo parlours

// Unlimited ammo for everybody was on from 2026-12-04; 0.9.00 (Dain, 2026-12-09): ammo is limited again and bought
// (Arnett Arms, corner stores, the Arnett Arms site). true = the reserve never runs out (the HUD shows ∞).
const UNLIMITED_AMMO = false;
const hasRes = (a) => UNLIMITED_AMMO || a.res > 0;
const takeRes = (a, n) => { if (!UNLIMITED_AMMO) a.res -= n; };
// 0.9.00: you start with fists and the pistol and buy the rest at Arnett Arms (price: the gun, with a mag and an ammoPack).
// mag/ammoPack: magazine size and rounds per purchase; ammoPrice: cost of one ammoPack. Indices are sent and saved: only ever append.
// Weapon balance (Phase 4, review CMB-12): fo = damage falloff [full to m, down to m, x at the end] and hs = headshot
// multiplier (combat.js fallMul / zoneMul); spinUp = the minigun's wind-up in seconds. Time-to-kill table: docs/weapons.md.
const WEAPONS = [
  { name: 'Fists', melee: true, dmg: 12, range: 1.8, rate: 2.5, kind: 'none', price: 0 },
  { name: 'Bat', melee: true, dmg: 30, range: 2.4, rate: 1.6, kind: 'bat', price: 60 },
  { name: 'Pistol', dmg: 22, rate: 3.5, spread: 0.012, range: 120, fo: [25, 70, 0.6], kind: 'gun', snd: 'pistol', price: 0, mag: 12, ammoPack: 48, ammoPrice: 40 },
  { name: 'SMG', dmg: 14, rate: 12, spread: 0.04, range: 90, fo: [15, 45, 0.45], hs: 2, kind: 'gun', auto: true, snd: 'smg', price: 450, mag: 30, ammoPack: 120, ammoPrice: 80 },
  { name: 'Shotgun', dmg: 11, pellets: 8, rate: 1.1, spread: 0.09, range: 40, fo: [8, 30, 0.25], kind: 'gun', snd: 'shotgun', price: 650, mag: 6, ammoPack: 30, ammoPrice: 70 },
  { name: 'Rifle', dmg: 34, rate: 5, spread: 0.006, range: 200, fo: [50, 150, 0.6], kind: 'gun', auto: true, snd: 'rifle', price: 1200, mag: 20, ammoPack: 80, ammoPrice: 120 },
  { name: 'Grenade', grenade: true, rate: 0.8, kind: 'none', price: 200, mag: 1, ammoPack: 5, ammoPrice: 200 },
  { name: 'Knife', melee: true, dmg: 34, range: 1.7, rate: 3, kind: 'none', price: 40, force: 3 },
  { name: 'Crowbar', melee: true, dmg: 30, range: 2.3, rate: 1.8, kind: 'bat', price: 50, force: 6.5 },
  { name: 'Sniper', force: 7.5, dmg: 95, hs: 3, rate: 0.7, spread: 0.0015, range: 400, kind: 'gun', snd: 'rifle', price: 1800, mag: 5, ammoPack: 20, ammoPrice: 150, scope: true },
  { name: 'Molotov', grenade: true, molotov: true, rate: 0.8, kind: 'none', price: 150, mag: 1, ammoPack: 4, ammoPrice: 150 },
  { name: 'RPG', rocket: true, rate: 0.5, kind: 'gun', price: 3000, mag: 1, ammoPack: 4, ammoPrice: 500 },
  // 0.9.00: 15 more
  { name: 'Revolver', force: 5,  dmg: 52, rate: 1.5, spread: 0.008, range: 150, fo: [40, 110, 0.65], hs: 3, kind: 'gun', snd: 'revolver', price: 900, mag: 6, ammoPack: 24, ammoPrice: 60, flash: 1.2 },
  { name: 'Heavy Pistol', force: 4,  dmg: 32, rate: 2.8, spread: 0.012, range: 125, fo: [30, 80, 0.6], kind: 'gun', snd: 'heavy', price: 600, mag: 9, ammoPack: 36, ammoPrice: 50, flash: 1 },
  { name: 'Micro SMG', dmg: 12, rate: 15, spread: 0.055, range: 70, fo: [10, 35, 0.4], hs: 2, kind: 'gun', auto: true, snd: 'micro', price: 400, mag: 32, ammoPack: 128, ammoPrice: 70, flash: 0.8 },
  { name: 'Sawed-Off', dmg: 13, pellets: 10, rate: 1.7, spread: 0.15, range: 22, fo: [5, 18, 0.2], kind: 'gun', snd: 'sawnoff', price: 500, mag: 2, ammoPack: 20, ammoPrice: 50, shell: true, flash: 1.8 },
  { name: 'Auto Shotgun', dmg: 8, pellets: 7, rate: 3, spread: 0.1, range: 32, fo: [7, 25, 0.25], kind: 'gun', auto: true, snd: 'autoshot', price: 2400, mag: 12, ammoPack: 36, ammoPrice: 110, shell: true, flash: 1.5 },
  { name: 'Carbine', force: 4,  dmg: 26, rate: 7, spread: 0.008, range: 220, fo: [40, 120, 0.55], kind: 'gun', auto: true, snd: 'carbine', price: 1800, mag: 30, ammoPack: 120, ammoPrice: 130 },
  { name: 'Marksman Rifle', force: 6.5,  dmg: 72, hs: 3, rate: 2.2, spread: 0.002, range: 350, kind: 'gun', snd: 'marksman', price: 2600, mag: 8, ammoPack: 32, ammoPrice: 150, scope: true, flash: 1.3 },
  { name: 'LMG', force: 4,  dmg: 22, rate: 10, spread: 0.03, range: 200, fo: [40, 120, 0.55], hs: 2, kind: 'gun', auto: true, snd: 'lmg', price: 4200, mag: 100, ammoPack: 200, ammoPrice: 250, flash: 1.2, heavy: 0.85 },
  { name: 'Minigun', force: 3.5,  dmg: 10, rate: 30, spread: 0.045, range: 180, fo: [30, 100, 0.5], hs: 2, kind: 'gun', auto: true, spin: true, spinUp: 1.1, snd: 'minigun', price: 12000, mag: 300, ammoPack: 600, ammoPrice: 400, flash: 1.3, heavy: 0.6 },
  { name: 'Flamethrower', flame: true, rate: 20, range: 12, kind: 'gun', auto: true, price: 7500, mag: 100, ammoPack: 200, ammoPrice: 300, heavy: 0.85 },
  { name: 'Grenade Launcher', launcher: true, rate: 1.3, kind: 'gun', price: 6000, mag: 6, ammoPack: 12, ammoPrice: 500, heavy: 0.9 },
  { name: 'Sticky Bomb', grenade: true, sticky: true, rate: 1.2, kind: 'none', price: 400, mag: 1, ammoPack: 4, ammoPrice: 400 },
  { name: 'Machete', melee: true, dmg: 40, range: 2.0, rate: 2.2, kind: 'bat', price: 120, force: 4 },
  { name: 'Golf Club', melee: true, dmg: 28, range: 2.5, rate: 1.6, kind: 'bat', price: 90, force: 8 },
  { name: 'Taser', taser: true, dmg: 0, rate: 0.8, spread: 0.01, range: 10, kind: 'gun', price: 300, mag: 1, ammoPack: 10, ammoPrice: 60 },
  // Uncle Dale's easter egg (src/daleegg.js): never sold, unlimited charge (inf), a glowing bolt (ray); saved in 'wo' like any gun
  { name: 'Raygun', ray: true, inf: true, force: 5, dmg: 48, rate: 3.2, spread: 0.004, range: 170, kind: 'gun', price: 0, mag: 24, ammoPack: 0, ammoPrice: 0 },
];
const START_OWNED = [0, 2]; // fists and the pistol
const W_MODEL = { Fists: null, Bat: 'bat', Pistol: 'pistol', SMG: 'smg', Shotgun: 'shotgun', Rifle: 'rifle', Grenade: 'grenade', Knife: 'knife', Crowbar: 'crowbar', Sniper: 'sniper', Molotov: 'molotov', RPG: 'rpg',
  Revolver: 'revolver', 'Heavy Pistol': 'heavypistol', 'Micro SMG': 'microsmg', 'Sawed-Off': 'sawnoff', 'Auto Shotgun': 'autoshotgun', Carbine: 'carbine', 'Marksman Rifle': 'marksman',
  LMG: 'lmg', Minigun: 'minigun', Flamethrower: 'flamer', 'Grenade Launcher': 'launcher', 'Sticky Bomb': 'sticky', Machete: 'machete', 'Golf Club': 'golfclub', Taser: 'taser', Raygun: 'raygun' };
const TWO_HANDED = new Set(['SMG', 'Shotgun', 'Rifle', 'Sniper', 'RPG', 'Auto Shotgun', 'Carbine', 'Marksman Rifle', 'LMG', 'Minigun', 'Flamethrower', 'Grenade Launcher']);
for (const w of WEAPONS) { w.model = W_MODEL[w.name]; w.long = TWO_HANDED.has(w.name); }
gunmods.applyStats(WEAPONS); // (gun store parts change mag / spread / range / damage / scope: src/gunmods.js)
const pickOne = (a) => a[(Math.random() * a.length) | 0];
const r1 = (n) => Math.round(n * 10) / 10, r2 = (n) => Math.round(n * 100) / 100; const r3 = (n) => Math.round(n * 1000) / 1000;

// ---------- renderer & scene ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
setNamesRenderer(renderer); // (shop / street name slots go up one by one: city/names.js)
keepPrograms(renderer); // (shaders compile once a session, never again for the next townsperson or car of a kind)
perfStats.initPerfWatch(renderer); // (draw calls, frame times and late shader compiles for the console's perf)
perfStats.setClassifier((o, chain) => { // (draws by owner: what only this file knows)
  const top = chain[chain.length - 1];
  if (vehicles.some((v) => v.mesh === top)) return 'vehicles';
  if (top === me.ch?.g) return 'you';
  if (o.isSkinnedMesh || walkers.some((w) => w.ch?.g === top)) return 'people';
  return null;
});
renderer.localClippingEnabled = true; // (landmarks.js setLandmarkCut: the Davenport Bank's doorway cut out of its model)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap; // blurred, soft-edged shadows
const scene = new THREE.Scene();
sky.initChute(scene);
// World matrices are worked out once a frame by sceneMatrices (matrices.js), before the frame is drawn, not by
// three.js inside render(): it skips what hasn't moved and what's hidden.
scene.matrixWorldAutoUpdate = false;
function matrixPass() { sceneMatrices(scene, false); } // (a function of its own: tools/perf times it)
scene.background = new THREE.Color(0xa8def2);
scene.fog = new THREE.Fog(0xa8def2, 260, 1100);
{ // gradient sky dome + sun
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    // gradient + sun disk and glow + sunset band toward the sun + drifting clouds
    uniforms: { top: { value: new THREE.Color(0x2f8fe0) }, bottom: { value: new THREE.Color(0xa8def2) }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(0xffffff) },
      cloud: { value: 0 }, cloudCol: { value: new THREE.Color(0xffffff) }, time: { value: 0 }, sunVis: { value: 1 }, dusk: { value: 0 }, clouds: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 top, bottom, sunDir, sunCol, cloudCol; uniform float cloud, time, sunVis, dusk, clouds; varying vec3 vD;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        vec3 col = mix(bottom, top, clamp(pow(max(h, 0.0), 0.55), 0.0, 1.0));
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        // sunset: warm band hugging the horizon on the sun's side
        col += sunCol * dusk * pow(sd, 6.0) * (1.0 - smoothstep(0.0, 0.35, h)) * 0.8;
        col += sunCol * sunVis * (pow(sd, 400.0) * 6.0 + pow(sd, 24.0) * 0.35);
        if (clouds > 0.5 && h > 0.0) {
          vec2 uv = d.xz / (h + 0.12) * 1.6 + vec2(time * 0.006, time * 0.002);
          float c = n2(uv) * 0.55 + n2(uv * 2.3 + 7.0) * 0.3 + n2(uv * 5.1 + 3.0) * 0.15;
          float cov = mix(0.62, 0.28, cloud);
          float a = smoothstep(cov, cov + 0.22, c) * smoothstep(0.0, 0.18, h) * (0.55 + 0.45 * cloud);
          vec3 cc = cloudCol * (0.85 + 0.25 * c) + sunCol * pow(sd, 8.0) * 0.4 * sunVis;
          col = mix(col, cc, a);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -1;
  scene.userData.sky = sky;
  scene.add(sky);
}
const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 1500);
const hemi = new THREE.HemisphereLight(0xffffff, 0x99bb99, 2.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
sun.position.set(80, 140, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 300 });
sun.shadow.bias = -0.0005;
sun.shadow.radius = 7; sun.shadow.blurSamples = 12;
scene.add(sun, sun.target);
initShadowCache(renderer, scene, camera, sun);
const SUN_OFF = new THREE.Vector3(60, 120, 30);
function followSun(x, y, z) {
  scene.userData.sky.position.set(x, y, z);
  placeSun(x, y, z, weather.sunDir, 150); // (snapped to a grid: the city's shadows are cached, shadowcache.js)
}
// Post-processing: bloom makes lamps, headlights, fire and windows glow; OutputPass applies tone mapping.
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// clamp blown-out pixels (shiny glass/wet road at a grazing angle) before bloom spreads them into black squares
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); c.rgb = min(c.rgb, vec3(40.0)); if (c.r != c.r || c.g != c.g || c.b != c.b) c.rgb = vec3(0.0); gl_FragColor = c; }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.5, 0.88);
composer.addPass(bloom);
// Medium blurs its glow at a third of the screen size instead of half (about 2.3x fewer pixels through the bright
// pass and the five blur levels); its bright pass averages 4 taps so small lamps don't flicker between pixels.
let bloomScale = 1;
{ const size = bloom.setSize.bind(bloom), hp = bloom.materialHighPassFilter;
  hp.uniforms.uTexel = { value: new THREE.Vector2(1 / 512, 1 / 512) };
  hp.fragmentShader = `uniform sampler2D tDiffuse; uniform vec3 defaultColor; uniform float defaultOpacity; uniform float luminosityThreshold; uniform float smoothWidth; uniform vec2 uTexel; varying vec2 vUv;
    vec4 bright(vec2 uv) { vec4 texel = texture2D(tDiffuse, uv); float v = dot(texel.xyz, vec3(0.299, 0.587, 0.114));
      return mix(vec4(defaultColor.rgb, defaultOpacity), texel, smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v)); }
    void main() {
      #ifdef BOX4
        vec2 o = uTexel * 0.75; gl_FragColor = 0.25 * (bright(vUv - o) + bright(vUv + o) + bright(vUv + vec2(o.x, -o.y)) + bright(vUv + vec2(-o.x, o.y)));
      #else
        gl_FragColor = bright(vUv);
      #endif
    }`;
  hp.needsUpdate = true;
  bloom.setSize = (w, h) => { hp.uniforms.uTexel.value.set(1 / w, 1 / h); size(Math.max(2, Math.round(w * bloomScale)), Math.max(2, Math.round(h * bloomScale))); };
}
composer.addPass(drunkPass); // after bloom so the glow warps with the scene; disabled while sober
composer.addPass(drugs.drugPass); // the same for drugs (drugs.js); off unless you're high
composer.addPass(gradedOutputPass()); // tone mapping + sRGB + the colour grade (grade.js)
// ---------- settings (remembered in this browser only) ----------
const settings = { quality: 'auto', sens: 1, volume: 0.9, invertY: false, dynRes: true, compass: true, fps: 'auto', saver: 'auto' };
// Frame rate limit (Dain 2026-12-10: "absolutely draining my battery"): the game used to draw every frame the screen
// shows, 120 a second on a 120 Hz laptop. Auto = 60, or 30 on battery (where the browser says); 30 / 60 / Max.
// The pause menu draws at 20 at most whatever the setting.
// Battery saver (Dain 2026-12-21: "why the game drains battery so bad"): what costs the battery is the graphics chip, and
// Auto picks High on a Mac (1.5x the screen's pixels, full bloom, big shadows, 60 a second). Saver = 30 a second, no more
// than one pixel a screen point, Medium at most under Auto quality. Auto turns it on while unplugged where the browser
// says (Chrome, Edge; Safari and Firefox don't tell, so On is there for them). The menu draws nothing (30 is plenty for
// its streaming), and a game window that isn't focused (another app in front) runs at 30 too.
let battery = null;
const onBattery = () => !!battery && !battery.charging;
const saverOn = () => settings.saver === 'on' || (settings.saver !== 'off' && onBattery());
let saverWas = null;
function saverCheck() { const on = saverOn(); if (saverWas !== null && on !== saverWas) applyQuality(settings.quality === 'auto' ? autoState().level : settings.quality); saverWas = on; }
navigator.getBattery?.().then((b) => { battery = b; b.addEventListener?.('chargingchange', saverCheck); saverCheck(); }).catch(() => {});
function fpsCap() {
  const f = settings.fps;
  let cap = f === 'max' ? 0 : f === '30' ? 30 : f === '60' ? 60 : saverOn() ? 30 : 60;
  if (saverOn() && cap > 30) cap = 30; else if (saverOn() && !cap) cap = 30;
  if (!playing && !creator.active) cap = Math.min(cap || 30, 30); // (the menu draws nothing)
  else if (playing && !document.hasFocus()) cap = Math.min(cap || 30, 30);
  return paused && playing ? Math.min(cap || 20, 20) : cap;
}
try { Object.assign(settings, JSON.parse(localStorage.getItem('tat-settings') || '{}')); } catch { /* private mode etc. */ }
const saveSettings = () => { try { localStorage.setItem('tat-settings', JSON.stringify(settings)); } catch { /* ignore */ } };
let activeQuality = 'medium';
// Low: no shadows/bloom, lower resolution, shorter view. High: sharper shadows and full resolution.
function applyQuality(q) {
  const saver = saverOn(); saverWas = saver;
  if (saver && q === 'high' && settings.quality === 'auto') q = 'medium';
  activeQuality = q;
  const dpr = window.devicePixelRatio || 1;
  let pr = q === 'low' ? Math.min(dpr, 0.75) : q === 'medium' ? Math.min(dpr, 1) : Math.min(dpr, 1.5);
  if (saver) pr = Math.min(pr, 1);
  // the composer's own render targets follow too (they kept the pixel ratio from startup, so Low drew the scene as sharp as High)
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr); setDynResBase(pr);
  const shadowsWere = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = q !== 'low';
  const size = q === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; } // (the size is a uniform: no shader changes)
  // shadows on or off changes the receiving materials' shaders, so they recompile; Medium <-> High only changes the map's
  // size, and marking every receiver then recompiled a hundred programs at once (a long freeze when auto quality stepped)
  if (shadowsWere !== renderer.shadowMap.enabled) scene.traverse((o) => { if (o.material && o.material.needsUpdate !== undefined && o.receiveShadow) o.material.needsUpdate = true; });
  bloom.enabled = q !== 'low';
  vfx.setVehFxQuality(q);
  bloomScale = q === 'medium' ? 2 / 3 : 1;
  const hp = bloom.materialHighPassFilter, box = bloomScale < 1;
  if (!!hp.defines.BOX4 !== box) { if (box) hp.defines.BOX4 = 1; else delete hp.defines.BOX4; hp.needsUpdate = true; }
  weather.moonShadows = q === 'high';
  setLightQuality(q, settings.quality === 'auto' && q === 'medium' ? 'high' : q); setCarQuality(q);
  setOccupantBudget(q === 'low' ? 4 : q === 'medium' ? 10 : 16);
  setCompassRate(q === 'low' ? 66 : 0);
  scene.userData.sky.material.uniforms.clouds.value = q === 'low' ? 0 : 1;
  // view distance + how much of the city is built in full detail
  camera.far = q === 'low' ? 900 : q === 'medium' ? 1500 : 2200; camera.updateProjectionMatrix();
  scene.userData.sky.scale.setScalar(camera.far * 0.9);
  fogView.near = camera.far * 0.2; fogView.far = camera.far * 0.88;
  W.setDetailRadius(q === 'low' ? 260 : q === 'medium' ? 400 : 520);
  W.setPropQuality(q); setBreakQuality(q);
  resize();
  const note = document.getElementById('qualityNote');
  if (note) note.textContent = settings.quality === 'auto' ? autoNote() : '';
}
function initSettingsUi() {
  const qb = document.getElementById('qualityBtns');
  const mark = () => { for (const b of qb.querySelectorAll('button')) b.classList.toggle('on', b.dataset.q === settings.quality); };
  qb.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings.quality = b.dataset.q; saveSettings(); mark(); applyQuality(b.dataset.q === 'auto' ? autoState().level : b.dataset.q); });
  const sens = document.getElementById('sensSlider'), vol = document.getElementById('volSlider'), inv = document.getElementById('invertY');
  sens.value = settings.sens; vol.value = settings.volume; inv.checked = settings.invertY;
  const show = () => { document.getElementById('sensOut').textContent = Number(settings.sens).toFixed(2) + '×'; document.getElementById('volOut').textContent = Math.round(settings.volume * 100) + '%'; };
  sens.addEventListener('input', () => { settings.sens = +sens.value; saveSettings(); show(); });
  vol.addEventListener('input', () => { settings.volume = +vol.value; fx.setVolume(settings.volume); saveSettings(); show(); });
  inv.addEventListener('change', () => { settings.invertY = inv.checked; saveSettings(); });
  const dyn = document.getElementById('dynRes');
  if (dyn) { dyn.checked = settings.dynRes !== false; dyn.addEventListener('change', () => { settings.dynRes = dyn.checked; setDynResOn(dyn.checked); saveSettings(); }); }
  setDynResOn(settings.dynRes !== false);
  const cmp = document.getElementById('compassOn'); // the compass strip at the top of the screen (src/compass.js)
  if (cmp) { cmp.checked = settings.compass !== false; cmp.addEventListener('change', () => { settings.compass = cmp.checked; setCompassOn(cmp.checked); saveSettings(); }); }
  initCompass(ui.el.hud); setCompassOn(settings.compass !== false);
  const fb = document.getElementById('fpsBtns'), fnote = document.getElementById('fpsNote');
  const markF = () => {
    for (const b of fb.querySelectorAll('button')) b.classList.toggle('on', b.dataset.f === (settings.fps || 'auto'));
    if (fnote) fnote.textContent = settings.fps === 'auto' || !settings.fps ? (saverOn() ? 'Battery saver: 30 frames a second.' : '60 frames a second (30 with the battery saver).') : settings.fps === 'max' ? 'As fast as your screen goes: uses the most battery.' : '';
  };
  if (fb) { fb.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings.fps = b.dataset.f; saveSettings(); markF(); }); markF(); setInterval(markF, 5000); }
  const sb = document.getElementById('saverBtns'), snote = document.getElementById('saverNote');
  const markS = () => {
    for (const b of sb.querySelectorAll('button')) b.classList.toggle('on', b.dataset.s === (settings.saver || 'auto'));
    if (snote) snote.textContent = (saverOn() ? 'On now: ' : '') + (settings.saver === 'on' ? '30 frames a second, a little less sharp, lighter effects.' : settings.saver === 'off' ? 'Off: the full look even on battery.' : battery ? (onBattery() ? '30 frames a second, a little less sharp, lighter effects while unplugged.' : 'Turns on by itself when you unplug.') : "This browser doesn't say when you're on battery: pick On to save power.");
  };
  if (sb) { sb.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; settings.saver = b.dataset.s; saveSettings(); saverCheck(); markS(); markF(); }); markS(); setInterval(markS, 5000); }
  mark(); show(); fx.setVolume(settings.volume);
}
// Auto quality (autoquality.js): a level down when frames stay slow (after dynamic resolution, unless the CPU is the
// bottleneck), a careful step up after minutes of headroom. dt: the frame's real length, cpu: the game's own time (s).
let fpsWarm = 0;
function watchFps(dt, cpu) {
  if (settings.quality !== 'auto' || paused || !playing || document.hidden) return;
  fpsWarm += dt; if (fpsWarm < 4) return; // (just started, back from a tab or a loading screen)
  const q = autoFrame(dt, cpu, dynResAtLowest(), dynResScale() === 1);
  if (q && q !== activeQuality) { applyQuality(q); fpsWarm = 0; resetAutoWatch(); }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth / 2, innerHeight / 2);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
// Auto (the default): a first pick from the device's hints (or what it settled on last time); confirmed below
const autoPick = firstPick(renderer);
applyQuality(settings.quality === 'auto' ? autoPick.level : settings.quality);
initSettingsUi();
// dynamic resolution (dynres.js): a step smaller or larger than the quality's pixel ratio
initDynRes((pr) => { renderer.setPixelRatio(pr); composer.setPixelRatio(pr); resize(); });

// ---------- loading screen (TAT V): drifting full-screen art, the logo, a tip and a spinner ----------
// It covers the whole screen, so half-built streets never show. fade: just black + spinner (respawns).
const loader = document.getElementById('loader'), slidesEl = loader.querySelector('.slides');
// pictures come from a shuffled bag shared with index.html (which shows the first one before this code loads)
let artK = 0, artTimer = 0, loaderOut = 0, starting = false, introDone = false; // (starting: a game is loading, so the menu's own timers leave the loading pictures alone)
function nextArt() {
  const url = `assets/load/art${window.tatNextArt() + 1}.jpg`, img = new Image();
  img.src = url; img.alt = '';
  img.decode().catch(() => {}).then(() => {
    if (loader.hidden || loader.classList.contains('fade')) return;
    const sl = document.createElement('div');
    sl.className = 'slide ' + (artK++ % 2 ? 'a' : 'b');
    const fill = document.createElement('div'); fill.className = 'fill'; fill.style.backgroundImage = `url(${url})`;
    sl.append(fill, img); slidesEl.append(sl);
    requestAnimationFrame(() => requestAnimationFrame(() => sl.classList.add('on')));
    const old = [...slidesEl.children].slice(0, -1);
    setTimeout(() => old.forEach((o) => o.remove()), 1600);
  });
}
// mode: 'art' (pictures, tip, spinner), 'fade' (black + spinner, for respawns), 'menu' (pictures behind the main menu)
// resolves once the screen is fully covered
function loading(on, label = '', mode = 'art') {
  clearInterval(artTimer); clearTimeout(loaderOut);
  fx.setMusic(on && mode !== 'fade'); // the beat plays behind the pictures and the menu, not on respawn fades
  if (!on) { loader.classList.add('out'); loaderOut = setTimeout(() => { loader.hidden = true; }, 650); return Promise.resolve(); }
  const wasHidden = loader.hidden || loader.classList.contains('out');
  loader.classList.toggle('fade', mode === 'fade'); loader.classList.toggle('menu', mode === 'menu');
  const tip = loader.querySelector('.tip'); tip.textContent = '';
  if (label) { const sm = document.createElement('small'); sm.textContent = label; tip.prepend(sm); }
  loadProgress(0);
  if (mode !== 'fade') artTimer = setInterval(nextArt, mode === 'menu' ? 7000 : 3200);
  if (!wasHidden) return Promise.resolve();
  loader.classList.add('out'); loader.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => loader.classList.remove('out')));
  return new Promise((r) => setTimeout(r, 650));
}
// streets around a fade-to-black move, but never wait more than 12 s: whatever is in by then is enough to stand on.
// On a slow machine the target's own tile can still be missing then (you'd be put on a guess of the ground and end up
// under it), so wait up to 8 s more for that one tile; and for 2.5 s after, a body that's under the ground is lifted
// onto it (groundSnapT, voidTick), as the detailed ground and floors come in
let groundSnapT = 0;
const preloadFade = async (x, z, r = 200) => {
  await Promise.race([W.preload(x, z, r, loadProgress).catch((e) => console.warn('preload', e)), new Promise((res) => setTimeout(res, 12000))]);
  const key = `${Math.floor(x / 200)}_${Math.floor(z / 200)}`, t0 = performance.now();
  while (!W.tiles.has(key) && performance.now() - t0 < 8000) await new Promise((res) => setTimeout(res, 100));
  groundSnapT = 2.5;
};
function loadProgress(p) { loader.querySelector('.bar i').style.width = Math.round(p * 100) + '%'; const ib = document.querySelector('#intro .inBar i'); if (ib) ib.style.width = Math.round(p * 100) + '%'; }
loading(true, ''); // (review CRE-16: no fixed caption under pictures of anywhere)

// ---------- load Davenport (the menu waits for the city around the riverfront) ----------
const playBtn = document.getElementById('playBtn');
playBtn.disabled = true; playBtn.textContent = 'Loading…';
// models, the map index and the first streets all download at the same time
let pModels = 0, pCity = 0;
const loadBar = () => loadProgress(pModels * 0.4 + pCity * 0.6);
const modelsReady = loadAssets((p) => { pModels = p; loadBar(); });
// Auto: a quick CPU / GPU test behind the loading screen (first visit on this device) before the city is built for it
if (settings.quality === 'auto') { const a = await confirmPick(renderer); if (a.level !== activeQuality) applyQuality(a.level); }
await W.initWorld(scene, activeQuality);
initBreakables(scene, activeQuality);
setPumpBoom((x, y, z) => boom(x, y, z, me.name, net.uid, 1.6)); // a gas pump going up (shot, rammed, or caught in a blast)
await Promise.all([modelsReady, W.prefetch(W.places.menu.x, W.places.menu.z, 320)]);
const lateCars = Promise.all([loadLate('cars3', 'cars3.glb'), loadLate('cars4', 'cars4.glb')]); // (the newer cars: fetched while you're in the menu)
initCharacters(activeQuality);
fx.setCasingGeometry(geometryOf('weapons', 'casing'));
await W.preload(W.places.menu.x, W.places.menu.z, 320, (p) => { pCity = p; loadBar(); });
playBtn.disabled = false; playBtn.textContent = 'Play';
let profile = null, savedPos = null; // the saved profile and where you left off ({x, z, h, s: 1 = find a sidewalk near it})
// Where you can start (Play opens a map of these, src/startmap.js): 'last' (your saved spot), 'random' or a town.
// Each choice's spawn is worked out once and its streets start downloading; the likely one (your saved spot, else
// Random) is picked straight away and its streets are built while you're in the menu (menuFocus), so Play is quick.
const spawnPs = new Map();
let menuFocus = { x: W.places.menu.x, z: W.places.menu.z };
function spawnFor(id) {
  if (id.startsWith('p:')) return meet.spawnBy(id.slice(2)); // (next to a friend: where they are now, never kept)
  if (!spawnPs.has(id)) {
    const home = /^(prop|gar):/.test(id) && property.byId.get(id.slice(id.indexOf(':') + 1)); // (gar: one of your garages or hangars)
    const p = id === 'story' ? (savedPos && !story.autoNext() && story.midMission() ? W.spawnNear(savedPos.x, savedPos.z, savedPos.h || 0, !savedPos.s) : W.spawnNear(STORY_HOME.x, STORY_HOME.z, STORY_HOME.h, true)) // (story mode: home, or where Flynn was if a mission's half done)
      : home ? W.spawnNear(home.x, home.z, home.h + Math.PI, true).then((sp) => ({ ...sp, x: home.x, z: home.z, h: home.h + Math.PI }))
      : id === 'starter' ? W.spawnNear(meet.STARTER.x, meet.STARTER.z, 0, false).then((sp) => ({ ...sp, town: 'Davenport' })) // (a brand-new character: downtown, review CRE-02)
      : id === 'last' && savedPos ? W.spawnNear(savedPos.x, savedPos.z, savedPos.h || 0, !savedPos.s) : W.spawnIn(id === 'last' || id === 'random' ? 'Random' : id);
    spawnPs.set(id, p.then((sp) => { W.prefetch(sp.x, sp.z, 260); return sp; }));
  }
  return spawnPs.get(id);
}
// A new player (no saved spot) gets Random as the default, but only its map data is fetched (spawnFor's prefetch): its
// streets and region models are built once Play is pressed, not in the menu for a town they may not pick (review PRF-15:
// a random Geneseo was 36 models). menuGuess: menuFocus is that guess. Only the latest default counts (a slow Random
// spawn could land after Last location's).
let menuGuess = true, menuWant = null;
// a brand-new character: nowhere saved and nothing owned. Random or Davenport starts them downtown (meet.STARTER)
const newbie = () => !STORY && !savedPos && !property.homes().length && !property.garages().length;
const firstId = (id) => (newbie() && (id === 'random' || id === 'Davenport') ? 'starter' : id);
function menuDefault(id) { menuWant = id; menuGuess = id === 'random'; spawnFor(id).then((sp) => { if (!playing && menuWant === id) menuFocus = { x: sp.x, z: sp.z }; }); }
menuDefault(STORY ? 'story' : 'random');
fx.initFx(scene); vfx.initVehFx(scene); fx.setListener(camera); // sounds are heard (panned, faded, doppler-shifted) from the camera
initWalkers(scene);
initDayNight({ scene, sun, hemi, skyMat: scene.userData.sky.material, renderer });
initCarEnv(renderer, scene.userData.sky.material); // the street the cars' paint and glass reflect
initLife(scene);
initEconomy(scene, { saved: () => markDirty(),
  announce: (t, sub, c) => ui.announce(t, sub, c || '#8fe38a'),
  sound: (k) => (k === 'goal' ? fx.soundGoal() : fx.soundCash()),
  feed: (t) => ui.addFeed(t),
});
const enginesReady = Promise.all([
  initPhysics().catch((e) => console.warn('physics unavailable', e)),
]);
initCarLights(scene);
const vehicles = createAllVehicles(scene, []);
initFarCars(scene);
await Promise.race([document.fonts.load('16px "Pricedown Bl"'), new Promise((r) => setTimeout(r, 3000))]).catch(() => {}); // the map labels use it
ui.drawMapBase();
ui.setTurfs(GANGS);
// the weapon wheel (src/wheel.js), with the drug stash as one of its cards
const wheel = createWheel({ weapons: WEAPONS, current: () => me.weapon, owned: (i) => me.owned.has(i), ammo: (i) => ammoOf(i), unlimited: UNLIMITED_AMMO, equip: (i) => selectWeapon(i),
  take: (i) => takeDrug(i), closed: () => { wheelOpen = false; }, sound: (k) => fx.soundUi(k), wardrobe: () => wardrobeItems(), wear: (id) => wearToggle(id),
  parts: (i) => (gunmods.fits(WEAPONS[i].model) ? gunmods.describe(WEAPONS[i].model, gunmods.code(i)) : ''), armor: () => me.armor, skey,
  radio: () => { const st = currentStation(); return { can: !!me.veh && !me.veh.T.bike, name: st.name, sub: st.sub || '' }; }, nextRadio: () => { if (me.veh && !me.veh.T.bike) nextStation(); } });
const vehById = new Map(vehicles.map((v) => [v.id, v]));
const remotes = new Map();
// Every event we send goes through here: a hit on another player (not a townsperson's or the police's, np) counts as
// attacking someone, which keeps passive mode off for 30 s (src/passive.js)
function sendEvent(type, d) {
  if (type === 'hit' && d && !d.np) passive.attacked();
  return netSendEvent(type, d);
}
// Is damage between us and player uid off? Either of us in passive mode (src/passive.js). Police / townspeople / our own: never.
const pvpOff = (uid) => !!uid && uid !== 'police' && uid !== net.uid && (passive.isOn() || !!remotes.get(uid)?.passive);
net.bountyOn = (u) => bounty.on(u); // (net.js stamps contract hits: stampBk)
const grenades = [];

const me = {
  name: '', look: null, ch: null, x: 0, y: 0, z: 0, h: 0, vy: 0, vx: 0, vz: 0, hp: 100, dead: false, deadT: 0,
  stars: 0, unseen: 0, weapon: 2, cd: 0, swing: 0, veh: null, seat: 0, swim: false, grounded: true, moveSpeed: 0,
  shotSeq: 0, shot: [0, 0, 0], hitCd: 0, lastBy: '', lastByUid: '',
  armor: 0, owned: new Set(START_OWNED), ammo: startAmmo(), reloadT: 0, aimT: 0, lockOn: null,
};
let aiming = false;
let playing = false, isHost = true, shake = 0, lastAttack = -1e9, hostHold = 0;
let myAct = null; // the player's current action pose { n, k, side } (src/anim.js), also sent to other players
let wheelOpen = false;

// ---------- input ----------
const keys = new Set();
let mouseDown = false, clicked = false, clickAt = 0, locked = false, typing = false;
let camYaw = 0, camPitch = 0.22, lastMouse = 0;
addEventListener('keydown', (e) => {
  if (consoleOpen()) return; // its input handles its own keys
  if (e.target.tagName === 'TEXTAREA' && e.key !== 'Escape') return; // writing a bug report
  if (typing) {
    if (e.key === 'Enter') { const m = ui.el.chatInput.value.trim(); if (m) sayChat(m.slice(0, 120)); closeChat(); }
    else if (e.key === 'Escape') closeChat();
    else if (e.key === 'Tab') { e.preventDefault(); setChatMode(!crewChat); } // Tab: everyone <-> your crew
    return;
  }
  if (!playing) return;
  if (snap.cameraOn() && snap.key(e)) { keys.clear(); return; } // (the Instasnap camera: F, Enter / Space, Esc; no walking off)
  if (shopOpen && e.key === 'Backspace' && shopBack && !e.repeat) { e.preventDefault(); shopBack(); return; } // (a sub-list: up a level, clothesmenu.js)
  if (shopOpen && (e.key === 'Escape' || e.key === 'Backspace' || e.code === 'KeyE') && !e.repeat) { e.preventDefault(); closeShop(); return; }
  if (shopOpen && shopKey(e)) return;
  if (paused) { pauseKey(e); return; }
  if (e.code === 'Backquote' && !e.repeat && !minigames.isOpen()) { e.preventDefault(); keys.clear(); mouseDown = false; aiming = false; closeWheel(false); document.exitPointerLock?.(); openConsole(); return; }
  if (blackedOut() && e.key !== 'Escape') { e.preventDefault(); return; } // passed out: no moving, shooting or using things
  // stuck in a wall or a building: K with the weapon wheel up kills you, to respawn clear of it (Dain, 2026-12-14)
  if (wheelOpen && e.code === 'KeyK' && !e.repeat && playing && !me.dead) { // (a second K within 3 s confirms: Dain, 2026-12-17)
    e.preventDefault();
    if (performance.now() - killArm > 3000) { killArm = performance.now(); ui.flashPrompt('Kill yourself? Press K again to confirm'); return; }
    killArm = 0; keys.clear();
    if (inCombat()) { // (killing yourself mid-fight is leaving it: the same fine, review ECO-11)
      const f = combatFine('Killed yourself in a fight'); saveNow();
      if (f > 0) ui.announce?.('COMBAT LOGGED', `You quit a fight: -$${f.toLocaleString('en-US')}`, '#e53935');
    }
    me.lastBy = ''; me.lastByUid = ''; die(); return;
  }
  if (wheelOpen && wheel.key(e, wheelKey)) { e.preventDefault(); return; } // wheel up: arrows step round it, Q / E switch guns in a slice, F favourite, Enter picks, Esc closes
  if (imenu.isOpen() && imenu.key(e)) return; // the interaction menu: arrows, Enter, Backspace, Esc / I (WASD still move)
  if (phone.key(e)) { e.preventDefault(); mouseDown = false; aiming = false; me.lockOn = null; return; } // phone up: arrows / Enter / Backspace / Esc belong to it; drop held fire/aim
  if (e.key === 'Escape' && !locked) { openPause(); return; }
  if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyT' && !phone.isOpen()) { e.preventDefault(); openChat(); } // (not over the phone)
  if ((e.code === 'Tab' || e.code === 'KeyQ') && !phone.isOpen()) { e.preventDefault(); if (wheelOpen) closeWheel(false); else { openWheel(); wheelKey = e.code; wheelAt = performance.now(); } } // (again with the stash up: closes it)
  if (/^Digit[1-8]$/.test(e.code) && !wheelOpen && !phone.isOpen() && !imenu.isOpen() && !me.dead && !minigames.isOpen()) { const i = wheel.slotGun(+e.code.slice(5)); if (i >= 0 && i !== me.weapon) { selectWeapon(i); fx.soundUi('click'); } } // 1-8: a wheel slice's favourite (WHL-02)
  if (e.code === 'KeyM') { imenu.close(false); document.exitPointerLock?.(); openPause('map'); }
  if (e.code === 'KeyI' && !phone.isOpen() && !wheelOpen && !me.dead && !minigames.isOpen() && !snap.cameraOn()) { keys.delete('KeyI'); if (!imenu.isOpen()) imenu.open(); } // the interaction menu (src/imenu.js)
  if (e.code === 'KeyE' && STORY && playing && !me.dead && story.use()) return; // (story freeplay: Flynn's TV)
  if (e.code === 'KeyE' && !STORY && playing && !me.dead && !typing && (heist.use() || cheist.use())) return; // (the bank / casino heist: stairs, takedowns, hold-E spots)
  if (e.code === 'KeyE' && !STORY && playing && !me.dead && !typing && !me.enter && (act.use('E') || careers.use())) return; // (activities and career depots: src/activities, src/careers.js)
  if (e.code === 'KeyE') { const d = doorNear(); if (d) useDoor(d); else if (!(playing && !me.dead && !interior.room && !me.seat && acceptOffer(me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z, me.veh)) && !useStore() && !useAtm()) toggleVehicle(); }
  if (e.code === 'Space' && me.sky) pullChute();
  if (e.code === 'Space' && playing && dodgeKey()) keys.delete('Space'); // a dodge in a fist fight, not a jump (people/brawl.js)
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyN' && me.veh && me.veh.T.jet && !me.seat && !me.dead) { if (me.shield > 0) dropShield(); mil.jetMissile(me.veh); } // flying the jet: N fires a missile (not the radio)
  else if (e.code === 'KeyN' && me.veh && !me.veh.T.bike) { const st = nextStation(); ui.flashPrompt(st.sub ? `📻 ${st.name} · ${st.sub}` : st.name); }
  if (e.code === 'KeyP') callMechanic();
  if (e.code === 'KeyV' && STORY && !me.veh && !me.dead && !typing && playing && !paused) story.rage.hit(); // story mode: a hit of Flynn's vape (rage.js)
  if (e.code === 'KeyV' && me.veh && !me.dead && !typing) { vcam = (vcam + 1) % 3; try { localStorage.setItem('tat-vcam', vcam); } catch { /* private window */ } } // vehicle camera
  if (e.code === 'KeyK' && !me.dead) openStash(); // the drug stash: the wheel's Stash cards (drugs.js)
  if (e.code === 'KeyY' && !me.veh && !me.dead) offerDrugs(me); // sell to the nearest passer-by (dealers.js)
  if (e.code === 'KeyJ' && !(playing && !me.dead && !STORY && act.use('J')) && !toggleJob()) ui.flashPrompt('No side job for this ride'); // (in a stopped boat J fishes: src/activities) // taxi, ambulance, fire truck, police car, scooter
  if (e.code === 'KeyH' && me.veh && !me.seat && !me.dead) { if (me.veh.T.ebike) ebikes.bell(); else { modHorn(me.veh); startleNear(me.veh.x, me.veh.z); } } // horn (carmods.js: the car's own horn mod)
  else if (e.code === 'KeyG' && !e.repeat && me.veh && me.veh.load && !me.seat && !me.dead) { if (Math.abs(me.veh.speed || 0) < 2) dropLoad(me.veh); else ui.flashPrompt('Stop to set it down'); } // the rollback's load off the deck
  else if (e.code === 'KeyG' && me.veh && me.veh.T.jet && !me.seat && !me.dead) { if (me.veh.air > 0) { me.veh.gear = me.veh.gear === 0 ? 1 : 0; fx.soundUi('click'); writeVeh(me.veh, true); } } // jet: landing gear up / down
  else if (e.code === 'KeyG' && me.veh && me.veh.T.name === 'Semi truck' && !me.seat && !me.dead && (trailer.hasTrailer(me.veh) || !stickies.length || trailer.droppedNear(me.veh.x, me.veh.z, 6).length)) { const n = trailer.useKey(me.veh); if (n) { ui.flashPrompt(n); writeVeh(me.veh, true); } } // Semi: drop / hook the trailer
  else if (e.code === 'KeyG' && !me.dead && stickies.length) detonateStickies(); // sticky bombs you've placed (0.9.00)
  else if (e.code === 'KeyG' || e.code === 'KeyH') talk(e.code === 'KeyG');
  if (e.code === 'KeyC' && me.swim && !me.veh && !me.dead) swim.dive(me); // (held: swim down)
  else if (e.code === 'KeyC' && playing && !me.veh && !me.dead && !typing && !cover.active()) me.crouch = !me.crouch;
  if (e.code === 'KeyF' && !me.veh && !me.dead && !me.swim && !me.enter && !me.move && !me.ch.rag && !me.rag && !anim.busy()) { if (cover.press(me, Math.sin(camYaw), Math.cos(camYaw))) me.crouch = false; } // take cover (src/cover.js)
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === wheelKey && wheelOpen) wheelLetGo(); });
addEventListener('blur', () => { keys.clear(); mouseDown = false; });
canvas.addEventListener('click', () => { if (playing && !typing && !consoleOpen()) { lockMouse(); fx.unlockAudio(); } });
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (!locked) mouseDown = false;
  if (locked) { closePause(); imenu.close(false); } // (a click back into the game closes the interaction menu)
  else if (playing && !typing && !consoleOpen() && !wheelOpen && !shopOpen && !imenu.isOpen() && !phone.unlocked() && !minigames.isOpen() && !(STORY && story.ownsEsc())) openPause(); // Esc with the phone up only backs the phone
});
addEventListener('mousemove', (e) => {
  if (!locked) return;
  if (wheelOpen) {
    wheel.move(e.movementX, e.movementY);
    return;
  }
  const sens = (aiming ? combat.aimSens(WEAPONS[me.weapon]) : 0.0034) * settings.sens;
  camYaw -= e.movementX * sens;
  camPitch = clamp(camPitch + e.movementY * sens * (settings.invertY ? -1 : 1), me.veh ? (aiming && WEAPONS[me.weapon].kind === 'gun' ? -1.1 : -0.5) : -1.2, 1.2); // (on foot, or aiming from a seat, you can look right up at a helicopter)
  if (me.lockOn && combat.pullLock(e.movementX, e.movementY)) me.lockOn = null; // a hard pull away breaks the lock-on
  else if (me.lockOn) { me.lockOff.y -= e.movementX * sens; me.lockOff.p += e.movementY * sens * (settings.invertY ? -1 : 1); } // small moves nudge the aim on the target (up to the head) and it stays there
  lastMouse = performance.now();
});
addEventListener('mousedown', (e) => {
  if (snap.cameraOn()) { if (locked && e.button === 0) snap.click(); return; } // (a click takes the photo; the first one only grabs the mouse)
  if (wheelOpen && locked && e.button === 0) { wheel.pick(); return; } // (unlocked, the cards take the click)
  if (!locked || wheelOpen || blackedOut() || phone.isOpen()) return; // no shooting, aiming or melee on the phone
  // a trackpad's right click: Option+click or Ctrl+click aims like the right button (Dain, 2026-12-13: a Mac trackpad, holding
  // up a store counter); held until that click lets go
  const right = e.button === 2 || (e.button === 0 && (e.altKey || e.ctrlKey));
  if (right && e.button === 0) padAim = true;
  else if (e.button === 0) { mouseDown = true; clicked = true; clickAt = performance.now(); }
  if (right && me.veh && me.veh.T.jet && !me.seat && !me.dead) { if (me.shield > 0) dropShield(); mil.jetMissile(me.veh); return; } // (military.js)
  if (right) { aiming = true; me.lockOn = findLockTarget(); me.lockT = 0; me.lockOff = { y: 0, p: 0 }; combat.resetLock(); }
});
let padAim = false;
// controllers (src/gamepad.js): buttons arrive as key events; the triggers fire and aim; sticks are read in updatePlayer,
// driveUpdate and padTick. live(): the trigger works without the mouse grabbed while a controller is in use
const live = () => locked || gamepad.active();
const padMode = () => (!playing || paused || shopOpen || typing || consoleOpen() || phone.isOpen() || imenu.isOpen() || minigames.isOpen() ? 'menu' : wheelOpen ? 'wheel' : me.veh && !me.seat ? 'drive' : 'foot');
gamepad.initGamepad({
  mode: padMode, locked: () => locked, exitLock: () => document.exitPointerLock?.(), back: () => (phone.isOpen() || shopOpen ? 'Backspace' : 'Escape'),
  fire: (d) => { if (d) { if (wheelOpen || blackedOut() || phone.isOpen()) return; mouseDown = true; clicked = true; clickAt = performance.now(); } else mouseDown = false; },
  aim: (d) => { if (d && !wheelOpen && !phone.isOpen() && !blackedOut()) { aiming = true; me.lockOn = null; combat.resetLock(); } else if (!d) { aiming = false; me.lockOn = null; } }, // (no lock-on snap from a controller: the gentle assist in gamepad.js instead)
  wheelAim: (x, y) => wheel.aim(x, y),
  eye: () => ({ x: me.x, y: me.y + 1.5, z: me.z, yaw: camYaw }),
  los: (x, y, z) => W.lineOfSight(me.x, me.y + 1.5, me.z, x, y, z),
  targets: () => {
    const out = [];
    for (const u of police.cops.values()) if (!police.isDown(u) && !u.parked) { const P = police.posOf(u); out.push({ x: P.x, y: (P.y || 0) + 1.2, z: P.z, player: false }); }
    for (const w of walkers) if (!w.dead && !w.ch.rag && Math.abs(w.x - me.x) < 60 && Math.abs(w.z - me.z) < 60) out.push({ x: w.x, y: (w.y || 0) + 1.2, z: w.z, player: false });
    for (const r of remotes.values()) if (!r.dead && !r.hideRoom) out.push({ x: r.x, y: r.y + 1.2, z: r.z, player: true }); // (players: only ever a slowdown)
    return out;
  },
});
function padTick(dt) {
  gamepad.poll(frameRaw || dt);
  if (!playing || paused || wheelOpen || shopOpen || phone.isOpen() || me.dead || !gamepad.active()) return;
  const l = gamepad.look(dt, aiming && !me.veh, settings.sens);
  if (!l.yaw && !l.pitch) return;
  camYaw += l.yaw;
  camPitch = clamp(camPitch + l.pitch * (settings.invertY ? -1 : 1), me.veh ? -0.5 : -1.2, 1.2);
  lastMouse = performance.now();
}
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2 || (e.button === 0 && padAim)) { padAim = false; aiming = false; me.lockOn = null; } });
addEventListener('wheel', (e) => { if (wheelOpen) { e.preventDefault(); wheel.scroll(e.deltaY || e.deltaX); } }, { passive: false }); // scroll / two-finger swipe steps round the wheel
addEventListener('contextmenu', (e) => { if (playing) e.preventDefault(); });
// crew chat (Dain 2026-12-17): Tab in the chat box switches between everyone and your crew; it stays on what you
// picked (localStorage tat-chat-crew) and falls back to everyone when you're not in a crew
let crewChat = false; try { crewChat = localStorage.getItem('tat-chat-crew') === '1'; } catch { /* private mode */ }
const chatMode = document.getElementById('chatMode');
const canCrewChat = () => net.online && !STORY && !!crews.myId();
function setChatMode(on) {
  if (on && !canCrewChat()) { ui.addFeed(net.online && !STORY ? "You're not in a crew" : 'Crew chat is online only'); on = false; }
  crewChat = on; try { localStorage.setItem('tat-chat-crew', on ? '1' : '0'); } catch { /* private mode */ }
  showChatMode();
}
function showChatMode() {
  const crew = crewChat && canCrewChat(), c = crew ? crews.mine() : null;
  chatMode.hidden = ui.el.chatInput.hidden;
  chatMode.textContent = crew ? `CREW${c?.k ? ' [' + c.k + ']' : ''}` : 'ALL';
  chatMode.classList.toggle('crew', crew); chatMode.style.setProperty('--crew', c?.c || '#43a047');
  ui.el.chatInput.placeholder = crew ? 'Say something to your crew · Tab: everyone · Enter to send' : 'Say something · Tab: crew chat · Enter to send · Esc to cancel';
}
function sayChat(m) {
  if (crewChat && canCrewChat()) {
    sendCrewChat(crews.myId(), me.name, m).then((ok) => { if (!ok) ui.addFeed("Crew chat isn't available"); });
  } else sendChat(me.name, m);
}
setInterval(() => watchCrewChat(canCrewChat() ? crews.myId() : null), 2000); // join / leave a crew: follow its chat
function openChat() {
  typing = true; keys.clear(); mouseDown = false;
  ui.el.chatInput.hidden = false; showChatMode();
  document.exitPointerLock?.();
  setTimeout(() => ui.el.chatInput.focus(), 0);
}
function closeChat() {
  typing = false; ui.el.chatInput.value = ''; ui.el.chatInput.hidden = true; ui.el.chatInput.blur(); chatMode.hidden = true;
}
// ---------- pause menu, map and waypoint ----------
let paused = false, waypoint = null, pausedAt = 0;
const pauseTabs = [...ui.el.pauseTabs.querySelectorAll('[data-tab]')];
function openPause(tab) {
  if (!playing) return;
  paused = true; keys.clear(); mouseDown = false; pausedAt = performance.now();
  if (STORY) fx.suspendAudio(true); // (and its sound)
  document.getElementById('pauseName').textContent = me.name;
  ui.el.pause.hidden = false;
  showTab(tab || pauseTabs.find((b) => b.classList.contains('on')).dataset.tab);
}
function stepTab(d) { const i = pauseTabs.findIndex((b) => b.classList.contains('on')); showTab(pauseTabs[(i + d + pauseTabs.length) % pauseTabs.length].dataset.tab); }
// GTA keys while paused: Q/E or arrows switch tabs, Esc goes back to the game (click the game to grab the mouse again)
function pauseKey(e) {
  if (e.repeat || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; // sliders keep their arrow keys
  if (e.key.startsWith('Arrow') && ui.mapActive()) return; // on the map the arrows pan it (ui.js)
  if (e.code === 'KeyQ' || e.key === 'ArrowLeft') stepTab(-1);
  else if (e.code === 'KeyE' || e.key === 'ArrowRight') stepTab(1);
  else if (e.key === 'Escape' && performance.now() - pausedAt > 400) closePause(); // the Esc that unlocked the mouse also opened this
}
function closePause() { if (shopOpen) { shopOpen = false; document.getElementById('shop').hidden = true; } if (STORY && paused) fx.suspendAudio(false); paused = false; ui.el.pause.hidden = true; }
function showTab(tab) {
  for (const b of ui.el.pauseTabs.querySelectorAll('button')) b.classList.toggle('on', b.dataset.tab === tab);
  for (const p of ui.el.pause.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== tab;
  for (const k of ui.el.pause.querySelectorAll('[data-keys]')) k.hidden = !k.dataset.keys.split(' ').includes(tab); // (the footer shows this tab's keys)
  if (tab === 'map') drawPauseMap();
  if (tab === 'goals') drawGoals();
  if (tab === 'stats') drawStats();
  if (tab === 'players') { ui.setPlayers(playerRows(), net.online, meet.joinLink(account().guest ? '' : account().name || me.name), plAdd); if (!STORY) document.getElementById('olStory').hidden = !storyOpen(); }
}
// story mode's Online tab: no player list, but the way out (Dain, 2026-12-13): straight Online (the town map), or the main
// menu. Both reload out of story mode; the story saves on the way (pagehide: saveNow, storyPush)
// Online's own way out (Dain 2026-12-15: "leave online or leave story mode and go back to main menu instead of having to
// refresh everything"): Main Menu, or straight into Story Mode once it's unlocked. Every way out saves first and skips
// the boot intro on the way back (tat-go 'menu': index.html leaves the intro off, modePick.resume ignores it).
const leaveTo = (story, go) => { fx.soundUi('confirm'); saveNow(); try { sessionStorage.setItem('tat-go', go); } catch { /* private mode */ } switchMode(story); };
if (STORY) {
  document.getElementById('storyLeave').hidden = false; document.getElementById('playerList').hidden = true; document.getElementById('onlineLeave').hidden = true;
  document.getElementById('slOnline').addEventListener('click', () => leaveTo(false, '1'));
  document.getElementById('slMenu').addEventListener('click', () => leaveTo(false, 'menu'));
} else {
  document.getElementById('olMenu').addEventListener('click', () => leaveTo(false, 'menu'));
  document.getElementById('olStory').addEventListener('click', () => leaveTo(true, '0'));
}
function drawStats() {
  const rows = [['Cash', '$' + eco.cash.toLocaleString('en-US')], ['Bank', '$' + eco.bank.toLocaleString('en-US')], ['Stores robbed', eco.robbed], ['Cars jacked', eco.jacked], ['Cop cars wrecked', eco.copCars],
    ['Goals complete', `${eco.done.size} / ${GOALS.length}`], ['Wanted level', '★'.repeat(wanted.stars) || 'None']];
  document.getElementById('statList').innerHTML = rows.map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('');
}
function drawGoals() {
  const ul = document.getElementById('goalList');
  ul.innerHTML = '';
  for (const g of GOALS) {
    const li = document.createElement('li'), done = eco.done.has(g.id);
    li.className = done ? 'done' : '';
    const prog = g.max && !done ? `<span class="prog">${Math.min(g.get(), g.max)}/${g.max}</span>` : '';
    li.innerHTML = `<span class="check">${done ? '✔' : '○'}</span><span>${g.text}${prog}</span><span class="reward">$${g.reward.toLocaleString('en-US')}</span>`;
    ul.append(li);
  }
}
ui.el.pauseTabs.addEventListener('click', (e) => { const t = e.target.closest('button'); if (t) t.dataset.dir ? stepTab(+t.dataset.dir) : showTab(t.dataset.tab); });
ui.el.resumeBtn.addEventListener('click', () => { closePause(); lockMouse(); fx.unlockAudio(); });
// click sets / clears the waypoint; held back a moment so a double-click (zoom in, ui.js) doesn't also move it
let wpClickT = 0;
ui.el.bigmap.addEventListener('click', (e) => {
  clearTimeout(wpClickT);
  if (ui.bigMapDragged() || e.detail > 1) return;
  const p = ui.bigMapToWorld(e);
  wpClickT = setTimeout(() => {
    waypoint = waypoint && Math.hypot(waypoint.x - p.x, waypoint.z - p.z) < 40 ? null : p;
    gpsRoute = waypoint ? planRoute(me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z) : null; routeT = 3;
    drawPauseMap();
  }, 260);
});
// ---------- GPS: a route along real streets to the waypoint ----------
// (in a plane, helicopter or boat it's a straight line to the waypoint instead: no streets up there)
let gpsRoute = null, routeT = 0;
const gpsDirect = () => !!(me.veh && (me.veh.T.plane || me.veh.T.heli || me.veh.T.boat));
// the GPS keeps you off Arsenal Island (5 stars and soldiers) unless you start or end there (Dain, 2026-12-18)
const streetRoute = (x, z) => W.route(x, z, waypoint.x, waypoint.z, inBase(x, z) || inBase(waypoint.x, waypoint.z) ? {} : { avoid: inBase });
function planRoute(x, z) { return gpsDirect() ? [[x, z], [waypoint.x, waypoint.z]] : streetRoute(x, z); }
function updateRoute(dt) {
  if (!waypoint) { gpsRoute = null; gpsEl.hidden = true; gpsLift(); return; }
  const x = me.veh ? me.veh.x : me.x, z = me.veh ? me.veh.z : me.z;
  routeT -= dt;
  const direct = gpsDirect();
  if (direct) { gpsRoute = [[x, z], [waypoint.x, waypoint.z]]; gpsRoute.direct = true; }
  else if (gpsRoute && gpsRoute.direct) { gpsRoute = streetRoute(x, z); routeT = 3; } // landed / got out: back to the streets
  else if (gpsRoute) {
    // follow along: drop the points already passed, and re-plan if you leave the route
    gpsRoute[0] = [x, z];
    while (gpsRoute.length > 2 && Math.hypot(gpsRoute[2][0] - x, gpsRoute[2][1] - z) < Math.hypot(gpsRoute[2][0] - gpsRoute[1][0], gpsRoute[2][1] - gpsRoute[1][1]) + 2) gpsRoute.splice(1, 1);
    const off = Math.hypot(gpsRoute[1][0] - x, gpsRoute[1][1] - z) > 45;
    if (routeT <= 0 && off) { gpsRoute = streetRoute(x, z); routeT = 3; }
  } else if (routeT <= 0) { gpsRoute = streetRoute(x, z); routeT = 3; }
  gpsText(x, z);
}
// "In 120 m turn right onto Brady Street"
const gpsEl = Object.assign(document.createElement('div'), { id: 'gpsNext', hidden: true });
document.getElementById('hud').append(gpsEl);
let gpsTextT = 0, gpsHpx = -1;
// the feed (texts, kills, notices) sits just above the directions, however many lines they take (Dain, 2026-12-14:
// a text card covered a two-line turn)
function gpsLift() { const h = gpsEl.hidden ? 0 : gpsEl.offsetHeight + 6; if (h !== gpsHpx) { gpsHpx = h; ui.el.hud.style.setProperty('--gpsH', h + 'px'); } }
function gpsText(x, z) {
  gpsTextT -= 0.016; if (gpsTextT > 0) return; gpsTextT = 0.25;
  const R = gpsRoute;
  if (!R || R.length < (R && R.direct ? 2 : 3) || !waypoint) { gpsEl.hidden = true; gpsLift(); return; }
  let dist = Math.hypot(R[1][0] - x, R[1][1] - z), msg = null;
  for (let i = 1; i < R.length - 1; i++) {
    const ax = R[i][0] - R[i - 1][0], az = R[i][1] - R[i - 1][1], bx = R[i + 1][0] - R[i][0], bz = R[i + 1][1] - R[i][1];
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la > 0.5 && lb > 0.5) {
      const turn = Math.atan2(ax * bz - az * bx, ax * bx + az * bz); // + = right (x east, z south)
      if (Math.abs(turn) > 0.6) {
        const q = W.nearestEdge(R[i][0] + (bx / lb) * Math.min(12, lb), R[i][1] + (bz / lb) * Math.min(12, lb), 10);
        const onto = q && q.e.name ? ` onto ${q.e.name}` : '';
        const dir = Math.abs(turn) > 2.4 ? 'Make a U-turn' : turn > 0 ? 'Turn right' : 'Turn left';
        msg = `<b>${turn > 0 ? '↱' : '↰'}</b>${dist < 25 ? 'Now' : `In ${fmtDist(dist)}`} · ${dir}${onto}`;
        break;
      }
    }
    dist += lb;
  }
  if (!msg) msg = `<b>⚑</b>${dist < 60 ? 'Arriving at your waypoint' : `Waypoint in ${fmtDist(dist)}`}`;
  if (gpsEl.innerHTML !== msg) gpsEl.innerHTML = msg;
  gpsEl.hidden = false; gpsLift();
}
// map blips carry a type (icon, colour and legend row live in ui.BLIP_TYPES)
function mapBlips() {
  const b = poiBlips().slice();
  for (const h of W.places.hospitals) b.push({ x: h.x, z: h.z, type: 'hospital', name: h.name.replace(/^MercyOne /, '') });
  for (const p of police.stations()) b.push({ x: p.x, z: p.z, type: 'police', name: p.name });
  b.push(...storeList(true));
  for (const e of eventBlips()) b.push({ type: 'event', ...e });
  for (const e of story.blips()) b.push({ type: 'event', ...e });
  b.push(...egg.blips());
  if (!STORY) b.push(...robt.blips(), ...loot.blips()); // (robberies: the armored truck, a dragged-off ATM, the fences)
  b.push(...cargoBlips());
  b.push(...garage.blips(), ...modshop.blips());
  b.push(...property.blips());
  b.push(...mil.blips()); // the tanks and jets at Rock Island Arsenal
  b.push(...ebikes.blips(me.x, me.z));
  b.push(...dealerBlips(true, me.x, me.z), ...biz.bizBlips(true, me.x, me.z));
  b.push(...crewbiz.blips(true)); // crew businesses (src/crewbiz.js)
  b.push(...heist.blips(), ...cheist.blips()); // the bank / casino heist on (src/heist.js, src/cheist.js)
  if (!STORY) b.push(...act.blips(), ...careers.blips()); // the activities and career depots (Phase 10)
  for (const r of remotes.values()) if (!r.dead) { const ct = crews.tagOf(r.uid), nm = (ct ? `[${ct.k}] ` : '') + r.name; b.push({ x: r.vehObj ? r.vehObj.x : r.x, z: r.vehObj ? r.vehObj.z : r.z, type: bounty.on(r.uid) ? 'bounty' : ct?.rival ? 'rival' : (ct?.mate || ct?.ally) ? 'crew' : friends.isFriend(r.uid) ? 'friend' : 'player', tint: !bounty.on(r.uid) && (ct?.mate || ct?.ally) ? ct.c : performance.now() - (r.loudAt || -1e9) < 5000 ? '#ff3b30' : undefined, name: bounty.on(r.uid) ? `${nm} (${bounty.short(bounty.amount(r.uid))})` : nm }); }
  return b;
}
const STORE_TYPE = { rob: 'rob', guns: 'guns', clothes: 'clothes', casino: 'casino', bar: 'bar', furniture: 'furniture', barber: 'barber', tattoo: 'tattoo' }; // (Arnett Auto: a mod shop, modshop.js)
function storeList(all) {
  const out = [];
  for (const s of stores) {
    const type = STORE_TYPE[s.kind];
    // minimap: gun stores, garages and the casino from anywhere, robbable stores within 400 m (more would pile up on its edge),
    // clothes and bars only within 150 m; dimmed while the till is empty
    if (type && (all || s.kind === 'guns' || s.kind === 'body' || s.kind === 'casino' || s.kind === 'furniture' || Math.hypot(s.x - me.x, s.z - me.z) < (s.kind === 'rob' ? 400 : 150))) out.push({ x: s.x, z: s.z, type, name: s.kind === 'casino' ? 'The Arnett Belle casino' : s.name, dim: s.cooldown > 0 });
  }
  // the casinos only join the store list once their building streams in (the Arnett Belle with the riverfront tile, the
  // Isle Casino with its landmark), so from across town their icons were missing: a fixed spot until the real one exists
  for (const c of CASINO_SPOTS) if (!stores.some((s) => s.kind === 'casino' && Math.hypot(s.x - c.x, s.z - c.z) < 400)) out.push({ x: c.x, z: c.z, type: 'casino', name: c.name });
  return out;
}
const CASINO_SPOTS = [{ name: 'The Arnett Belle casino', x: 520, z: 486 }, { name: 'The Lucky Arnett', x: 5898, z: 17 }];
// real Davenport places from OSM -> blip type (churches, salons and the like stay off to keep the map readable)
// Map blips for real places you can do nothing at (OSM gas stations, shops, restaurants, cafes, banks, pharmacies,
// parks, schools, museums / theatres, fire stations) are gone (Dain, 2026-12-17: "the map has a lot going on"): the map
// only shows places with something to do (our stores, bars, mod shops, property, businesses, ATMs, jobs...). The
// walk-in stores, venues and everything else come from their own lists (storeList, garage, property, biz...).
function poiBlips() { return []; }
function drawPauseMap() { ui.drawBigMap(me, mapBlips(), waypoint, gpsRoute); }

function lockMouse() { try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* not allowed here */ } }
let lastWeapon = 0; // the weapon before this one: a quick tap of the wheel key swaps back to it (WHL-02)
function selectWeapon(i) {
  if (!me.owned.has(i)) return; // (0.9.00: bought at Arnett Arms)
  if (i !== me.weapon) lastWeapon = me.weapon;
  me.weapon = i; me.reloadT = 0; if (me.spin) fx.soundSpin(0); me.spin = 0; refreshWeaponHud();
}
function ammoOf(i) { return me.ammo[i] || (me.ammo[i] = { mag: 0, res: 0 }); }
// starting ammo (0.9.00): the pistol's mag and one box; everything else comes with the gun when you buy it
function startAmmo() {
  const a = {};
  WEAPONS.forEach((w, i) => { if (!w.melee) a[i] = START_OWNED.includes(i) ? { mag: w.mag, res: w.ammoPack } : { mag: 0, res: 0 }; });
  return a;
}
function refreshWeaponHud() {
  const w = WEAPONS[me.weapon], a = ammoOf(me.weapon);
  ui.setWeapon(w.name, w.melee ? '' : w.inf ? '∞' : w.grenade ? `× ${UNLIMITED_AMMO ? '∞' : a.mag + a.res}${w.sticky && stickies.length ? ` · ${stickies.length} set` : ''}` : me.reloadT > 0 ? 'Reloading…' : `${a.mag} / ${UNLIMITED_AMMO ? '∞' : a.res}`);
}
function startReload() {
  const w = WEAPONS[me.weapon], a = ammoOf(me.weapon);
  if (w.melee || w.grenade || w.inf || me.reloadT > 0 || a.mag >= w.mag || !hasRes(a)) return;
  me.reloadT = me.reloadDur = combat.reloadTime(w, a.mag > 0); fx.soundReload(w.name); refreshWeaponHud();
}
// Right-click aim: snap onto the nearest threat (or person) roughly where you're looking.
function findLockTarget() {
  // in a shop: the clerk and the other people in the room (the casino room sits underground, so lineOfSight below would
  // refuse them), the clerk first when they're about as close to the crosshair
  const R = interior.room;
  if (R) {
    let pick = null, ps = 0.7;
    for (const p of R.people || []) {
      if (p.dead) continue;
      const s = Math.abs(angDiff(camYaw, Math.atan2(p.x - me.x, p.z - me.z))) - (p === R.clerk ? 0.15 : 0);
      if (s < ps && Math.hypot(p.x - me.x, p.z - me.z) > 0.8) { ps = s; pick = p; }
    }
    return pick ? { ref: pick, kind: 'person' } : null;
  }
  let best = null, bs = 0.26;
  const consider = (x, y, z, ref, kind, far = 45) => {
    const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    if (d > far || d < 1) return;
    const off = Math.abs(angDiff(camYaw, Math.atan2(dx, dz)));
    const score = off + d * 0.004 - (kind === 'threat' ? 0.1 : 0);
    if (off < 0.35 && score < bs && W.lineOfSight(me.x, me.y + 1.5, me.z, x, y, z)) { bs = score; best = { ref, kind }; }
  };
  for (const u of police.cops.values()) if (!police.isDown(u) && !u.parked) { const P = police.posOf(u); consider(P.x, u.kind === 3 ? u.y : (P.y || 0) + 1.2, P.z, u, 'threat', u.kind === 3 ? 90 : 45); }
  for (const v of vehicles) if (v.T.heli && !v.exploded && v.air > 0 && v !== me.veh) consider(v.x, v.y + 1.4, v.z, v, 'heli', 90); // a helicopter in the air
  for (const w of walkers) if (!w.dead && !w.ch.rag) { const c = combat.chestOf(w.ch, w.x, w.y || 0, w.z, lockTmp); consider(w.x, c.y, w.z, w, w.mode === 'hostile' ? 'threat' : 'person'); }
  for (const r of remotes.values()) if (!r.dead && !r.hideRoom) { const c = combat.chestOf(r.ch, r.x, r.y, r.z, lockTmp); consider(r.x, c.y, r.z, r, 'player'); }
  return best;
}
// where the lock-on holds the crosshair: a person's chest as drawn (crouched, in cover, on a bike, swimming), so the
// locked shot lands on the body instead of over a crouched head
const lockTmp = { x: 0, y: 0, z: 0 }, lockP = { x: 0, y: 0, z: 0 };
function lockPos(t) {
  const r = t.ref;
  if (t.kind === 'threat' && r.kind !== undefined) { if (police.isDown(r)) return null; if (r.kind === 2 && r.ch) return combat.chestOf(r.ch, r.x, r.y || 0, r.z, lockP); const P = police.posOf(r); return { x: P.x, y: r.kind === 3 ? r.y : (P.y || 0) + (r.kind < 2 ? 1.0 : 1.2), z: P.z }; }
  if (t.kind === 'heli') return r.exploded || !vehById.has(r.id) ? null : { x: r.x, y: r.y + 1.4, z: r.z };
  if (r.dead || (r.ch && r.ch.rag)) return null;
  return r.ch ? combat.chestOf(r.ch, r.x, r.y || 0, r.z, lockP) : { x: r.x, y: (r.y || 0) + 1.2, z: r.z };
}
function openWheel(stash) {
  if (wheelOpen || me.dead) return;
  wheelOpen = true; mouseDown = false;
  wheel.show(stash);
}
function closeWheel(apply) {
  if (!wheelOpen) return;
  if (apply && !wheel.release()) return; // let go on the Stash card: the wheel stays up on the stash
  wheelOpen = false; wheel.hide();
}
// the wheel key let go (WHL-02): a quick tap with nothing picked swaps to the weapon you had before; held, it equips
// what's under the cursor
let wheelKey = '', wheelAt = 0;
function wheelLetGo() {
  wheelKey = '';
  if (performance.now() - wheelAt < 220 && !wheel.moved && wheel.mode === 'weapons') {
    wheelOpen = false; wheel.hide();
    if (me.owned.has(lastWeapon) && lastWeapon !== me.weapon) { selectWeapon(lastWeapon); fx.soundUi('click'); }
    return;
  }
  closeWheel(true);
}

// ---------- menu: one online world, joined straight from the main menu ----------
const netStatus = document.getElementById('netStatus');
// names: 1-16 characters, no markup or control characters (shown with textContent everywhere, this is belt and braces)
const cleanName = (s) => censor(String(s || '')).replace(/[<>&"'`\\\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const randomName = () => 'Player' + Math.floor(100 + Math.random() * 900);
let storedName = ''; try { storedName = cleanName(localStorage.getItem('tat-name')); } catch { /* private mode */ }
function setMyName(n) {
  me.name = n; storedName = n;
  try { localStorage.setItem('tat-name', n); } catch { /* ignore */ }
  netSetName(n);
  for (const el of [document.getElementById('nameField')]) if (el && document.activeElement !== el) el.value = n;
  if (me.ch && playing) markDirty();
}
// the welcome box (src/welcome.js): make an account or sign in on a first launch (or just a name, offline)
const welcome = initWelcome({ sound: (n) => fx.soundUi(n), cleanName, randomName, menu: ui.el.menu, focusMenu: () => { if (!playing && !ui.el.menu.hidden) mmItems[mmIndex()]?.focus({ preventScroll: true }); } });
// what the welcome box gave: a name (a new account's name is the player name), and the creator for a new account
function welcomed(r) {
  if (r?.name) setMyName(r.name);
  else if (!storedName) setMyName(me.name || randomName());
  if (r?.created) { acct.show(); setTimeout(() => openCreator('Create your character'), 400); }
  return !!r?.created;
}
// what a brand-new player is: no name and no updates visit before this launch (review CRE-04: no "What's new" for them)
const firstLaunch = (() => { try { return !storedName && !localStorage.getItem('tat-updates-seen') && !localStorage.getItem('tat-showcase-seen'); } catch { return false; } })();
// friends (src/friends.js): your town for your last-online record while playing
friends.initFriends({ card: (n, msg) => { if (playing) phone.card(n, msg); }, name: () => me.name, where: () => (playing ? W.townAt(me.x, me.z)?.name || 'out of town' : 'menu'), townAt: (x, z) => W.townAt(x, z)?.name || '' });
const connecting = connect().then(async (ok) => {
  netStatus.textContent = kickNote() || idleNote() || (ok ? 'Everyone plays in one world. Chat here or with T in the game.' : net.error);
  profile = await loadProfile();
  if (profile && profile.pos && typeof profile.pos.x === 'number') savedPos = profile.pos;
  if (!STORY) lstats.setData(profile?.ls); // (lifetime stats for the menu's Profile; applyProfile sets them again at Play)
  me.name = STORY ? 'Flynn' : storedName || cleanName(profile && profile.n) || randomName();
  me.look = STORY ? storyLook() : profile && Array.isArray(profile.look) ? normLook(profile.look) : randomLook();
  if (profile?.prop) property.setData(profile.prop, false); // (your places: spawn choices on the Play map; nothing refunded yet)
  property.ready(); // the listings (property.js): For Sale signs, your blips, the Play map's homes
  if (STORY) menuDefault('story');
  else if (savedPos) menuDefault('last'); // most people carry on where they left off: build those streets
  else if (newbie()) menuDefault('starter'); // (a new character starts downtown: build those streets)
  try { await joinWorld(me.name, me.look); }
  catch (e) { console.error(e); net.online = false; netStatus.textContent = "Couldn't join the online world: solo mode. (" + (e.code || e.message) + ')'; await joinWorld(me.name, me.look); }
  watchMarket((m) => market.setShared(m)); // one stock market for everyone (src/market.js; null: the rules refuse it, local market)
  if (!STORY) watchRobCd((all) => rob.setSharedCd(all)); // robbery cool-downs shared by everyone online (robbery.js)
  watchMktSeed((m) => market.setSeeds(m)); // the day seed mixed into company news and bond defaults (review ECO-10)
  initNameField();
  refreshOnline();
  friends.start(); // (signed in and in the world: your friends, requests, last online)
  // No guest play (Dain, 2026-12-21: "No more guest accounts either"): with the server reachable and accounts on, a
  // guest (a first launch, or an old guest save) makes an account or signs in before anything else; making one links
  // the guest, so the uid and progress stay. Out of reach (or accounts off): just a name, played solo as before.
  if (!STORY) {
    const mustAcc = net.online && account().guest && await accountsOn();
    if (mustAcc) {
      const had = !!(storedName || (profile && (profile.n || profile.cash || profile.look)));
      welcomed(await welcome.open({ accounts: true, noLater: true, name: storedName || cleanName(profile?.n),
        need: had ? 'Everyone plays on an account now. Make one (or sign in) to carry on: your money, cars and homes on this computer come with you.' : '' }));
    } else if (!storedName) {
      if (profile && cleanName(profile.n)) setMyName(me.name);
      else welcomed(await welcome.open({ accounts: false }));
    }
  }
});
// ---------- main menu: Play / Online / Character / Settings / Updates / Credits, by mouse or arrow keys ----------
// story mode: no Online or Character entries (Flynn is Flynn), and Story Mode becomes the way back to Online
const storyBtn = document.getElementById('storyBtn');
// Story Mode and Online aren't menu entries any more (Dain, 2026-12-13): Play opens a big chooser, Story Mode on the
// left, Online on the right (#mmMode, modePick below). Online is set five years after the story.
{
  // (review CRE-12: the Online row is back as "Players & chat": who's on, the chat and your friends before you drop in)
  const park = document.createElement('div'); park.hidden = true; document.body.append(park); park.append(storyBtn);
  if (STORY) park.append(document.getElementById('onlineBtn')); // (story mode is offline)
  if (STORY) park.append(document.getElementById('charBtn')); // (Flynn is Flynn)
  if (STORY) park.append(document.getElementById('profileBtn')); // (the Profile is the online character's)
  playBtn.dataset.desc = STORY ? "Carry on Flynn's story, or go back Online." : 'Choose Story Mode or Online, then drop into the Quad Cities: Davenport, Bettendorf, Rock Island, Moline and the towns around them, at full size.';
}
// Story Mode was locked behind the debug code in Settings while it was built (Dain, 2026-12-13); it's out for everyone
// as a beta now (Dain, 2026-12-15: STORY_OUT). Set it false to lock it again (the code then unlocks one browser).
const STORY_OUT = true;
const DEV_KEY = 'tat-dev-story', DEV_HASH = -1280850083;
const storyOpen = () => { if (STORY_OUT) return true; try { return localStorage.getItem(DEV_KEY) === '1'; } catch { return false; } };
const STORY_DESC = storyBtn.dataset.open; // index.html ships the locked look, so a stale cached script still shows SOON
const mdStory = document.getElementById('mdStory'), mdOnline = document.getElementById('mdOnline');
function lockStory() {
  mdStory.classList.toggle('soon', !STORY && !storyOpen());
  if (STORY) return;
  const open = storyOpen();
  storyBtn.classList.toggle('soon', !open);
  storyBtn.innerHTML = open ? 'Story Mode' : 'Story Mode <small>Soon</small>'; // (the menu's small tag, like Online's SOLO)
  storyBtn.dataset.desc = open ? STORY_DESC : "Coming soon: Flynn Arnett's story, played alone, with its own missions and money.";
}
lockStory();
{
  const box = document.getElementById('devCode'), out = document.getElementById('devOut');
  const hash = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
  if (storyOpen()) out.textContent = 'Story Mode unlocked';
  // (review CRE-15: hidden from players. It shows in a browser that has used a code before, or after Ctrl + Alt + D,
  // for the day something is locked behind it again)
  let devSeen = false; try { devSeen = localStorage.getItem(DEV_KEY) === '1'; } catch { /* private mode */ }
  const devRow = [box.labels?.[0] || document.querySelector('label[for="devCode"]'), box].filter(Boolean);
  const devShow = (on) => { for (const el of devRow) el.hidden = !on; };
  devShow(devSeen);
  addEventListener('keydown', (e) => { if (e.ctrlKey && e.altKey && e.code === 'KeyD') devShow(true); });
  const check = () => {
    const t = box.value.trim().toUpperCase(); if (!t) return;
    if (hash(t) === DEV_HASH) { try { localStorage.setItem(DEV_KEY, '1'); } catch { /* private mode */ } out.textContent = 'Story Mode unlocked'; fx.soundUi('confirm'); lockStory(); box.value = ''; }
    else { out.textContent = 'Wrong code'; fx.soundUi('error'); }
  };
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') check(); });
  box.addEventListener('change', check);
}
storyBtn.addEventListener('click', () => { if (!STORY && !storyOpen()) { fx.soundUi('error'); return; } fx.soundUi('confirm'); storyBtn.disabled = true; storyBtn.textContent = STORY ? 'Going online…' : 'Loading story…'; setTimeout(() => switchMode(!STORY), 150); });
const mmItems = [...document.querySelectorAll('.mmList button')], mmPanel = document.getElementById('mmPanel');
const mmHi = document.querySelector('.mmHi'), mmDesc = document.querySelector('.mmDesc');
const stillMotion = matchMedia('(prefers-reduced-motion: reduce)');
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }; // restart a CSS animation
mmItems.forEach((b, i) => b.style.setProperty('--i', i));
const borrowed = []; // the pause menu lends its Settings and Controls panels; they go back when you start
let mmOpen = null, mmCloseT = 0;
function giveBack() { clearTimeout(mmCloseT); if (!STORY) proPanel.hide(); for (const b of borrowed.splice(0)) b.home.append(b.el); mmPanel.querySelector('.mmBody').replaceChildren(); }
// what each menu panel shows: [tab name, the element whose children it borrows] (two or more: tabs along the top)
const MM_PANELS = {
  profile: [['Stats', 'mmProStats'], ['Friends', 'mmProFriends'], ['Messages', 'mmProMsgs']], // (src/profile.js draws them)
  online: [['Online', 'mmOnline']],
  character: [['Character', 'mmCharacter']],
  settings: [['Settings', '[data-panel="settings"]'], ['Controls', '[data-panel="controls"]']],
  credits: [['Credits', 'mmCredits']],
};
const mmEl = (q) => (q.startsWith('[') ? document.querySelector(q) : document.getElementById(q));
// now: skip the slide-out (Play needs the pause panels home straight away)
function mmShow(which, now = false) {
  if (which === mmOpen && !now) return;
  const was = mmOpen; mmOpen = which;
  ui.el.menu.classList.toggle('panelOpen', !!which);
  if (!which) {
    if (now || !was) { giveBack(); mmPanel.hidden = true; mmPanel.classList.remove('closing'); return; }
    mmPanel.classList.add('closing'); // slide out, then hand the borrowed panels back
    clearTimeout(mmCloseT); mmCloseT = setTimeout(() => { giveBack(); mmPanel.hidden = true; mmPanel.classList.remove('closing'); }, 200);
    return;
  }
  giveBack();
  if (which === 'character') acct.show();
  if (which === 'profile') setTimeout(() => proPanel.show(), 0); // (after the borrowed panes are in)
  mmPanel.querySelector('h2').textContent = which === 'online' ? 'Players & chat' : which;
  const body = mmPanel.querySelector('.mmBody'), parts = MM_PANELS[which];
  const tabs = document.createElement('div'); tabs.className = 'acTabs mmTabs'; tabs.setAttribute('role', 'tablist');
  parts.forEach(([name, q], k) => {
    const src = mmEl(q), box = document.createElement('div'); box.hidden = k > 0;
    for (const el of [...src.children]) { borrowed.push({ el, home: src }); box.append(el); }
    if (parts.length > 1) {
      const t = document.createElement('button'); t.type = 'button'; t.role = 'tab'; t.textContent = name; t.classList.toggle('on', !k); t.setAttribute('aria-selected', String(!k));
      t.addEventListener('click', () => {
        if (t.classList.contains('on')) return;
        fx.soundUi('click');
        [...tabs.children].forEach((b, j) => { b.classList.toggle('on', j === k); b.setAttribute('aria-selected', String(j === k)); });
        [...body.children].slice(1).forEach((b, j) => { b.hidden = j !== k; });
        body.scrollTop = 0; mmPanel.scrollTop = 0; replay(box, 'swap');
      });
      tabs.append(t);
    }
    body.append(box);
  });
  if (parts.length > 1) body.prepend(tabs);
  body.scrollTop = 0; mmPanel.scrollTop = 0;
  const opening = mmPanel.hidden || mmPanel.classList.contains('closing');
  mmPanel.classList.remove('closing'); mmPanel.hidden = false;
  { const top = mmPanel.getBoundingClientRect().top, bar = document.querySelector('.mmBot'); // the panel may run down to just above the bottom bar
    const floor = bar ? bar.getBoundingClientRect().top : innerHeight; mmPanel.style.setProperty('--pmax', Math.max(200, floor - top - 16) + 'px'); }
  if (!opening) replay(mmPanel, 'swap'); // a cross-fade between panels (a fresh one slides in by itself)
}
// the white bar glides to the selected row
function placeHi(snap) {
  const b = mmItems[mmIndex()];
  if (!b || !b.offsetHeight) return;
  mmHi.classList.toggle('snap', !!snap);
  mmHi.style.height = b.offsetHeight + 'px'; mmHi.style.transform = `translateY(${b.offsetTop}px)`;
  if (snap) requestAnimationFrame(() => mmHi.classList.remove('snap'));
}
const mmIndex = () => Math.max(0, mmItems.findIndex((b) => b.classList.contains('on')));
let mmQuiet = true; // no tick for the menu's own focus moves (boot, after the name prompt)
// moving the highlight (hover, arrows) never opens anything; a panel opens only when you click or press Enter
function mmSelect(i) {
  const b = mmItems[i], changed = !b.classList.contains('on');
  mmItems.forEach((x, k) => x.classList.toggle('on', k === i));
  if (changed) { placeHi(); if (!mmQuiet) fx.soundUi('click'); mmDesc.textContent = b.dataset.desc || ''; replay(mmDesc, 'swap'); }
  mmQuiet = false;
}
// clicking a row: open its panel with a wipe (click the open one again to close it)
function mmPress(i) {
  const b = mmItems[i], want = b.dataset.mm || null;
  mmSelect(i);
  if (!want) return;
  if (mmOpen === want) { fx.soundUi('back'); mmShow(null); return; }
  fx.soundUi('confirm'); replay(b, 'press');
  if (mmOpen) { mmShow(null, true); }
  mmShow(want);
}
mmDesc.textContent = mmItems[0].dataset.desc;
addEventListener('resize', () => placeHi(true));
const mmSideBySide = matchMedia('(min-width: 821px) and (min-height: 521px)'); // stacked layout: hover must not swap the panel while the mouse heads down to it
mmItems.forEach((b, i) => {
  b.addEventListener('mouseenter', () => {
    if (!mmSideBySide.matches) return;
    if (document.activeElement?.closest?.('.mmList')) b.focus({ preventScroll: true }); else mmSelect(i); // (never steal focus from the chat box)
  });
  b.addEventListener('focus', () => mmSelect(i));
  if (b.dataset.mm) b.addEventListener('click', () => mmPress(i));
});
// sounds can start once you've clicked or pressed a key (browser rule); the beat already waits for the same
addEventListener('pointerdown', () => fx.unlockAudio(), { once: true });
addEventListener('keydown', () => fx.unlockAudio(), { once: true });
addEventListener('keydown', (e) => {
  if (ui.el.menu.hidden || playing || !document.getElementById('namePrompt').hidden || ui.el.menu.classList.contains('leaving') || creator.active) return;
  if (e.code === 'Backquote' && !e.repeat && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); openConsole(); return; } // the ~ console works here too (admin password lookups)
  if (startMap.active || modePick.active) return; // the start picker and the mode chooser have their own keys
  if (!scEl.hidden) { scKey(e); return; }
  if (!updEl.hidden) { if (e.key === 'Escape') { e.preventDefault(); closeUpdates(); } return; }
  if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.key !== 'Escape') return; // typing a chat message or your name
  const i = mmIndex();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    let k = i; for (let n = 0; n < mmItems.length; n++) { k = (k + (e.key === 'ArrowDown' ? 1 : mmItems.length - 1)) % mmItems.length; if (!mmItems[k].disabled) break; }
    mmItems[k].focus({ preventScroll: true }); mmSelect(k); // (focus alone does nothing if the mouse had moved the highlight off it)
  } else if (e.key === 'Enter' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target !== mmItems[i]) { e.preventDefault(); mmItems[i].click(); }
  else if (e.key === 'Escape') { if (mmOpen) { fx.soundUi('back'); mmShow(null); mmItems[i].focus({ preventScroll: true }); } }
});
// the header: you, your cash and who's on
const mmMe = { name: document.getElementById('mmMeName'), cash: document.getElementById('mmMeCash'), net: document.getElementById('mmMeNet') };
function mmHeader() {
  if (ui.el.menu.hidden) return;
  mmMe.name.textContent = me.name || storedName || '';
  const cash = profile && Number.isFinite(profile.cash) ? profile.cash : eco.cash;
  mmMe.cash.textContent = '$' + Math.round(cash).toLocaleString('en-US');
  const n = Object.values(net.players).filter(Boolean).length;
  mmMe.net.classList.toggle('on', !!net.online);
  mmMe.net.querySelector('em').textContent = net.online ? `${n} online` : STORY ? 'Story' : 'Solo';
}
setInterval(mmHeader, 1000);
// the bottom bar's newswire: made-up local headlines (no tips, no keys)
const NEWS = [
  'I-74 bridge arches voted "most photographed thing in Bettendorf" for the ninth year running',
  'Tim Arnett denies running for mayor; yard signs appear overnight anyway',
  'Moline reminds everyone, again, that it is pronounced Mo-LEEN',
  'Channel Cat water taxi adds a cupholder, ridership expected to double',
  'Arnett Belle insists its paddle wheel is "not just for show"',
  'The Quad Cities, which have more than four cities, add no cities this year',
  'Lock and Dam 15 reports another busy day of going up and down',
  'Rock Island and Davenport still arguing over which side has the better view of the other',
  'Bix runners spotted training up Brady Street hill in January, against all advice',
  'Weather: sunny on the Iowa side, sunny on the Illinois side, both sides deny it',
  'Local man swears he saw a bald eagle at the Arsenal. It was a bald eagle',
  'Skybridge lights change colour again; nobody can agree which one was best',
];
const newsEl = document.getElementById('mmNewsText');
function startNews() {
  const lines = NEWS.slice().sort(() => Math.random() - 0.5);
  if (stillMotion.matches) { let k = 0; newsEl.textContent = lines[0]; setInterval(() => { if (!ui.el.menu.hidden) newsEl.textContent = lines[++k % lines.length]; }, 7000); return; }
  newsEl.textContent = lines.join('   ·   ');
  newsEl.style.setProperty('--dur', Math.round(newsEl.textContent.length / 5.5) + 's'); // ~ 60 px a second
}
startNews();
// The backdrop: the loading screen's pictures (the same shuffled bag), each slowly panning and zooming (Ken Burns)
// and cross-fading into the next every few seconds. The 3D city isn't drawn behind the menu at all (frame() skips it),
// it only keeps building the streets where you're likely to start.
const mmArt = ui.el.menu.querySelector('.mmArt');
let artN = 0, artAt = 0;
function menuArt(url) {
  url = url || `assets/load/art${window.tatNextArt() + 1}.jpg`;
  const img = new Image(); img.src = url; img.alt = '';
  img.decode().catch(() => {}).then(() => {
    const sl = document.createElement('div'); sl.className = 'slide';
    // zoom in or out (alternately), drifting toward a random side
    const r = (a) => ((Math.random() * 2 - 1) * a).toFixed(2) + '%', inward = artN++ % 2 === 0, big = 1.15, small = 1.03;
    const v = { '--s0': inward ? small : big, '--s1': inward ? big : small, '--x0': r(1.2), '--y0': r(0.8), '--x1': r(1.6), '--y1': r(1), '--ox': (30 + Math.random() * 40).toFixed(0) + '%', '--oy': (30 + Math.random() * 25).toFixed(0) + '%', '--kd': '14s' };
    for (const [k, x] of Object.entries(v)) img.style.setProperty(k, x);
    sl.append(img); mmArt.append(sl);
    requestAnimationFrame(() => requestAnimationFrame(() => sl.classList.add('on')));
    const old = [...mmArt.children].slice(0, -1);
    setTimeout(() => old.forEach((o) => o.remove()), 2200);
  });
}
setInterval(() => { // a new picture every 9 s while the menu is on screen
  if (ui.el.menu.hidden || creator.active || document.hidden || performance.now() - artAt < 9000) return;
  artAt = performance.now(); menuArt();
}, 500);
// the clock's next moment at `hour` with clear or cloudy weather (the creator's lineup light)
function clearTime(nowMs, hour) {
  const day = DAY_SECONDS * 1000;
  let base = nowMs + msToHour(nowMs, hour);
  for (let n = 0; n < 60 && !['clear', 'cloudy'].includes(weatherAt(base)); n++) base += day;
  return base;
}
// boot: the loading picture stays, the bars close in and the list slides in
function showMenu() {
  const cur = loader.querySelector('.slides .slide:last-child img'); // carry on from the picture the loading screen is showing
  artAt = performance.now(); menuArt(cur && cur.getAttribute('src'));
  ui.el.menu.hidden = false; ui.el.menu.classList.add('intro'); idleAt = idleCarried || Date.now(); idleCarried = 0; if (idleKick) { idleKick = false; idleAt -= (IDLE_MENU - 60) * 1000; }
  mmQuiet = true; playBtn.focus({ preventScroll: true }); placeHi(true); mmHeader();
  // the boot intro (index.html #intro) plays over the first menu, then fades into it and the menu runs its own entrance again
  if (window.tatIntro?.on && !introDone) { introDone = true; window.tatIntro.done(() => { const m = ui.el.menu; m.classList.remove('intro'); void m.offsetWidth; m.classList.add('intro'); setTimeout(() => m.classList.remove('intro'), 2200); }); }
  setTimeout(() => { if (starting) return; loading(false); fx.setMusic(true); }, 1000); // (once the menu's own picture is in) the beat keeps playing under the menu; not if a game is already loading (a mode switch goes straight on: story mode's pictures once lifted after a second)
  setTimeout(() => ui.el.menu.classList.remove('intro'), 2200);
  if (!modePick.resume()) setTimeout(maybeShowcase, 2600);
}
// ---- Character: the look (the creator, src/creator.js) and the account, in one panel
const charBtn = document.getElementById('charBtn');
// (creator.js loads the first time it's opened; until then a stand-in that's never active)
let creator = { active: false, update: () => false, at: null }, creatorP = null;
const creatorCtx = () => ({ scene, camera, sunDir: () => ({ x: Math.cos((14 / 24 - 0.25) * Math.PI * 2) * 0.9, z: 0.35 }) /* the sun at 14:00 (daynight.js) */, root: document.getElementById('creator'), sound: (n) => fx.soundUi(n), still: stillMotion.matches });
let creatorClk = 0;
async function openCreator(title) {
  if (creator.active || ui.el.menu.classList.contains('leaving') || !document.getElementById('namePrompt').hidden) return;
  fx.soundUi('confirm');
  await connecting; // (your saved look is in by then)
  mmShow(null, true);
  creatorClk = clearTime(net.now(), 14); // the lineup in early afternoon light
  ui.el.menu.classList.add('creating'); // the pictures step aside and the 3D lineup is drawn (frame())
  if (!creator.open) await (creatorP ||= import('./creator.js').then((m) => { creator = m.createCreator(creatorCtx()); }));
  const L = await creator.open(me.look, menuFocus, title);
  ui.el.menu.classList.remove('creating');
  fx.setAmbient({ hum: 0, rain: 0, waves: 0, crickets: 0, birds: 0, crowd: 0, wind: 0, work: 0, sirens: 0 }); // back to just the music
  if (L) {
    me.look = L; netSetLook(L); // other players see it in the menu list right away
    profile = { ...(profile || { cash: eco.cash }), look: L, t: net.now() }; if (me.name) profile.n = me.name;
    saveProfile(profile); // (a guest's anonymous profile, or the account's)
  }
  mmQuiet = true; charBtn.focus({ preventScroll: true }); placeHi(true); // (back on Character, its panel open)
}
document.getElementById('charEdit').addEventListener('click', () => openCreator('Character'));
// ---- Account: create / sign in / sign out (src/account.js), in the Character panel
const acct = initAccount({
  root: document.getElementById('mmCharacter'),
  sound: (n) => fx.soundUi(n),
  changed: (a) => { // (review CRE-17: no GUEST tag for ever; a guest can only be offline now, or before the account box)
    const sm = document.createElement('small'); sm.textContent = !a.guest ? a.name : net.online ? 'no account' : 'offline';
    sm.classList.toggle('mmWarn', a.guest && net.online); charBtn.replaceChildren('Character', sm);
    charBtn.dataset.desc = a.guest && net.online ? 'Make a free account to play: it keeps your money, cars and homes and lets you sign in on any computer.' : 'Change how you look, and manage your account (password, sign out).';
  },
  created: (name) => { setMyName(name); setTimeout(() => openCreator('Create your character'), 400); },
  signedIn: (name) => { try { localStorage.setItem('tat-name', name); } catch { /* ignore */ } },
});
connecting.then(() => acct.show());
// a guest who got past the launch box somehow (it was still loading): the account box again, no Not now
async function needAccount() {
  if (mmOpen) mmShow(null, true);
  welcomed(await welcome.open({ accounts: true, noLater: true, name: storedName || me.name, need: 'To play, make an account or sign in. Your money, cars and homes on this computer come with you.' }));
}
const SHOWCASE_ID = () => { const u = UPDATES.find((x) => x.showcase?.length); return u ? u.date + '|' + u.title : '-'; };
// ---- Updates: everything new, newest first (src/updates.js), with a NEW tag until you've looked
const updEl = document.getElementById('mmUpdates'), updatesBtn = document.getElementById('updatesBtn');
// versions compare as numbers (0.7.04 -> 7004); the log used to remember the newest date seen, so an old date
// counts as every update up to it (2026-12-09 = up to 0.7.03, the last one before versions)
const vnum = (v) => String(v || '0').split('.').reduce((a, x) => a * 1000 + (+x || 0), 0);
let seenUpd = ''; try { seenUpd = localStorage.getItem('tat-updates-seen') || ''; } catch { /* private mode */ }
if (seenUpd.includes('-')) seenUpd = seenUpd >= '2026-12-09' ? '0.7.03' : (UPDATES.find((u) => u.date <= seenUpd)?.v || '');
const fmtDay = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
function markUpdates() {
  const fresh = vnum(UPDATES[0].v) > vnum(seenUpd), sm = document.createElement('small'); sm.className = 'mmNew'; sm.textContent = 'New';
  updatesBtn.replaceChildren('Updates', ...(fresh ? [sm] : []));
}
function openUpdates() {
  if (!updEl.hidden) return;
  const list = updEl.querySelector('.updList'); list.replaceChildren();
  for (const u of UPDATES) {
    const sec = document.createElement('section'), h = document.createElement('h3'), d = document.createElement('time'), ul = document.createElement('ul');
    d.dateTime = u.date; d.textContent = `v${u.v} · ${fmtDay(u.date)}`; h.textContent = u.title;
    if (vnum(u.v) > vnum(seenUpd) && (seenUpd || u === UPDATES[0])) { const n = document.createElement('small'); n.className = 'mmNew'; n.textContent = 'New'; h.append(n); }
    for (const t of u.items) { const li = document.createElement('li'); li.textContent = t; ul.append(li); }
    sec.append(d, h, ul); list.append(sec);
  }
  list.scrollTop = 0;
  seenUpd = UPDATES[0].v; try { localStorage.setItem('tat-updates-seen', seenUpd); } catch { /* ignore */ }
  markUpdates(); fx.soundUi('confirm');
  updEl.hidden = false; ui.el.menu.classList.add('modal');
  setTimeout(() => list.focus({ preventScroll: true }), 0);
}
function closeUpdates() { if (updEl.hidden) return; updEl.hidden = true; ui.el.menu.classList.remove('modal'); fx.soundUi('back'); updatesBtn.focus({ preventScroll: true }); }
updatesBtn.addEventListener('click', openUpdates);
updEl.querySelector('.updClose').addEventListener('click', closeUpdates);
document.querySelector('#menu .mmScrim').addEventListener('click', () => closeUpdates());
if (firstLaunch && SHOWCASE_ID()) { // (a brand-new player has seen everything there is: no NEW tag, no showcase later)
  seenUpd = UPDATES[0].v;
  try { localStorage.setItem('tat-updates-seen', seenUpd); localStorage.setItem('tat-showcase-seen', SHOWCASE_ID()); } catch { /* private mode */ }
}
markUpdates();
// ---- Report a bug (Settings footer): a short note with the version and where you are goes to reports/ (admins: reports)
{
  const foot = document.querySelector('.verFoot'), form = foot.querySelector('.bugForm'), ta = form.querySelector('textarea'), msg = form.querySelector('.bugMsg'), btn = foot.querySelector('.bugBtn');
  let sentAt = 0;
  btn.addEventListener('click', () => { form.hidden = !form.hidden; msg.textContent = ''; if (!form.hidden) ta.focus(); });
  form.querySelector('.bugCancel').addEventListener('click', () => { form.hidden = true; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = ta.value.trim();
    if (m.length < 3) { msg.textContent = 'Write a few words about what happened.'; return; }
    if (Date.now() - sentAt < 60000) { msg.textContent = 'Thanks! Wait a minute before sending another.'; return; }
    const r = { n: String(me.name || 'Player').slice(0, 40), m: m.slice(0, 1000), v: UPDATES[0].v, w: 'Menu' };
    if (playing) { r.x = Math.round(me.x); r.z = Math.round(me.z); r.w = (W.townAt(me.x, me.z)?.name || 'Out of town').slice(0, 40); }
    msg.textContent = 'Sending…';
    const ok = await sendReport(r);
    if (ok) { sentAt = Date.now(); ta.value = ''; msg.textContent = 'Sent. Thanks!'; setTimeout(() => { if (msg.textContent === 'Sent. Thanks!') form.hidden = true; }, 2500); }
    else msg.textContent = ok === false ? "Couldn't send it right now. Try again later." : 'Reports need the online connection (you are offline).';
  });
}
// ---- the version you're running (the newest entry in the update log), at the bottom of Settings
for (const el of document.querySelectorAll('.verTag')) {
  el.textContent = `Version ${UPDATES[0].v}`;
  el.title = `Build ${document.querySelector('meta[name="tat-build"]')?.content || '?'}`;
}
// ---- What's new: the newest update with a showcase gets a few big cards, once, the first time a returning player
// sees the menu after it (Dain 2026-12-09: an update showcase, not a tutorial). Brand-new players skip it.
const scEl = document.getElementById('mmShowcase'), SHOWCASE = UPDATES.find((u) => u.showcase?.length) || null;
const scId = SHOWCASE ? SHOWCASE.date + '|' + SHOWCASE.title : '';
let scSeen = ''; try { scSeen = localStorage.getItem('tat-showcase-seen') || ''; } catch { /* private mode */ }
let scAt = 0;
function scDraw(dir = 1) {
  const S = SHOWCASE.showcase, c = S[scAt], card = document.createElement('div'), art = document.createElement('div'), p = document.createElement('p');
  card.className = 'scCard' + (dir < 0 ? ' back' : ''); art.className = 'scArt'; p.className = 'scText';
  if (c.art) { const im = document.createElement('img'); im.src = c.art; im.alt = ''; art.append(im); }
  const n = document.createElement('b'), t = document.createElement('i'); n.textContent = String(scAt + 1).padStart(2, '0'); t.textContent = c.title; art.append(n, t);
  p.textContent = c.text; card.append(art, p);
  scEl.querySelector('.scCards').replaceChildren(card);
  scEl.querySelector('.scDots').replaceChildren(...S.map((_, i) => { const d = document.createElement('i'); if (i === scAt) d.className = 'on'; return d; }));
  scEl.querySelector('.scBack').disabled = scAt === 0;
  scEl.querySelector('.scNext').textContent = scAt === S.length - 1 ? 'Got it' : 'Next';
}
function scGo(d) {
  const n = scAt + d; if (n < 0) return;
  if (n >= SHOWCASE.showcase.length) { closeShowcase(); return; }
  scAt = n; fx.soundUi('click'); scDraw(d);
}
function openShowcase() {
  if (!SHOWCASE || !scEl.hidden || !updEl.hidden) return;
  scAt = 0; scEl.querySelector('#scTitle').textContent = SHOWCASE.title; scDraw();
  scEl.hidden = false; ui.el.menu.classList.add('modal'); fx.soundUi('confirm');
  setTimeout(() => scEl.querySelector('.scNext').focus({ preventScroll: true }), 0);
}
function closeShowcase(toAll) {
  if (scEl.hidden) return;
  scEl.hidden = true; ui.el.menu.classList.remove('modal');
  scSeen = scId; try { localStorage.setItem('tat-showcase-seen', scId); } catch { /* ignore */ }
  if (toAll) openUpdates(); else { fx.soundUi('back'); playBtn.focus({ preventScroll: true }); }
}
function scKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeShowcase(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); scGo(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); scGo(-1); }
}
scEl.querySelector('.scNext').addEventListener('click', () => scGo(1));
scEl.querySelector('.scBack').addEventListener('click', () => scGo(-1));
scEl.querySelector('.scAll').addEventListener('click', () => closeShowcase(true));
document.querySelector('#menu .mmScrim').addEventListener('click', () => closeShowcase());
// shown once the menu has come in, to players who've been on before (an earlier updates visit or a saved name)
function maybeShowcase() {
  if (!SHOWCASE || scSeen === scId || firstLaunch || !(seenUpd || storedName)) return; // (a brand-new player: nothing is new to them)
  if (ui.el.menu.hidden || startMap.active || modePick.active || creator.active || mmOpen || !document.getElementById('namePrompt').hidden) return;
  openShowcase();
}
// ---- Play: a map of where you can start (src/startmap.js); picking a place drops you in there
const IOWA_TOWNS = new Set(['Davenport', 'Bettendorf', 'Le Claire']); // the other start towns are across the river, in Illinois
const startMap = createStartMap({
  root: document.getElementById('mmStart'),
  draw: ui.drawPickMap,
  towns: W.startTowns().map((n) => { const t = W.places.towns.find((x) => x.name === n); return { name: n, x: t.x, z: t.z, sub: IOWA_TOWNS.has(n) ? 'Iowa' : 'Illinois', line: meet.TOWN_LINE[n], star: n === 'Davenport' ? newbie : null }; }),
  people: () => (net.online && !STORY ? meet.people({ friend: friends.isFriend, mate: (uid) => { const c = crews.tagOf(uid); return !!(c && (c.mate || c.ally)); }, extra: joinUid }) : []), // (friends and crewmates playing now: start next to them)
  last: () => (savedPos ? { x: savedPos.x, z: savedPos.z, sub: W.areaAt(savedPos.x, savedPos.z)[0] || 'Where you left off' } : null),
  homes: () => [...property.homes().map((p) => ({ id: 'prop:' + p.id, name: property.title(p), sub: `${p.unit ? p.unit + ' · ' : ''}${p.town}`, x: p.x, z: p.z })), // your places: wake up inside
    ...property.garages().map((p) => ({ id: 'gar:' + p.id, name: property.hasHome(p) ? `${property.title(p)} garage` : property.title(p), tag: property.isHangar(p) ? 'hangar' : 'garage', // your garages and hangars: start by your vehicles
      sub: `${property.isHangar(p) ? 'Hangar' : 'Garage'} · ${garage.carsAt(p.id).length} of ${p.slots} ${property.isHangar(p) ? 'aircraft' : 'cars'} · ${p.town}`, x: p.x, z: p.z }))],
  sound: (n) => fx.soundUi(n),
  hover: (id) => { if (!id.startsWith('p:')) spawnFor(firstId(id)); }, // resting on a choice starts downloading its streets
  pick: (id) => startGame(firstId(id)),
  back: () => { setTimeout(() => modePick.open()); }, // (back to the Story Mode / Online chooser; next tick, so the same Esc doesn't close it too)
});
playBtn.addEventListener('click', async () => {
  if (!document.getElementById('namePrompt').hidden || startMap.active || playBtn.disabled) return;
  if (kickNote()) { netStatus.textContent = kickNote(); fx.soundUi('error'); return; }
  fx.soundUi('confirm');
  playBtn.disabled = true; playBtn.textContent = 'Joining…';
  await connecting; // online, named, and your saved spot known
  playBtn.disabled = false; playBtn.textContent = 'Play';
  if (ui.el.menu.hidden || creator.active) return;
  mmShow(null, true);
  ui.el.menu.classList.add('picking');
  modePick.open();
});
// ---- Play's first screen: Story Mode (left) or Online (right). Left / right or the mouse pick, Enter / click go, Esc back.
// Story Mode stays greyed out until the Settings debug code unlocks it (lockStory). In story mode Online reloads online.
const modePick = (() => {
  const el = document.getElementById('mmMode'), cards = [mdStory, mdOnline], M = { active: false, i: 1 };
  const mark = (k, snd) => { if (k !== M.i && snd) fx.soundUi('click'); M.i = k; cards.forEach((c, j) => c.classList.toggle('on', j === k)); };
  function open() {
    lockStory(); refreshOnline(); M.active = true;
    if (M.auto !== undefined) { const k = M.auto; M.auto = undefined; go(k); return; } // (just switched modes: carry on with the pick)
    el.hidden = false; mark(STORY ? 0 : 1); cards[M.i].focus({ preventScroll: true });
  }
  // a pick that needs the other mode reloads the page (switchMode); this remembers it so the new page goes straight on
  const GO = 'tat-go', hop = (k, story) => { try { sessionStorage.setItem(GO, String(k)); } catch { /* private mode */ } switchMode(story); };
  function close() { M.active = false; el.hidden = true; }
  function back() { fx.soundUi('back'); close(); ui.el.menu.classList.remove('picking'); mmQuiet = true; playBtn.focus({ preventScroll: true }); placeHi(true); }
  async function go(k) {
    mark(k);
    if (k === 0) {
      if (mdStory.classList.contains('soon')) { fx.soundUi('error'); return; }
      fx.soundUi('confirm'); close();
      if (STORY) startGame('story'); else hop(0, true);
      return;
    }
    fx.soundUi('confirm');
    if (STORY) { close(); hop(1, false); return; }
    const guest = net.online && account().guest && await accountsOn(); // (Dain: everyone plays on an account, so progress saves)
    close();
    if (guest) { ui.el.menu.classList.remove('picking'); needAccount(); return; }
    if (ui.el.menu.hidden || creator.active) return;
    // a ?join=<name> link: the person it names, picked for you (Enter starts by them); a new player: Davenport
    startMap.open(joinUid && meet.playerAt(joinUid) ? 'p:' + joinUid : newbie() ? 'Davenport' : undefined);
  }
  cards.forEach((c, k) => {
    c.addEventListener('mousemove', () => { if (M.active && M.i !== k && matchMedia('(hover: hover)').matches) mark(k, true); }); // (a real move: the card that opens under a still cursor doesn't steal Online's highlight)
    c.addEventListener('click', () => go(k));
  });
  el.querySelector('.mdBack').addEventListener('click', back);
  addEventListener('keydown', (e) => {
    if (!M.active || ui.el.menu.hidden) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'a' || e.key === 'd') { e.preventDefault(); const k = e.key === 'ArrowLeft' || e.key === 'a' ? 0 : 1; mark(k, true); cards[k].focus({ preventScroll: true }); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(M.i); }
    else if (e.key === 'Escape') { e.preventDefault(); back(); }
  });
  function resume() { // (showMenu) the page came back from a mode switch: Play and the same pick again, no clicks
    let k = null; try { k = sessionStorage.getItem(GO); sessionStorage.removeItem(GO); } catch { /* private mode */ }
    if (k !== '0' && k !== '1') return false;
    M.auto = +k; playBtn.click(); return true;
  }
  return Object.assign(M, { open, close, resume });
})();
async function startGame(id) {
  if (kickNote()) { netStatus.textContent = kickNote(); fx.soundUi('error'); startMap.unbusy(); return; }
  starting = true;
  await enginesReady;
  let sp;
  try { sp = await spawnFor(id); } // (usually ready: worked out while you were choosing)
  catch (e) { // (next to a friend who stopped playing, or went onto the Arsenal)
    starting = false; fx.soundUi('error'); netStatus.textContent = e.message || "Couldn't start there.";
    if (startMap.active) { startMap.unbusy(); startMap.note?.(netStatus.textContent); } else if (!modePick.active) ui.el.menu.classList.remove('picking');
    return false;
  }
  menuFocus = { x: sp.x, z: sp.z }; menuGuess = false; menuWant = null;
  // the map and list slide away, the loading screen comes up underneath and the menu fades into it
  ui.el.menu.classList.add('leaving'); fx.soundWhoosh();
  const area = W.areaAt(sp.x, sp.z)[0], town = W.townAt(sp.x, sp.z)?.name || ''; // (review CRE-16: "Oakdale, Davenport", not just "Oakdale")
  await Promise.all([loading(true, area && town && area !== town ? `${area}, ${town}` : area || town), new Promise((r) => setTimeout(r, stillMotion.matches ? 0 : 650))]);
  ui.el.menu.classList.add('gone');
  await new Promise((r) => setTimeout(r, stillMotion.matches ? 0 : 600));
  startMap.close(); mmShow(null, true);
  ui.el.menu.hidden = true; ui.el.menu.classList.remove('leaving', 'gone', 'picking');
  // the (hidden) camera hangs high over your spawn looking straight down, where the spawn camera starts
  camera.clearViewOffset(); camera.position.set(sp.x, SPAWN_STEPS[0], sp.z + SPAWN_STEPS[0] * 0.12); camera.lookAt(sp.x, 0, sp.z);
  prewarmShaders();
  const pics = new Promise((r) => setTimeout(r, 22000)); // the pictures always get ~22 s, longer if the streets still aren't in
  lateCars.then(async () => { for (let i = 0; i < carTypeCount(); i++) if (warmCarType(i)) await new Promise((r) => setTimeout(r, 0)); prewarmCars(); }); // (each car type's one-off set-up behind the pictures, not on the street)
  await Promise.race([W.preload(sp.x, sp.z, 260, loadProgress).catch((e) => console.warn('preload', e)), new Promise((r) => setTimeout(r, 90000))]); // (the pictures stay up while the streets load; never for ever)
  await Promise.race([lateCars, new Promise((r) => setTimeout(r, 30000))]); // (no box cars on the first street)
  manageParked(0, sp.x, sp.z, true);
  applyProfile(profile);
  if (STORY && adm.clockFrozen === null) { // story mode always opens in the late morning (Dain, 2026-12-13): single player, so only this clock
    adm.clockOff += msToHour(net.now() + adm.clockOff, 10);
  }
  me.ch = makeCharacter(me.look);
  scene.add(me.ch.g);
  respawn(true, sp);
  if (profile && profile.hp > 0) me.hp = clamp(profile.hp, 25, 100); // respawn() just set a full bar
  // a home picked on the Play map, or Last location when you saved inside one: you wake up in there
  const home = /^(prop|gar):/.test(id) ? property.byId.get(id.slice(id.indexOf(':') + 1)) : id === 'last' ? property.lastInside() : null;
  const inside = !!home && property.isOwned(home.id) && Math.hypot(home.x - sp.x, home.z - sp.z) < 40;
  if (inside) enterHome(home, id.startsWith('gar:') ? 'garage' : 'home', id.startsWith('gar:') ? garage.carsAt(home.id)[0]?.i ?? -1 : -1, true); // (a garage: by your first car)
  startPlaying();
  combatStart();
  { // a few seconds after the pictures lift: a new player gets a starter job giver close by (review CRE-02); next to a friend, a line
    let n = 0; const t = setInterval(() => {
      if (++n > 120) clearInterval(t); if (!playing) return; clearInterval(t);
      friends.markLast(true); // (last online: your town now)
      setTimeout(() => { if (!playing) return; if (id === 'starter' && !me.dead) forceEvent('stcourier'); if (sp.by) ui.addFeed(`${sp.by} is close by: look for their blip on the map`); }, 6000);
    }, 1000);
  }
  if (STORY) story.joined(me.x, me.z); // (the Escape: in the driveway, or by him mid-mission)
  lastCash = eco.cash; lastBank = eco.bank; takeLogged(); cashLogOn(true); // (the cash log starts from what you came in with)
  profileReady = true;
  await pics;
  await settled(); // (the streets built and the frames quick again before the pictures lift)
  let lateTold = 0; // (from here a new shader is a hitch: listed by the console's perf, the first few noted to admins)
  perfStats.armLate((e) => { if (++lateTold <= 5) adminNote(`Late shader compile: ${e.mat} on ${e.obj} (console: perf)`); });
  const storyCut = STORY && story.autoNext(); // (a new story opens on its first cut-scene: no swoop under it)
  ui.el.hud.classList.add('mmHold', 'mmReveal'); // faded in by the spawn camera's last swoop
  setTimeout(() => ui.el.hud.classList.remove('mmHold'), 8000); // (in case it never gets there)
  ui.el.menu.hidden = true; ui.el.hud.hidden = false;
  playing = true; idleAt = Date.now(); // (the idle clock starts when you do, not during loading)
  if (inside || storyCut) { ui.el.hud.classList.remove('mmHold', 'mmReveal'); setTimeout(() => loading(false), 250); } // (no swoop down from the sky into a room, or under the story's opening)
  else setTimeout(() => { loading(false); startSpawnCam(); }, 250); // a few frames to settle behind the cover
  selectWeapon(0); // (fists: nobody spawns with a gun out, Dain 2026-12-13)
  fx.unlockAudio();
  lockMouse();
}
// ---------- network handlers ----------
const mmChat = document.getElementById('mmChat'), mmChatInput = document.getElementById('mmChatInput');
net.handlers.chat = (c, ttl = 60000) => { // ttl: how long until the line goes (the message is a minute old)
  if (!c) return;
  if (c.u && blocks.has(c.u) && net.admins[c.u] !== true) return; // (someone you blocked: src/blocks.js; admins always show)
  const ct = c.u ? crews.tagOf(c.u) : null; // (their crew's tag in front of the name)
  const n = (ct ? `[${ct.k}] ` : '') + censor(String((c.u && c.u !== net.uid && net.players[c.u]?.n) || c.n || '?').slice(0, 16)), m = censor(String(c.m || '').slice(0, 120)), admin = !!c.u && net.admins[c.u] === true, note = c.s === 1;
  ui.addChat(n, m, admin, note, ttl);
  const li = document.createElement('li');
  if (note) { li.className = 'note'; li.textContent = m; }
  else { const b = document.createElement('b'); b.textContent = n + ':'; if (admin) b.prepend(ui.adminBadge()); li.append(b, document.createTextNode(m)); }
  mmChat.append(li); setTimeout(() => li.remove(), ttl);
  while (mmChat.children.length > 50) mmChat.firstChild.remove();
  mmChat.scrollTop = mmChat.scrollHeight;
};
net.handlers.crewChat = (c, ttl = 60000) => {
  if (!c || !crews.myId() || (c.u && blocks.has(c.u))) return;
  const n = censor(String(c.n || '?').slice(0, 16)), m = censor(String(c.m || '').slice(0, 120));
  ui.addChat(n, m, !!c.u && net.admins[c.u] === true, false, ttl, crews.mine()?.c || '#43a047');
};
mmChatInput.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const m = mmChatInput.value.trim(); if (m && me.name) sendChat(me.name, m.slice(0, 120));
  mmChatInput.value = '';
});
// who's on: name, where they are, stars, playing or still in the menu (pause ONLINE tab, menu Online panel)
// the player lists' Add friend button (menu and pause menu; src/friends.js)
function plAdd(p) { // (plus a Profile button: their card, src/pubcard.js)
  const add = plAddFriend(p);
  if (p.me || !p.uid || STORY) return add;
  const v = document.createElement('button'); v.type = 'button'; v.className = 'plAdd'; v.textContent = 'Profile';
  v.addEventListener('click', (e) => { e.stopPropagation(); v.blur(); viewPlayer(p.uid, p.name); });
  const w = document.createElement('span'); w.className = 'plActs'; w.append(v); if (add) w.append(add); return w;
}
function plAddFriend(p) {
  if (p.me || p.friend || !p.uid || !friends.canUse()) return null;
  if (friends.sentTo(p.uid)) return Object.assign(document.createElement('small'), { textContent: 'asked' });
  const b = document.createElement('button'); b.type = 'button'; b.className = 'plAdd';
  b.textContent = friends.askedBy(p.uid) ? 'Accept friend' : 'Add friend';
  b.addEventListener('click', async (e) => { e.stopPropagation(); b.disabled = true; const err = await friends.request(p.uid, p.name); b.blur(); b.textContent = err ? 'Try later' : friends.isFriend(p.uid) ? 'Friends' : 'Asked'; if (err) { if (playing) ui.addFeed(err); else netStatus.textContent = err; } });
  return b;
}
function playerRows() {
  const host = hostUid(), list = [];
  for (const [uid, p] of Object.entries(net.players)) {
    if (!p) continue;
    const s = Array.isArray(p.s) ? p.s : null, mine = uid === net.uid;
    list.push({ uid, friend: !mine && friends.isFriend(uid), name: mine ? me.name : String(p.n || '?').slice(0, 16), me: mine, playing: mine ? playing : !!s, host: !!s && host === uid, admin: net.admins[uid] === true, stars: mine ? (playing ? wanted.stars : 0) : (s && s[7]) || 0, area: String(p.a || '').slice(0, 40), bounty: bounty.amount(uid), crew: crews.tagOf(uid) });
  }
  if (!list.some((p) => p.me)) list.unshift({ name: me.name, me: true, playing, host: false, admin: net.admins[net.uid] === true, stars: wanted.stars, area: '' });
  return list.sort((a, b) => b.me - a.me || b.playing - a.playing || a.name.localeCompare(b.name));
}
// Settings: Name (shared by the main menu and the pause menu); updates your presence live
function initNameField() {
  const f = document.getElementById('nameField'), out = document.getElementById('nameOut');
  f.value = me.name; out.textContent = '';
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter') f.blur(); });
  f.addEventListener('change', () => {
    const n = cleanName(f.value);
    if (n) { setMyName(n); out.textContent = 'Saved'; } else out.textContent = '1 to 16 characters';
    f.value = me.name; setTimeout(() => { out.textContent = ''; }, 2500);
  });
}
// ---------- saved profile: cash, ammo, armor, health, stats, goals, look, garage and where you were ----------
let profileReady = false, profT = 30, dirtyT = 0, lastCash = null, lastBank = null, lastChips = null, drugDirty = false;
const markDirty = () => { if (!dirtyT) dirtyT = 3; }; // debounced: a burst of purchases is one write
function applyProfile(p) {
  if (!p) return;
  if (Number.isFinite(p.cash)) eco.cash = clamp(Math.round(p.cash), 0, 1e9);
  setChips(p.chp); // (casino chips: missing in older saves = none)
  if (Number.isFinite(p.armor)) me.armor = clamp(p.armor, 0, 100);
  if (Array.isArray(p.st)) { eco.robbed = +p.st[0] || 0; eco.jacked = +p.st[1] || 0; eco.copCars = +p.st[2] || 0; }
  if (Array.isArray(p.done)) eco.done = new Set(p.done.filter((g) => GOALS.some((x) => x.id === g)));
  ladder.setData(p.gl); // (the goals ladder: missing in older saves = none done)
  if (!STORY) lstats.setData(p.ls); // (lifetime stats: missing = none yet)
  luck.setData(p.lk); // (casino luck: missing = a new gambler)
  book.setData(p.sb); // (sportsbook bets: missing = none; open ones settle once their games are over)
  if (Array.isArray(p.wo)) { me.owned = new Set([...START_OWNED, ...p.wo.filter((i) => Number.isInteger(i) && i >= 0 && i < WEAPONS.length)]); if (!me.owned.has(me.weapon)) selectWeapon(2); } // (0.9.00: weapons you bought)
  if (p.gm !== undefined || p.gm2 !== undefined) setGunMods(p.gm, p.gm2); // (gun store parts, before the ammo: a bigger mag holds more)
  if (Array.isArray(p.ammo)) WEAPONS.forEach((w, i) => { if (!w.melee && Number.isFinite(p.ammo[i * 2])) me.ammo[i] = { mag: clamp(p.ammo[i * 2] | 0, 0, w.mag || 99), res: clamp(p.ammo[i * 2 + 1] | 0, 0, 99999) }; });
  if (p.gar) garage.setData(p.gar);
  statement.setOwner(net.uid || 'local'); setBankData(p.bank); setCashLog(p.cl); market.setInvData(p.inv); // (Quad City Bank & Rust, BargeX shares: missing in older saves)
  if (p.prop) property.setData(p.prop); // (after the garage: owned places add car slots)
  fur.setData(p.fur); // (each place's furniture and decor)
  if (Array.isArray(p.drg)) drugs.setData(p.drg);
  if (Array.isArray(p.biz)) biz.setData(p.biz); // (and what they made while you were away: after the bank, it pays in)
  lastCash = eco.cash; lastBank = eco.bank;
}
function profileNow() {
  // on foot on the ground: that exact spot. In a car, swimming, up on a roof or in a shop: a sidewalk near it next time
  if (!me.dead) {
    const o = interior.room && me.outside, v = me.veh, x = o ? o.x : v ? v.x : me.x, z = o ? o.z : v ? v.z : me.z;
    const odd = !!(o || v || me.swim || me.y > W.groundHeight(me.x, me.z) + 1.5);
    savedPos = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, h: Math.round(angDiff(0, v ? v.h : me.h) * 100) / 100, s: odd ? 1 : 0 };
  }
  const ammo = []; WEAPONS.forEach((w, i) => { const a = me.ammo[i]; ammo.push(a ? a.mag | 0 : 0, a ? Math.min(99999, a.res | 0) : 0); }); // (the rules allow up to 100000)
  const p = { v: SAVE_V, n: me.name, cash: eco.cash, armor: Math.round(me.armor), hp: Math.round(clamp(me.hp, 0, 100)), ammo, wo: [...me.owned].filter((i) => !START_OWNED.includes(i)).sort((x, y) => x - y), st: [eco.robbed, eco.jacked, eco.copCars], done: [...eco.done], look: me.look, gar: garage.data(), bank: bankData(), inv: market.invData(), prop: property.data(interior.room?.prop?.id), cl: cashLog(), gl: ladder.data(), lk: luck.data(), sb: book.data(), ...(STORY ? {} : { ls: lstats.data() }), t: Date.now() };
  if (savedPos) p.pos = savedPos;
  if (eco.chips > 0) p.chp = eco.chips;
  { const gm = gunmods.data(), gm2 = gunmods.data2(); if (gm.length) p.gm = gm; if (gm2.length) p.gm2 = gm2; } // (gun store parts; gm2: Phase 10's barrels, stocks, scopes, ammo, liveries)
  if (drugs.held()) p.drg = drugs.data();
  const bz = biz.data(); if (bz.length) p.biz = bz;
  const fd = fur.data(property.isOwned); if (fd.length) p.fur = fd;
  return JSON.parse(JSON.stringify(p)); // no undefined anywhere (the database refuses it)
}
// ---- idle timeout (Dain 2026-12-09): 15 min without a key, click or mouse move in a game sends you back to the menu
// (a minute's countdown first; anything cancels it); 5 min idle in the menu (3 hidden) drops the online connection until you're back.
// A hidden tab (another tab in front, minimised) counts faster: 10 min in a game, 3 min in the menu. Wall-clock time,
// so a computer that slept counts as idle too (ghost players: tabs left open on computers nobody is at).
const IDLE_GAME = 15 * 60, IDLE_WARN = 60, IDLE_MENU = 5 * 60, HIDDEN_GAME = 10 * 60, HIDDEN_MENU = 3 * 60;
// A reload (a new build from updater.js, the idle kick) used to start the idle clock again, so a tab nobody was at
// came back online as a player for another 10 minutes after every push, or every 10 minutes while GitHub's cache
// was stale (the 2026-12-15 menu ghosts). The clock is carried across reloads in this tab, and updater.js waits
// for a key or click before reloading a menu that's gone offline for being idle.
let idleCarried = 0;
try { const t = +sessionStorage.getItem('tat-idlesince') || 0; sessionStorage.removeItem('tat-idlesince'); if (t > Date.now() - 7200000 && t < Date.now()) idleCarried = t; } catch { /* private mode */ }
addEventListener('pagehide', () => { try { sessionStorage.setItem('tat-idlesince', String(idleAt)); } catch { /* private mode */ } });
const idleEl = document.getElementById('idleWarn');
let idleAt = Date.now(), idleOff = false;
// sent back to the menu for being idle: nobody's there, so the menu drops the connection after 1 minute, not 10
let idleKick = false; try { idleKick = Date.now() - (+localStorage.getItem('tat-idle') || 0) < 600000; } catch { /* private mode */ }
const idleNote = () => {
  try { if (sessionStorage.getItem('tat-elsewhere')) { sessionStorage.removeItem('tat-elsewhere'); return 'You started playing on another device or browser, so this one went back to the menu.'; } } catch { /* ignore */ }
  let t = 0; try { t = +localStorage.getItem('tat-idle') || 0; localStorage.removeItem('tat-idle'); } catch { /* private mode */ }
  return Date.now() - t < 10 * 60000 ? 'You were sent back to the menu after 15 minutes idle.' : '';
};
function stirred(e) {
  if (e && e.type === 'mousemove' && Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) < 2) return; // (sensor jitter)
  idleAt = Date.now();
  if (!idleEl.hidden) idleEl.hidden = true;
  if (idleOff) { idleOff = false; setIdle(false); netStatus.textContent = 'Everyone plays in one world. Chat here or with T in the game.'; refreshOnline(); }
}
for (const ev of ['keydown', 'pointerdown', 'mousemove', 'wheel', 'touchstart']) addEventListener(ev, stirred, { passive: true, capture: true });
setInterval(() => {
  const s = (Date.now() - idleAt) / 1000, hid = document.hidden;
  combatTick();
  if (playing) {
    if (hid && s > HIDDEN_GAME) { try { localStorage.setItem('tat-idle', String(Date.now())); } catch { /* ignore */ } saveNow(); location.reload(); return; }
    const left = IDLE_GAME - s;
    if (left <= 0) { try { localStorage.setItem('tat-idle', String(Date.now())); } catch { /* ignore */ } saveNow(); location.reload(); }
    else if (left <= IDLE_WARN) { idleEl.innerHTML = `<b>Still there?</b>Back to the menu in ${Math.ceil(left)} s for being idle`; idleEl.hidden = false; }
  } else if (hid && !starting && !STORY && net.online && !idleOff) {
    // A tab that loaded while hidden (a new build's reload, the idle kick's reload, a restored session) never gets a
    // visibilitychange to 'hidden', so onHidden never took it offline: it sat in the menu beating its heartbeat for
    // good (Dain 2026-12-17, ghosts after every update). Off at once, back on when it's shown.
    idleOff = true; hidOff = true; setIdle(true);
  } else if (!idleOff && net.online && !ui.el.menu.hidden && s > (hid ? HIDDEN_MENU : IDLE_MENU)) {
    idleOff = true; setIdle(true); netStatus.textContent = 'Disconnected for being idle. Press a key or click to reconnect.';
  }
}, 1000);
function saveNow() { if (!profileReady) return; profT = 30; dirtyT = 0; profile = profileNow(); saveProfile(profile); }
initUpdater({ idle: () => idleOff, playing: () => playing, busy: () => wanted.stars > 0 || !!me.dead, hard: () => inCombat() || heist.busy() || cheist.busy(), save: () => { noFine = true; saveNow(); } }); // new builds reload everyone (not the player's doing: no combat-log fine) (src/updater.js)
function tickProfile(dt) {
  if (eco.cash !== lastCash || eco.bank !== lastBank) { const done = takeLogged(); if (eco.cash !== lastCash && profileReady && lastCash !== null) logCash(eco.cash - lastCash - done); lastCash = eco.cash; lastBank = eco.bank; markDirty(); } // (addCash logs its own change at once; this catches the rest)
  if (playing && !STORY && !me.dead) lstats.add('pt', dt); // (time played; saved with the rest)
  if (biz.takeDirty() || ladder.takeDirty() || luck.takeDirty() || book.takeDirty() || drugDirty) { drugDirty = false; markDirty(); }
  // chips: a drop of $10k+ (a big bet going down) is saved at once, so closing the game mid-spin can't undo a loss
  if (eco.chips !== lastChips) { const big = profileReady && lastChips !== null && lastChips - eco.chips >= 10000; lastChips = eco.chips; if (big) { saveNow(); return; } markDirty(); }
  if (dirtyT > 0 && (dirtyT -= dt) <= 0) saveNow();
  if ((profT -= dt) <= 0) saveNow();
}
// Tabbed out: the browser stops drawing frames, so update() (and with it every network write) stops too. A slow timer
// keeps our record alive and marked away (s[23] = 1: others keep showing you, and don't make you run their cops), and
// coming back starts clean: our record is put back if the server dropped it, timers reset, no backlog replayed.
let awayTimer = 0, lastState = null;
const awayState = () => { if (!lastState) return null; const s = lastState.slice(); s[23] = 1; s[4] = 0; awayFast(); return s; };
// (the full-rate copy in our cell says so too: it wins over the slow one on the screens around us)
function awayFast() { if (fastSt.cell && net.cells) { writeFast(fastSt.cell, { 4: 0, 23: 1, 24: 0, 25: 0 }, false); fastSt.last = null; } }
let hidOff = false; // (the menu went offline because the tab was hidden: back on as soon as it's shown)
function onHidden() {
  saveNow();
  // In the menu: drop the connection at once. Phones and laptops freeze a hidden tab's timers, so the 3-minute hidden
  // timer below never ran and the frozen tab stayed listed as online (menu ghosts).
  if (!playing && !STORY && net.online && !idleOff) { idleOff = true; hidOff = true; setIdle(true); }
  if (!playing) return;
  fx.suspendAudio(true);
  keys.clear(); mouseDown = false; // the key-up events go to the other tab
  const s = awayState(); if (s) sendState(s);
  // the group picks another host while we're gone. Our last cops snapshot stays up: the next host was mirroring it and
  // carries on with those units (writing null here made them vanish and a fresh set spawn).
  if (isHost) { isHost = false; hostT = 0; }
  clearInterval(awayTimer);
  awayTimer = setInterval(() => { if (!document.hidden) return; ensurePresence(); const a = awayState(); if (a) sendState(a); }, 5000);
}
function onShown() {
  if (hidOff) { hidOff = false; if (idleOff) { idleAt = Date.now(); idleOff = false; setIdle(false); refreshOnline(); } }
  clearInterval(awayTimer); awayTimer = 0;
  fx.suspendAudio(STORY && paused); // (story mode paused: stays quiet)
  last = performance.now(); fpsWarm = 0; resetAutoWatch(); // no giant first frame, and the fps watcher waits
  sendT = 0; crowdT = 0; snapRemotes = true; fastSt.last = null; slowAt = 0;
  hostHold = performance.now() + 2500; // back: mirror whoever ran the police while we were away before taking over
  ensurePresence();
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') onHidden(); else onShown(); });
addEventListener('pagehide', saveNow);
const onlineBtn = document.getElementById('onlineBtn');
function refreshOnline() {
  if (ui.el.menu.hidden) return;
  // (Dain, 2026-12-18: "ghost players", names listed but nobody in the world: the count used to add everyone sitting
  // in the menu or on the loading screen; it now counts only players in the world, the menu ones after it)
  const list = playerRows(), n = list.filter((p) => p.playing && !p.me).length, m = list.filter((p) => !p.playing && !p.me).length;
  onlineBtn.innerHTML = 'Players &amp; chat'; const sm = document.createElement('small'); sm.textContent = net.online ? `${n} playing` : 'solo'; onlineBtn.append(sm);
  const fo = friends.list().filter((f) => f.online).length; // (review CRE-12: "0 players" alone put people off)
  mdOnline.querySelector('.mdCount').textContent = STORY ? 'Back to the shared world' : !net.online ? 'Playing solo (offline)'
    : (n ? `${n} ${n === 1 ? 'player' : 'players'} in the world` : m ? `${m} in the menu: be the first in the world` : 'Be the first in the world today') + (n && m ? ` · ${m} in the menu` : '') + (fo ? ` · ${fo} ${fo === 1 ? 'friend' : 'friends'} on` : '');
  ui.renderPlayers(document.getElementById('mmPlayers'), list, plAdd);
  const ns = net.story; // (storyLive in net.js: everyone with Story Mode open; null when it can't be read)
  mdStory.querySelector('.mdCount').textContent = ns == null || mdStory.classList.contains('soon') ? '' : `${ns} ${ns === 1 ? 'player' : 'players'} in story now`;
}
setInterval(refreshOnline, 1000);
// the menu's Players & chat panel also lists your friends (src/web/sites/friends.js), with Join for those playing
if (!STORY) {
  const box = document.createElement('div'), msg = document.createElement('p'), list = document.createElement('div');
  box.id = 'mmFriends'; msg.className = 'frNote'; msg.setAttribute('aria-live', 'polite');
  box.append(msg, list); document.getElementById('mmOnline').append(box);
  drawFriends(list, { menu: true, note: (t) => { msg.textContent = t; }, join: async (uid) => { if (starting || playing) return; await connecting; mmShow(null, true); fx.soundUi('confirm'); startGame('p:' + uid); } });
}
// someone's profile card (src/pubcard.js): Message opens the menu Profile's conversation, or the phone in play
function viewPlayer(uid, n) {
  pubcard.view(uid, n, { msg: (u, nm) => {
    if (playing) { closePause?.(); phone.textPlayer(u, nm); return; }
    if (mmOpen !== 'profile') mmShow('profile');
    setTimeout(() => { proPanel.message(u, nm); proPanel.goMessages(); }, 50);
  } });
}
pubcard.initPubcard({ name: () => me.name, worth: () => { let inv = 0; try { inv = market.portfolio().value || 0; } catch { /* */ } return eco.cash + eco.bank + (eco.chips || 0) + inv; },
  owned: () => ({ cars: garage.data()?.cars?.length || 0, props: property.owned().length, biz: (biz.data() || []).length }),
  crew: () => { const c = crews.mine(); return c ? { k: String(c.k || ''), n: String(c.n || 'Crew'), c: c.c || '' } : null; },
  old: () => ({ robbed: eco.robbed, jacked: eco.jacked, copCars: eco.copCars }), ready: () => profileReady && !STORY });
// the main menu's Profile (src/profile.js): your stats, friends and messages
// in the menu (before play) eco / garage / businesses still hold defaults: the Profile reads the loaded save instead
const menuSave = () => (!profileReady && !STORY && profile ? profile : null);
proPanel.initProfile({
  name: () => me.name,
  money: () => { const sv = menuSave(); if (sv) { const cash = +sv.cash || 0, bank = +sv.bank?.b || 0, chips = +sv.chp || 0; return { cash, bank, chips, worth: cash + bank + chips }; }
    const chips = eco.chips || 0; let inv = 0; try { inv = market.portfolio().value || 0; } catch { /* */ } return { cash: eco.cash, bank: eco.bank, chips, worth: eco.cash + eco.bank + chips + inv }; },
  owned: () => ({ cars: menuSave() ? (Array.isArray(menuSave().gar?.cars) ? menuSave().gar.cars.length : 0) : garage.data()?.cars?.length || 0, props: property.owned().length, biz: menuSave() ? (Array.isArray(menuSave().biz) ? menuSave().biz.length : 0) : (biz.data() || []).length }),
  old: () => { const st = menuSave()?.st; return Array.isArray(st) ? { robbed: +st[0] || 0, jacked: +st[1] || 0, copCars: +st[2] || 0 } : { robbed: eco.robbed, jacked: eco.jacked, copCars: eco.copCars }; },
  goals: () => { const sv = menuSave(); if (sv) { const gd = sv.gl?.d, n = Array.isArray(gd) ? gd.length : gd && typeof gd === 'object' ? Object.keys(gd).length : 0; return { done: (Array.isArray(sv.done) ? sv.done.length : 0) + n, total: GOALS.length + ladder.GOALS.length }; }
    return { done: eco.done.size + ladder.doneCount(), total: GOALS.length + ladder.GOALS.length }; },
  crew: () => { const c = crews.mine(); return c ? { k: String(c.k || ''), n: String(c.n || 'Crew'), c: c.c || '' } : null; },
  since: () => accountSince(),
  view: (uid, n) => viewPlayer(uid, n),
  join: async (uid) => { if (starting || playing) return; await connecting; mmShow(null, true); fx.soundUi('confirm'); startGame('p:' + uid); },
});
// ?join=<name> (the link the pause menu shares): once signed in, Play -> Online picks that player (src/meetup.js)
let joinUid = null;
{
  const jn = STORY ? '' : meet.joinName();
  if (jn) connecting.then(async () => {
    for (let i = 0; i < 20 && !joinUid; i++) { joinUid = meet.uidByName(jn) || (account().guest ? null : (await friends.findPlayer(jn))?.uid || null); if (!joinUid) await new Promise((r) => setTimeout(r, 1500)); }
    if (joinUid === net.uid) joinUid = null;
    if (joinUid) playBtn.dataset.desc = `Join ${jn}: press Play, then Online, and you start next to them.`;
  });
}
// Snapshots are applied once per frame, newest only: a hidden or frozen tab (no frames) otherwise works through its
// whole backlog in one go when you come back. cops/{host}: only our group's host.
let pendingCops = null, copsEmptyAt = 0;
const pendingVeh = new Map();
net.handlers.cops = (all) => { pendingCops = all; };
net.handlers.vehicle = (id, rec) => { if (rec) { rec.seen = net.now(); pendingVeh.set(id, rec); } };
// a car's full-rate motion from a cell we listen to (netsync.js): newest per car, applied once a frame
const pendingFast = new Map();
net.handlers.fastVeh = (id, rec) => { if (typeof rec.x === 'number' && typeof rec.z === 'number' && typeof rec.t === 'number') pendingFast.set(id, rec); };
// the database turned the cells down (rules not published yet): the old way, everything at full rate in players/vehicles
net.handlers.cellsOff = () => { fastSt.cell = null; fastSt.last = null; for (const v of vehicles) v.fst = null; adminNote('Shared traffic and people are OFF: the database refused a cells write (the rules in database.rules.json are not published). Everyone runs their own traffic until they are.'); };
// Cars other players use far away (the whole map's worth: often 50+) are kept as plain records and only built once
// you get near; built ones that end up far away go back to being records.
const farVeh = new Map(), NET_NEAR = 650, NET_FAR = 900;
let netCullT = 0;
function applyNetSnapshots(dt) {
  // (only the host we watch: watchCops). A record that suddenly goes empty is held for a moment: that's usually the
  // host closing the game (its record goes with it), and whoever takes over carries on with the units we have. Before
  // 2026-12-07 every unit vanished at once and the new host sent a whole fresh set.
  if (pendingCops) {
    const all = pendingCops; pendingCops = null;
    const rec = Object.values(all)[0] || {};
    if (!isHost) { if (Object.keys(rec).length || !police.cops.size) { copsEmptyAt = 0; police.applyRemote(rec); } else copsEmptyAt ||= performance.now(); }
  }
  if (isHost) copsEmptyAt = 0;
  else if (copsEmptyAt && performance.now() - copsEmptyAt > 3000) { copsEmptyAt = 0; police.applyRemote({}); }
  const cx = camera.position.x, cz = camera.position.z;
  if (pendingVeh.size) {
    for (const [id, rec] of pendingVeh) {
      // a record of one of OUR personal cars that isn't the one out now (left from before a reload, a newer delivery or
      // a sale), however far off: it goes now. applyVehicle only did that for ones built near us, so a far-off copy
      // stayed on everyone else's screens beside the car we'd called for since (2026-12-17)
      if (rec.po && rec.po === net.uid && id !== garage.liveId() && !vehById.has(id) && me.veh?.id !== id) { farVeh.delete(id); removeVehicle(id); continue; }
      if (!vehById.has(id) && Number.isFinite(+rec.x) && Math.hypot(rec.x - cx, rec.z - cz) > NET_NEAR) farVeh.set(id, rec);
      else { farVeh.delete(id); applyVehicle(id, rec); }
    }
    pendingVeh.clear();
  }
  if (pendingFast.size) {
    for (const [id, rec] of pendingFast) {
      const v = vehById.get(id);
      if (v) applyMotion(v, rec);
      else { const fr = farVeh.get(id); if (fr && rec.t > (fr.t || 0)) Object.assign(fr, rec); }
    }
    pendingFast.clear();
  }
  if ((netCullT -= dt) > 0) return;
  netCullT = 1;
  for (const [id, rec] of farVeh) if (Math.hypot(rec.x - cx, rec.z - cz) < NET_NEAR) { farVeh.delete(id); applyVehicle(id, rec); }
  for (const v of [...vehicles]) {
    if (!v.netRec || v === me.veh || v.localSim || v.fire || me.enter?.v === v || Math.hypot(v.x - cx, v.z - cz) < NET_FAR) continue;
    farVeh.set(v.id, v.netRec); resetVehicle(v);
  }
}
function applyVehicle(id, rec) {
  if (id[0] === 'k' || id.startsWith('fm')) takenSpots.add(id); // (a kerb car or a farm machine someone took)
  let v = vehById.get(id);
  // a car that's part of another player's ambient traffic (an NPC drove it off the kerb): ambnet.js shows it with the
  // rest of their traffic if we're in their group; it isn't anybody's to take over until someone touches it
  if (rec && rec.o && rec.o !== net.uid && !rec.d && (!v || v.mode !== 'free' || v.amb)) return;
  if (!v && rec && Number.isInteger(rec.ti) && rec.ti >= 0 && rec.ti < V_COUNT) {
    // a car another player is using that we haven't seen yet
    v = makeVehicle(id, rec.ti, typeof rec.c === 'number' ? rec.c : 0xffffff, { x: +rec.x || 0, z: +rec.z || 0, h: +rec.h || 0 });
    for (const o of [...vehicles]) if (o.mode === 'parked' && !o.keep && Math.hypot(o.x - v.x, o.z - v.z) < 3) resetVehicle(o); // our copy of the same kerb car
    v.mode = 'free'; v.remote = true; scene.add(v.mesh); vehicles.push(v); vehById.set(id, v);
    garage.relink(v); // (our own car out there, built again after it was streamed out: still that garage car of ours)
  }
  if (!v || !rec) return;
  // a record of one of OUR personal cars that isn't the one out now (left behind by a new delivery, a sale or a
  // reload): it goes, so it can't come back as a free car to sell or fit a tracker to
  if (rec.po && rec.po === net.uid && id !== garage.liveId() && me.veh !== v) { removeVehicle(id); resetVehicle(v); return; }
  v.touchedAt = net.now(); v.netRec = rec;
  if (me.veh === v && !me.seat) { // (riding as a passenger: take the driver's updates like any remote car)
    if (rec.d && rec.d !== net.uid) { v.driver = rec.d; ejectMe(); v.tgt = netTarget(rec); }
    return;
  }
  if (rec.o === net.uid && v.mode === 'traffic' && v.ag && !rec.d) return; // echo of a car we put back in our traffic (a driver who took it back)
  if (v.localSim && (!rec.d || rec.d === net.uid)) return; // echo of our own writes (sliding, or one from before we got out)
  if (v.mode === 'traffic' || v.mode === 'parked') { v.x = rec.x; v.z = rec.z; v.h = rec.h; }
  v.mode = 'free'; v.localSim = false;
  if (rec.d !== net.uid) { if (rec.d) releaseVeh(v.id); v.fst = null; } // someone else writes its motion now (and we listen to it again at once: review NET-02; their record is at the same path, so ours is left for them to overwrite)
  const nt = netTarget(rec); if (!(v.tgt && v.tgt.t > nt.t)) v.tgt = nt; // (a newer full-rate update may already be in)
  if (Number.isFinite(rec.hp)) v.hp = rec.hp; v.driver = rec.d || ''; v.burnAt = rec.b || 0; v.burnBy = rec.bb || ''; v.owner = rec.po || v.owner || ''; // (po: a player's car: its owner; once known it sticks, so a record without it can't make it a free car to sell)
  v.cargo = cargoOf(rec.cg); // (a business load someone's moving: anyone can take it to a fence)
  if (!v.burnAt && v.fire) { fx.stopFire(v.fire); v.fire = null; } // put out (extinguisher or a repair) on the owner's side
  if (rec.e) v.exploded = true;
  if (typeof rec.p === 'number') { if (v.T.tank) { v.tY = rec.p; v.tP = +rec.r || 0; } else { v.pitch = rec.p; v.roll = +rec.r || 0; } } // planes: nose and bank (planeVisual); tank: turret and gun (military.js)
  if (Array.isArray(rec.m)) {
    const key = rec.c + ',' + rec.m.join(',') + ',' + (rec.dc || '');
    if (key !== v.modKey) {
      v.modKey = key;
      const [c2, f, rs, rc, tint, neon, su, plate, pearl, spoiler] = rec.m, m = modsOf(v), num = (c) => (typeof c === 'number' && c >= 0 ? c : null);
      m.paint = { c1: typeof rec.c === 'number' ? rec.c : v.color, c2: num(c2), f: f | 0, p: num(pearl) }; m.rims = { s: rs | 0, c: num(rc) };
      m.tint = tint | 0; m.neon = num(neon); m.suspension = su | 0; m.plate = String(plate || '').slice(0, 8); m.spoiler = spoiler | 0;
      m.dec = typeof rec.dc === 'string' ? cleanDec(rec.dc) : ''; // (a custom image: decals.js fetches it by id)
      applyMods(v);
    }
  }
  if (typeof rec.l === 'number') { const l = rec.l; v.netL = l; v.sirenOn = !!(l & 1); v.netBrake = !!(l & 2); v.netRev = !!(l & 4); v.doorOpen = l & 8 ? 1 : 0; v.flat = !!(l & 16); v.brokenHead = !!(l & 32); v.brokenTail = !!(l & 64); v.netPedal = !!(l & 128); cj.applyBits(v, l); mil.applyBits(v, l); trailer.applyBits(v, l); applyDriveBits(v, l); }
  if (Array.isArray(rec.dz)) { const [f, b, l, r] = rec.dz; if (f !== Math.round(v.dz.f) || b !== Math.round(v.dz.b) || l !== Math.round(v.dz.l) || r !== Math.round(v.dz.r)) { if (f + b + l + r === 0) { repair(v); applyMods(v); } else { v.dz = { f, b, l, r }; applyDamageVisual(v); } } } // all zero = repaired at Arnett Auto
}
// Where a car someone else drives is heading: its spot, velocity and turn rate when they wrote it (t, on the shared
// server clock). followNet() extrapolates from there, so the car glides between the 10 Hz writes instead of
// stepping toward each one (that stepping was the jerky ride a passenger got, with the camera shaking along).
function netTarget(rec) {
  const t = { x: +rec.x || 0, z: +rec.z || 0, h: +rec.h || 0, y: +rec.y || 0, vel: typeof rec.vx === 'number' };
  if (t.vel) { t.vx = rec.vx; t.vz = +rec.vz || 0; t.vy = +rec.vy || 0; t.w = +rec.w || 0; t.t = typeof rec.t === 'number' ? rec.t : net.now() - 60; }
  return t;
}
// motion only (cells/{cell}/v/{id}): where it is and where it's heading; the rest stays as the full record had it
function applyMotion(v, rec) {
  if ((me.veh === v && !me.seat) || v.localSim || v.amb || !v.netRec) return;
  const nt = netTarget(rec); if (v.tgt && v.tgt.t >= nt.t) return;
  v.tgt = nt; v.netRec.x = rec.x; v.netRec.z = rec.z;
  if (typeof rec.p === 'number') { if (v.T.tank) { v.tY = rec.p; v.tP = +rec.r || 0; } else { v.pitch = rec.p; v.roll = +rec.r || 0; } }
  if (typeof rec.l === 'number' && rec.l !== v.netL) { v.netL = rec.l; const l = rec.l; v.sirenOn = !!(l & 1); v.netBrake = !!(l & 2); v.netRev = !!(l & 4); v.doorOpen = l & 8 ? 1 : 0; v.flat = !!(l & 16); v.brokenHead = !!(l & 32); v.brokenTail = !!(l & 64); v.netPedal = !!(l & 128); cj.applyBits(v, l); mil.applyBits(v, l); trailer.applyBits(v, l); applyDriveBits(v, l); }
}
const fnP = { x: 0, z: 0, h: 0, y: 0, vx: 0, vz: 0 };
function followNet(v, dt) {
  const t = v.tgt;
  if (!t.vel) { // an older client's record: no velocity, ease toward it as before
    const k = Math.min(1, dt * 8), ox = v.x, oz = v.z;
    v.x += (t.x - v.x) * k; v.z += (t.z - v.z) * k; v.h += angDiff(v.h, t.h) * k; v.y = t.y || 0;
    v.vx = (v.x - ox) / dt; v.vz = (v.z - oz) / dt;
    return;
  }
  const age = clamp((net.now() - t.t) / 1000, 0, NET_LEAD), ff = age < NET_LEAD ? dt : 0;
  // where the sender's own guess puts it now (netsync.js vehPredict: its velocity turned at its turn rate, an arc, the
  // same guess the sender checks before it resends; review NET-10, a straight line drifted off the outside of corners)
  const P = vehPredict(t, age, fnP);
  v.x += P.vx * ff; v.z += P.vz * ff; v.y += t.vy * ff; v.h += t.w * ff; // carry on at their speed...
  const ex = P.x - v.x, ez = P.z - v.z;
  if (ex * ex + ez * ez > 144) { v.x = P.x; v.z = P.z; v.h = P.h; v.y = P.y; } // way off (respawned, teleported): jump
  else { const k = Math.min(1, dt * 6); v.x += ex * k; v.z += ez * k; v.h += angDiff(v.h, P.h) * k; v.y += (P.y - v.y) * Math.min(1, dt * 10); } // ...and ease out the error
  // nothing new for longer than we extrapolate: it sits where it is, so it isn't moving (the writer left, tabbed out
  // or lost the connection mid-drive). Before 2026-12-07 the last velocity stayed on the car for good, and a jet sitting
  // still on the apron read as "moving too fast to grab".
  if (!ff) { v.vx = v.vz = v.speed = 0; return; }
  v.vx = P.vx; v.vz = P.vz;
  v.speed = P.vx * Math.sin(v.h) + P.vz * Math.cos(v.h); // wheels, speedo, the passenger's camera
}
net.handlers.banned = () => { noFine = true; saveNow(); location.reload(); };
// this account started playing in another browser or on another device: this game stops saving (net.js) and goes to the
// menu, saying why; a second tab of this browser asking to play here instead (boot.js) saves first, then reloads
net.handlers.elsewhere = () => { noFine = true; try { sessionStorage.setItem('tat-elsewhere', '1'); } catch { /* ignore */ } location.reload(); };
try {
  const bc = new BroadcastChannel('tat-tabs');
  bc.onmessage = (e) => { if (e.data === 'take' && !STORY) { saveNow(); setTimeout(() => location.reload(), 250); } };
} catch { /* old browser */ } // banned while on (admin console): back to the menu, which shows why (net.js connect)
net.handlers.reconnected = () => { sendT = 0; slowAt = 0; fastSt.last = null; for (const v of vehicles) if (v.fst) v.fst.last = null; if (me.veh && !me.seat) writeVeh(me.veh, true); }; // net.js already put our player record back
net.handlers.vehicleGone = (id) => { pendingVeh.delete(id); farVeh.delete(id); const v = vehById.get(id); if (!v) return; if (me.veh === v && me.seat) ejectMe(); resetVehicle(v); };
net.handlers.event = (e) => {
  if (pay.onEvent(e)) return; // money between players, deductibles (src/paytx.js)
  switch (e.type) {
    // (np: the police or a townsperson another player's game runs did it, not that player: nobody gets the kill. Before
    // 2026-12-07 the group's police host was credited, and got a murder on their record, when its cops killed you.)
    // (sx/sy/sz: where the shot came from, hy: how high it struck you: the hit-direction arc and your flinch)
    case 'hit': {
      if (e.to !== net.uid || !hitOk(e) || shotBlocked(e) || me.shield > 0) break; // (spawn protection: no knockdowns, burns or taser either)
      if (casinoSafe(e.by === 'the police' ? 'police' : e.np ? '' : e.from)) break; // (no player fights in a casino)
      if (!e.np && !crews.allowed(e.from, 'hurt')) break; // no friendly fire in a crew unless the leader allows it (allies count as anyone) (src/crews.js)
      const r = !e.np && remotes.get(e.from), src = e.sx !== undefined ? { x: +e.sx, z: +e.sz, hy: e.hy } : r ? { x: r.x, z: r.z, hy: e.hy } : null;
      // (in a vehicle, a gunshot mostly hits the vehicle: wg = the shooter already saw it go through a window)
      // a taser (0.9.00): down for 3 s, then 6 s on your feet before another one can drop you (no chain-stunning)
      if (e.stun) { if (!me.veh && !me.dead && !me.ch?.rag && !(performance.now() < (me.stunFree || 0))) { if (knockMe({ x: +e.ix || 0, y: 0.5, z: +e.iz || 0 }, 3)) me.stunFree = performance.now() + 9000; fx.soundTaser(); } break; }
      if (e.fire && !me.veh) burnPlayer(me.ch);
      const bu = e.by === 'the police' ? 'police' : e.np ? '' : e.from, dm = Math.min(+e.dmg || 0, hitCap(e));
      hurtKind = e.fire ? 'fire' : e.ix !== undefined && !e.m ? 'car' : e.m ? 'melee' : 'gun';
      if (r && e.g && !e.m && !e.fire) { // their gun's ammo (Phase 10, from their s[8]): armor piercing / hollow points change what armor takes, incendiary can set you alight
        const am = gunmods.ammoOf(r.gm); soakNext = gunmods.armorSoak(am);
        if (am === gunmods.AMMO_T.INC && !me.veh && !me.dead && Math.random() < 0.3) { burnPlayer(me.ch, 2); incBurn = { t: 2, by: String(e.by || 'someone'), bu }; }
      }
      if (hurtKind === 'car' && r?.vehObj) carHit(r.vehObj); // (run over: their car as a solid shape for our ragdoll)
      damageMe(e.m || e.wg || e.ix !== undefined ? dm : shotThroughVeh(dm, bu), String(e.by || 'someone'), e.by === 'the police' ? 'police' : e.np ? '' : e.from, e.ix !== undefined ? { x: +e.ix, y: 3.5, z: +e.iz } : null, src);
      break;
    }
    case 'vehHit': if (me.veh && !me.seat && me.veh.id === e.id && !pvpOff(e.from) && near(e.from, 600, 'vehHit')) damageVehicle(me.veh, Math.min(+e.dmg || 0, 2500), e.imp ? { cp: [e.px, e.pz], imp: e.imp } : null, String(e.from || ''), !!e.imp); break;
    case 'bump': {
      if (me.veh && !me.seat && me.veh.id === e.id) { if (near(e.from, 80, 'bump')) applyBump(me.veh, e); }
      else if (isHost && near(e.from, 2500, 'bump')) { const u = police.cops.get(e.id); if (u && u.kind < 2) applyBump(u.v, e); }
      break;
    }
    case 'copHit': if (isHost && near(e.from, 2500, 'copHit')) police.damageCop(e.id, Math.min(+e.dmg || 0, 2500), !!e.pk); break; // (pk: they shot a helicopter's pilot)
    case 'ring': if (e.to === net.uid) gotRing(e); break; // someone at the door of the place we're in (doorbells, below)
    case 'ringAns': if (e.to === net.uid) ringAnswered(e); break;
    case 'robLook': case 'robSplit': if (!STORY) rob.onEvent(e); break; // rob with a friend (robbery.js: you're the lookout / your half)
    case 'towed': if (e.to === net.uid) gotTowed(e); break; // someone towed our car (the tow truck / rollback)
    case 'vkick': // the driver kicked us out of their vehicle (their interaction menu)
      if (e.to === net.uid && me.veh && me.seat && me.veh.id === e.id && me.veh.driver === e.from) { ejectMe(); ui.addFeed(`${nameOf(e.from)} kicked you out of their vehicle`); }
      break;
    case 'pedHit': { const w = near(e.from, 900, 'pedHit') && amb.pedHitEvent(e); if (w) hurtWalker(w, Math.min(+e.dmg || 0, 600), +e.dx || 0, +e.dz || 0, { x: w.x, y: (w.y || 0) + (+e.hy || 1.2), z: w.z }, +e.f || 3, false, e.from); break; } // one of ours, hurt on their screen
    case 'boom': if (remotes.get(e.from)?.hideRoom) break; // (a blast in their own copy of a room, not ours)
      explode(e.x, e.y, e.z, String(e.by || 'an explosion'), e.bu, false, clamp(+e.s || 1, 0.1, 3)); dropRemoteSticky(e.x, e.y, e.z); break;
    case 'mg': mil.setRemoteMg(vehById.get(e.id), e.on); break; // a jet's cannon on / off (military.js draws the tracers)
    case 'nade': if (e.k === 'shell' || e.k === 'missile') { mil.remoteShot(e); break; } spawnNade({ x: e.x, y: e.y, z: e.z, vx: e.vx, vy: e.vy, vz: e.vz, t: e.k === 'molotov' ? 6 : e.k === 'rocket' || e.k === 'gl' ? 4 : e.k === 'sticky' ? 120 : NADE_FUSE, mine: false, kind: e.k || 'nade', from: e.from });
      if (e.k === 'rocket') { const l = Math.hypot(e.vx, e.vy, e.vz) || 1, f = { x: e.vx / l, y: e.vy / l, z: e.vz / l }; fx.backBlast({ x: e.x - f.x * 1.2, y: e.y - f.y * 1.2, z: e.z - f.z * 1.2 }, f); }
      break;
    case 'kill': { // (sent by the one who died: the line must carry their own name, and it's only our murder if we hurt them just now)
      const n = net.players[e.from]?.n, t = String(e.text || '').slice(0, 80), ic = Number.isInteger(e.k) ? killIcon(e.k) : null;
      if (n && ic && t.endsWith(' killed ' + n) && t.length > n.length + 8) ui.addKill(t.slice(0, -(n.length + 8)), ic, n, e.ku === net.uid); // (with the weapon's icon)
      else if (n) ui.addFeed(t.startsWith(n + ' ') || t.endsWith(' ' + n) ? t : `${n} died`);
      if (e.ku === net.uid && performance.now() - (remotes.get(e.from)?.myHitAt || -1e9) < 15000) { report('kill'); lstats.add('pk'); }
      break;
    }
    case 'trade': if (e.to === net.uid) trade.invited(e); break; // a player next to us opened a trade (trade.js)
    case 'jinv': if (e.to === net.uid) jobInvite(e); break; // a co-op job invite (jobnet.js)
    case 'adm': if (net.admins[e.from] === true) onAdminEvent(e); break; // the rules make from = the sender's real uid
    case 'bust': if (e.to === net.uid && wanted.stars > 0 && copNear(8)) bustMe(); else if (e.to === net.uid) evDrop(e, 'no officer next to us'); break; // the police host's officer cuffed me
    case 'jack': if (e.to === net.uid && me.veh && me.veh.id === e.id && near(e.from, 9, 'jack')) { me.veh.driver = e.from; ejectMe(); ui.addFeed('Someone took your car'); } break;
  }
};

// Receiver-side checks on what another player's game tells ours (review SEC-04 / CMB-08): the rules can't see where
// anyone is, but our game can. A hit needs its shooter on our screen, within its weapon's reach (+ slack for lag), a
// shot's origin near where they are, at most 40 hits a second from one player, and damage no bigger than that weapon
// can do. Police / townspeople hits (np) come from the group's games: only a distance check. Drops are logged for admins.
const EV_SLACK = 60, evRate = new Map(), evLogged = new Map();
function evDrop(e, why) {
  const k = e.from + why, now = performance.now();
  if (now - (evLogged.get(k) || -1e9) < 30000) return;
  evLogged.set(k, now);
  adminNote(`Refused a "${e.type}" event from ${nameOf(e.from)} (${String(e.from).slice(0, 8)}): ${why}`);
}
function near(uid, m, type) {
  const r = remotes.get(uid);
  const ok = !!r && Number.isFinite(r.x) && Math.hypot(r.x - (me.veh && !me.seat ? me.veh.x : me.x), r.z - (me.veh && !me.seat ? me.veh.z : me.z)) < m;
  if (!ok) evDrop({ from: uid, type }, r ? 'too far away' : 'not in the world');
  return ok;
}
function copNear(m) {
  for (const u of police.cops.values()) { if (police.isDown(u)) continue; const P = police.posOf(u); if (Math.hypot(P.x - me.x, P.z - me.z) < m) return true; }
  return false;
}
function hitCap(e) {
  if (e.np) return 250;
  const r = remotes.get(e.from);
  if (e.stun) return 1;
  if (e.fire) return 20;
  if (e.ix !== undefined && !e.m) return 400; // run over (speed x 3)
  if (e.dmg >= 499 && e.g && e.hy === undefined) return 500; // shot the pilot out of the sky (checked in hitOk)
  const capOf = (w) => w ? (w.dmg || 0) * (w.pellets || 1) * (w.melee ? 3 : Math.max(2.5, w.hs || 0)) * combat.PVP_MUL * 1.35 : 0; // (head x2.5, a finisher, gun store parts)
  if (!r) return 0;
  if (r.vehObj?.T?.mil) return 400; // (the tank's roof gun / the jet's cannon: not their hand weapon)
  const prev = performance.now() - (r.wPrevAt || -1e9) < 3000 ? capOf(WEAPONS[r.wPrev]) : 0; // (swapped weapons as the shot was flying)
  return Math.max(30, capOf(WEAPONS[r.weapon]) * gunmods.ammoCap(r.gm), prev); // (hollow points hit harder: src/gunmods.js ammoCap)
}
function hitOk(e) {
  if (e.np) return near(e.from, 2500, 'hit (police / townsperson)');
  const r = remotes.get(e.from);
  if (!r || r.dead && !e.fire) { evDrop(e, r ? 'from a dead player' : 'shooter not in the world'); return false; }
  if (passive.isOn() || r.passive) return false; // passive mode, theirs or ours: no player damage, no knockdown, no burn (not logged: their game may not know yet)
  const now = performance.now(), q = evRate.get(e.from) || { t: now, n: 0 };
  if (now - q.t > 1000) { q.t = now; q.n = 0; }
  evRate.set(e.from, q);
  if (++q.n > 40) { evDrop(e, 'too many hits a second'); return false; }
  const w = WEAPONS[r.weapon], w2 = performance.now() - (r.wPrevAt || -1e9) < 3000 ? WEAPONS[r.wPrev] : null, gun = e.g && !e.m;
  const reach = r.vehObj?.T?.mil ? 900 : e.stun ? 18 : e.m || e.fire ? 14 : e.ix !== undefined ? 25 : e.dmg >= 499 && e.g && e.hy === undefined ? 600 : Math.max(60, w?.range || 0, w2?.range || 0) * (gun ? 1.3 : 1);
  if (!near(e.from, reach + EV_SLACK, 'hit')) return false;
  if (e.sx !== undefined && Math.hypot(+e.sx - r.x, +e.sz - r.z) > 30 + EV_SLACK * 0.5) { evDrop(e, 'shot from a place they aren\'t'); return false; }
  if (e.dmg >= 499 && e.g && e.hy === undefined && !(me.veh && !me.seat && me.veh.T.heli)) { evDrop(e, 'a pilot shot while not flying'); return false; }
  if ((+e.dmg || 0) > hitCap(e)) evDrop(e, `damage ${Math.round(+e.dmg)} over the weapon's ${Math.round(hitCap(e))} (cut down)`);
  return true;
}

// ---------- helpers ----------
// Driving a car that isn't yours towards a mod shop (Dain, 2026-12-14): the pricier it is, the likelier someone has
// reported it and the cops track it down before you get there. Rolled every 5 s within 600 m of a shop while you close
// in, once per car: a sedan about 10% over a minute's approach, a sports car about a third, a supercar over half.
let hotT = 0;
function hotCarCheck(dt) {
  const v = me.veh;
  if (!v || me.seat || STORY || wanted.stars > 0 || v.hotDone || !garage.street(v) || v.T.police || v.T.mil || v.T.plane || v.T.heli || v.T.boat) return;
  if ((hotT -= dt) > 0) return;
  hotT = 5;
  const s = modshop.nearest(v.x, v.z), d = Math.hypot(s.x - v.x, s.z - v.z);
  const closing = v.hotD !== undefined && d < v.hotD - 10; v.hotD = d;
  if (d > 600 || !closing) return;
  const price = carPrice(v.ti), p = 0.008 + 0.06 * Math.min(1, price / 150000);
  if (Math.random() >= p) return;
  v.hotDone = true;
  report(price >= 40000 ? 'hotcar2' : 'hotcar', v.x, v.z);
  ui.addFeed(`Someone reported the stolen ${v.T.name.toLowerCase()}: the cops are tracking it`);
}
function report(type, x = me.x, z = me.z) {
  lastAttack = performance.now(); crime(type, x, me.y, z); phone.log(type, x, z);
  if (isHost && wanted.stars > 0 && /cop|gunfire/.test(type)) police.alert(x, z, net.uid); // radio for backup, nearby units take the call
}
// rammed a cop car: a tap is 1 star and a chase, a real hit 2 (once a second, so a scrape doesn't spam)
function copBump(i, x, z) {
  if (i <= 2 || performance.now() - (copBump.t || 0) < 1000) return;
  copBump.t = performance.now(); report(i > 7 ? 'ramcop' : 'bumpcop', x, z);
}
initArsenal({ scene, me: () => me, vehicles: () => vehicles, storyBusy: () => story.busy(), inRoom: () => !!interior.room, holdStars: (n) => holdStars(n), holdLevel: () => wanted.hold, night: () => weather.night, announce: (t, sub) => ui.announce(t, sub, '#ff5e5b') });
initWanted({ announce: (t) => ui.announce(t, '', '#ff5e5b'), feed: (t) => ui.addFeed(t), witness: witnessFlee });
function nameOf(uid) { if (uid === net.uid) return me.name; if (uid === 'police') return 'the police'; return net.players[uid]?.n || 'someone'; }
function distCam(x, z) { return Math.hypot(camera.position.x - x, camera.position.z - z); }

// ---- business loads on the move (events/biz.js): a sell van or supply truck another player is driving shows on
// everyone's map with a notice in chat; whoever drives off with it can sell it to a fence (bizseize).
// The record's cg: [kind 'van' | 'truck', owner uid, owner name, load, fence pay]
const cargoRec = (c) => [c.k, c.o, String(c.n || '').slice(0, 16), String(c.load || '').slice(0, 24), Math.round(c.val) || 0];
const cargoOf = (cg) => (Array.isArray(cg) && typeof cg[1] === 'string' ? { k: cg[0] === 'van' ? 'van' : 'truck', o: cg[1], n: censor(String(cg[2] || 'someone')), load: String(cg[3] || 'supplies'), val: Math.max(0, Math.min(50000, +cg[4] || 0)) } : null);
const cargoName = (c) => (c.k === 'van' ? 'van' : 'supply truck');
function cargoOn(v, k, load, val) {
  v.cargo = { k, o: net.uid, n: me.name || 'Someone', load, val }; writeVeh(v, true);
  if (net.online) { const [area] = W.areaAt(v.x, v.z); sendNotice(me.name || 'Someone', `${me.name || 'Someone'} is moving a ${k === 'van' ? 'van of ' + load : 'supply truck'} in ${area}. Take it to a fence for cash.`); }
}
function cargoOff(v) { if (!v.cargo) return; v.cargo = null; writeVeh(v, true); }
// getting in someone else's loaded truck starts the fence job (once per car)
function checkSeize() {
  const v = me.veh;
  if (!v || me.seat || !v.cargo || v.cargo.o === net.uid || v.seized === net.uid || me.dead) return;
  v.seized = net.uid;
  const c = { ...v.cargo }, who = me.name || 'Someone';
  const e = biz.startSeize(v, c, (ok, pay) => {
    if (ok) { cargoOff(v); if (net.online) sendNotice(who, `${who} sold ${c.n}'s ${c.k === 'van' ? c.load : 'supplies'} to a fence for $${pay.toLocaleString('en-US')}.`); }
  });
  if (e) { ui.flashPrompt(e); return; }
  if (net.online) sendNotice(who, `${who} took ${c.n}'s ${cargoName(c)}.`);
}
const cargoBlips = () => {
  const out = [];
  for (const v of vehicles) if (v.cargo && v.cargo.o !== net.uid && me.veh !== v && !v.exploded) out.push({ x: v.x, z: v.z, type: 'cargo', name: `${v.cargo.n}'s ${cargoName(v.cargo)}` });
  for (const r of farVeh.values()) { const c = cargoOf(r.cg); if (c && c.o !== net.uid && !r.e) out.push({ x: r.x, z: r.z, type: 'cargo', name: `${c.n}'s ${cargoName(c)}` }); }
  return out;
};
// A car whose driver closed the game keeps their uid in its record, and every game sent its damage to them (who never
// applied it): bullet-proof until the daily refresh (review NET-01). Ten seconds after its driver is gone from the
// player list it has no driver here, and the game with the lowest uid near it writes that down once for everyone.
let orphanT = 0;
function orphanSweep(dt) {
  if ((orphanT -= dt) > 0 || !net.online) return;
  orphanT = 2;
  const n = performance.now();
  for (const v of vehicles) {
    if (!v.driver || v.driver === net.uid || net.players[v.driver] || v === me.veh) { v.orphanAt = 0; continue; }
    if (!v.orphanAt) { v.orphanAt = n; continue; }
    if (n - v.orphanAt < 10000) continue;
    v.orphanAt = 0; v.driver = ''; v.mode = 'free'; v.tgt = null; v.vx = v.vz = 0; v.speed = 0;
    let low = net.uid;
    for (const r of remotes.values()) if (r.uid < low && Math.hypot(r.x - v.x, r.z - v.z) < 150) low = r.uid;
    if (low === net.uid && Math.hypot((me.veh ? me.veh.x : me.x) - v.x, (me.veh ? me.veh.z : me.z) - v.z) < 150) writeVeh(v, true);
  }
}
function writeVeh(v, force) {
  const n = performance.now();
  if (net.cells && net.online) { writeVehCells(v, force, n); return; }
  if (!force && n - v.lastWrite < (crowd ? 100 : 1000)) return; // 10 Hz with someone near, 1 Hz alone
  // velocity and turn rate let the other screens extrapolate between writes (followNet); w and vy are averaged
  // over the time since the last write so a wobble in one frame doesn't get sent
  const gap = (n - (v.lastWrite || 0)) / 1000, ok = gap > 0.02 && gap < 1.5 && v.wH !== undefined;
  const w = ok ? angDiff(v.wH, v.h) / gap : 0, vy = ok ? (v.y - v.wY) / gap : 0;
  v.lastWrite = n; v.wH = v.h; v.wY = v.y;
  v.touchedAt = net.now();
  const still = !v.vx && !v.vz && !w;
  const rec = { ti: v.ti, c: v.color, x: r2(v.x), y: r2(v.y), z: r2(v.z), h: r3(v.h), vx: still ? 0 : r2(v.vx || 0), vz: still ? 0 : r2(v.vz || 0), vy: Math.abs(vy) < 0.05 ? 0 : r2(vy), w: Math.abs(w) < 0.01 ? 0 : r3(w), t: Math.round(net.now()), hp: Math.round(v.hp), d: v.driver || '', b: v.burnAt || 0, bb: v.burnBy || '', po: v.personal !== undefined ? net.uid : v.owner || '', e: v.exploded ? 1 : 0, dz: [v.dz.f, v.dz.b, v.dz.l, v.dz.r].map(Math.round), l: vehBits(v) };
  if (v.T.plane || v.T.heli) { rec.p = r2(v.pitch || 0); rec.r = r2(v.roll || 0); }
  else if (v.T.tank) { rec.p = r2(v.tY || 0); rec.r = r2(v.tP || 0); }
  if (v.mods) { rec.m = modBits(v.mods); if (v.mods.dec) { rec.dc = cleanDec(v.mods.dec); shareImages(rec.dc); } } // (dc: decals.js; only picture ids, shareImages puts our own pictures up once)
  if (v.cargo) rec.cg = cargoRec(v.cargo);
  setVehicle(v.id, rec);
}
// The cells way (netsync.js): the full record in vehicles/{id} when something about the car changes (force) and
// every 10 s while it moves (bandwidth, 2026-12-18: was 5; far players' map and the farVeh records), and its motion in cells/{cell}/v/{id} for the
// players around it, only when their extrapolation would be off.
function vehMotion(v, n) {
  const gap = (n - (v.mAt || 0)) / 1000, ok = gap > 0.02 && gap < 1.5 && v.mH !== undefined;
  const w = ok ? angDiff(v.mH, v.h) / gap : 0, vy = ok ? (v.y - v.mY) / gap : 0;
  v.mAt = n; v.mH = v.h; v.mY = v.y;
  const still = !v.vx && !v.vz && Math.abs(w) < 0.01;
  const m = { x: r2(v.x), y: r2(v.y), z: r2(v.z), h: r3(v.h), vx: still ? 0 : r2(v.vx || 0), vz: still ? 0 : r2(v.vz || 0), vy: Math.abs(vy) < 0.05 ? 0 : r2(vy), w: Math.abs(w) < 0.01 ? 0 : r3(w), t: Math.round(net.now()), l: vehBits(v) };
  if (v.T.plane || v.T.heli) { m.p = r2(v.pitch || 0); m.r = r2(v.roll || 0); }
  else if (v.T.tank) { m.p = r2(v.tY || 0); m.r = r2(v.tP || 0); }
  return m;
}
function writeVehCells(v, force, n) {
  if (!force && n - (v.mAt || 0) < 50) return; // (heading rate measured over at least 50 ms)
  const m = vehMotion(v, n), st = v.fst || (v.fst = { cell: null, last: null, at: 0, whole: 0 }), now = n / 1000;
  // (bandwidth, 2026-12-19: the refresh while it moves goes to every player in the world, but anyone close enough to
  // see the car has its motion from the cells, and far away it's only a farVeh record; so every 30 s, 10 s for a
  // business load, which shows on everyone's map)
  if (force || !v.fullAt || (n - v.fullAt > (v.cargo ? 10000 : 30000) && (m.vx || m.vz || st.last?.vx || st.last?.vz))) {
    v.fullAt = n; v.lastWrite = n; v.touchedAt = net.now();
    const rec = { ti: v.ti, c: v.color, ...m, hp: Math.round(v.hp), d: v.driver || '', b: v.burnAt || 0, bb: v.burnBy || '', po: v.personal !== undefined ? net.uid : v.owner || '', e: v.exploded ? 1 : 0, dz: [v.dz.f, v.dz.b, v.dz.l, v.dz.r].map(Math.round) };
    if (v.mode === 'traffic' && v.ag) rec.o = net.uid; // still in our traffic (ambnet.js): the others keep it in with the rest of it
    if (v.mods) { rec.m = modBits(v.mods); if (v.mods.dec) { rec.dc = cleanDec(v.mods.dec); shareImages(rec.dc); } } // (dc: decals.js; only picture ids, shareImages puts our own pictures up once)
    if (v.cargo) rec.cg = cargoRec(v.cargo);
    setVehicle(v.id, rec);
    st.last = m; st.at = now; // everybody gets the full record: it's the new starting point for the extrapolation too
    return;
  }
  if (!crowd) { if (st.cell) { dropVehFast(st.cell, v.id); st.cell = null; } return; } // nobody close enough to need it
  const cell = stickyCell(st.cell, v.x, v.z);
  if (cell !== st.cell || !st.last || now - st.whole > 10) {
    if (st.cell && st.cell !== cell) dropVehFast(st.cell, v.id);
    st.cell = cell; st.whole = now; writeVehFast(cell, v.id, m, true); st.last = m; st.at = now;
    return;
  }
  const d = vehDelta(st, m, now);
  if (d) { writeVehFast(cell, v.id, d, false); st.last = m; st.at = now; }
}
// the looks of an Arnett Auto car (paint finish + 2nd colour, rims, tint, neon, ride height, plate); performance stays local
function modBits(m) {
  const pt = m.paint || {}, rm = m.rims || {}, n = (c) => (typeof c === 'number' ? c : -1);
  return [n(pt.c2), pt.f | 0, rm.s | 0, n(rm.c), m.tint | 0, n(m.neon), m.suspension | 0, String(m.plate || '').slice(0, 8), n(pt.p), m.spoiler | 0];
}
// someone near you: send at full rate; nobody near: just enough for map blips. With the cells (netsync.js) "near" is
// anyone in the 3x3 cells around you (they listen to yours), or anyone in your police group (its host listens to you).
// Once a second the cells we listen to follow us: the 3x3 around us, and for a group host its players' own cells.
let crowd = false, crowdT = 0;
function updateCrowd(dt) {
  if ((crowdT -= dt) > 0) return; crowdT = 1;
  const x = me.veh ? me.veh.x : me.x, z = me.veh ? me.veh.z : me.z;
  if (!net.cells || !net.online) { crowd = [...remotes.values()].some((r) => Math.hypot(r.x - x, r.z - z) < 600); return; }
  crowd = net.group.size > 1 || [...remotes.values()].some((r) => cellsTouch(r.x, r.z, x, z));
  const spec = adm.spectate && remotes.get(adm.spectate);
  const keys = cellsAround(spec ? spec.x : x, spec ? spec.z : z);
  if (isHost) for (const r of remotes.values()) if (net.group.has(r.uid)) keys.add(cellOf(r.x, r.z));
  setInterest(keys);
}
// Our state at full rate in cells/{cell}/p/{uid} (deltas, when the others' extrapolation would be off), and a slow copy
// in players/{uid}/s every 12 s (bandwidth 2026-12-19: was 8) or when something that matters far away changes (car, death, stars, seat, away).
const fastSt = { cell: null, last: null, at: 0 };
let slowAt = 0, slowLast = null;
function syncState(s, fastArr) {
  const n = performance.now() / 1000;
  if (!slowLast || n - slowAt > 12 || [5, 7, 20, 23].some((i) => s[i] !== slowLast[i]) || (s[6] <= 0) !== (slowLast[6] <= 0)) { slowAt = n; slowLast = s; sendState(s); }
  if (!crowd) { if (fastSt.cell) { dropFast(fastSt.cell); fastSt.cell = null; fastSt.last = null; } return; }
  const cell = stickyCell(fastSt.cell, s[0], s[2]);
  if (cell !== fastSt.cell || !fastSt.last) {
    if (fastSt.cell && fastSt.cell !== cell) dropFast(fastSt.cell);
    fastSt.cell = cell; writeFast(cell, fastArr, true); fastSt.last = fastArr; fastSt.at = n;
    return;
  }
  const d = playerDelta(fastSt, fastArr, n, !!me.veh);
  if (d) { writeFast(cell, d, false); fastSt.last = fastArr; fastSt.at = n; }
}
// siren, brake/reverse lights, open door, flat tyres and smashed lamps, packed for the network
function vehBits(v) {
  const mine = v === me.veh, fwd = keys.has('KeyS') || keys.has('ArrowDown');
  const braking = mine ? (fwd && v.speed > 0.5) || keys.has('Space') : false, reversing = mine && v.speed < -0.4;
  return (v.sirenOn ? 1 : 0) | (braking ? 2 : 0) | (reversing ? 4 : 0) | (v.doorOpen ? 8 : 0) | (v.flat ? 16 : 0) | (v.brokenHead ? 32 : 0) | (v.brokenTail ? 64 : 0) | (mine && v.T.ebike && (keys.has('KeyW') || keys.has('ArrowUp')) ? 128 : 0) | cj.bits(v) | mil.bits(v) | trailer.bits(v) | driveBits(v); // 128: pedalling; 256 up: carjack.js; 1 << 18 up: military.js; 1 << 24 up: driveBits
}
// how it's being driven, for the other screens (2026-12-08): the gear (bits 24-26, 7 = reverse: their engine note
// shifts with it), sliding or spinning its wheels (27: skid marks and smoke there too), and a bike's wheelie (28-30)
function driveBits(v) {
  if (v.T.plane || v.T.heli || v.T.tank || v.T.boat || !v.driver) return 0;
  const g = v.gearN === -1 ? 7 : Math.max(0, Math.min(6, v.gearN || 0)), slide = (v.slip || 0) > 5 || v.burnout || (v.spin || 0) > 0.5;
  return (g << 24) | (slide ? 1 << 27 : 0) | (v.T.bike ? Math.max(0, Math.min(7, Math.round((v.wh || 0) / 0.2))) << 28 : 0);
}
function applyDriveBits(v, l) { const g = (l >> 24) & 7; v.netGear = g === 7 ? -1 : g; v.netSlide = !!(l & (1 << 27)); v.netWh = ((l >> 28) & 7) * 0.2; }
function resetVehicle(v) {
  if (me.veh === v) return;
  if (v.fst?.cell && (v.localSim || v.driver === net.uid || !v.driver)) dropVehFast(v.fst.cell, v.id);
  v.fst = null;
  fx.stopFire(v.fire); v.fire = null;
  scene.remove(v.mesh); freeCarMesh(v.mesh);
  const i = vehicles.indexOf(v); if (i >= 0) vehicles.splice(i, 1);
  vehById.delete(v.id);
  if (v.spotKey) usedSpots.delete(v.spotKey);
}
const V_COUNT = TYPES.length;
// Vehicles this player spawns get ids nobody else uses (a<uid>_<tag><n>); landmark ones are shared.
let idN = 0;
// The session part (seconds since 2026, base 36) keeps a reload from reusing an id whose record is still in the
// database: the others would update that old car (its old type and looks) instead of making the new one.
const idSess = Math.max(0, Math.floor((Date.now() - 1767225600000) / 1000)).toString(36);
const newId = (tag = '') => `a${(net.uid || 'me').replace(/[^A-Za-z0-9]/g, '').slice(0, 28)}_${tag}${idSess}${idN++}`;
// ---------- parked cars on real curbs and lots around you ----------
const usedSpots = new Set(), takenSpots = new Set();
let parkT = 0;
const spotHash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function manageParked(dt, x, z, force) {
  parkT -= dt; if (parkT > 0 && !force) return; parkT = 2.5;
  // planes parked at the airport / farm strips once their ground is loaded (free to take: no stars for flying)
  for (const s of planeSpots(x, z)) if (!vehById.has(s.id) && !farVeh.has(s.id)) { const v = makeVehicle(s.id, s.kind === 'duster' ? V.DUSTER : V.PLANE, s.color, s); v.keep = true; v.stolenOnce = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); }
  // the fighter jets, tanks, humvees, trucks and helicopters at Rock Island Arsenal (military.js): taking one is a crime (finishEnter)
  for (const s of mil.militarySpots(x, z)) if (!vehById.has(s.id) && !farVeh.has(s.id)) { const v = makeVehicle(s.id, MIL_KIND[s.kind], s.kind === 'jet' ? 0x8a939c : s.kind === 'tank' ? 0x5b6239 : 0x4b5320, s); v.keep = true; v.stolenOnce = true; v.milBase = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); }
  // tractors, combines and semis with their trailers in farmyards (farms.js): the same machine in the same yard on every game
  for (const s of farms.farmSpots(x, z)) {
    if (s.tr) trailer.park(s.tr.id, s.tr.x, s.tr.z, s.tr.h);
    if (vehById.has(s.id) || farVeh.has(s.id) || takenSpots.has(s.id) || Math.hypot(s.x - x, s.z - z) < 60 || !spotClear(vehicles, s.x, s.z, s.h, s.ti, { margin: 0.5 })) continue;
    const v = makeVehicle(s.id, s.ti, s.color, s); v.farm = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v);
  }
  const R = activeQuality === 'low' ? 170 : 240, want = activeQuality === 'low' ? 18 : activeQuality === 'medium' ? 32 : 44;
  for (const v of [...vehicles]) {
    if (v === me.veh || v.driver || v.localSim || v.keep || v.remote || (v.mode === 'free' && v.netRec)) continue; // (shared ones: applyNetSnapshots keeps their record when they go)
    const d = Math.hypot(v.x - x, v.z - z);
    if ((v.mode === 'parked' && !v.stolenOnce && d > R + 120) || (v.mode === 'free' && d > 480)) resetVehicle(v);
  }
  let have = vehicles.filter((v) => v.mode === 'parked' && Math.hypot(v.x - x, v.z - z) < R).length;
  if (have >= want) return;
  const cand = [];
  for (const t of W.tiles.values()) {
    if (Math.abs(t.ox + 100 - x) > R + 100 || Math.abs(t.oz + 100 - z) > R + 100) continue;
    for (let i = 0; i < t.k.length; i += 4) {
      const key = t.key + ':' + i; if (usedSpots.has(key)) continue;
      const px = t.k[i] + t.ox, pz = t.k[i + 1] + t.oz, d = Math.hypot(px - x, pz - z);
      if (spotHash(t.tx * 31 + i, t.tz) > 0.42 * density(px, pz)) continue; // (fewer out in the country: density.js)
      if (d > R || (!force && d < 70)) continue; // new cars appear out of sight
      if (property.blocksSpot(px, pz)) continue; // (a garage spot or a door stays clear)
      cand.push({ key, x: px, z: pz, curb: !t.k[i + 3], h: t.k[i + 2] + (spotHash(i, t.tx) < 0.5 ? 0 : Math.PI), d });
    }
  }
  cand.sort((a, b) => a.d - b.d);
  let made = 0;
  for (const c of cand) {
    if (have >= want) break;
    if (!force && made >= 3) { parkT = 0.3; break; } // a few at a time (a car is 1-2 ms to build): no 40-80 ms burst when driving fast
    if (vehicles.some((v) => Math.abs(v.x - c.x) < 5 && Math.abs(v.z - c.z) < 5)) continue;
    // the id and the car come from the spot alone, so every player who has this spot filled has the same car there
    // (take it and it leaves the kerb on their screens too; a spot whose car went off with someone stays empty)
    const id = 'k' + c.key.replace(':', '_');
    if (vehById.has(id) || farVeh.has(id) || takenSpots.has(id)) { usedSpots.add(c.key); continue; }
    let j = 0;
    const v = makeParked(id, c, () => spotHash(c.x + j * 7.31, c.z + j++ * 3.17), (ti) => spotClear(vehicles, c.x, c.z, c.h, ti, { margin: 0.25 }));
    if (!v) continue; // (a car of that size wouldn't fit: the spot stays empty for now)
    v.spotKey = c.key; usedSpots.add(c.key);
    if (c.curb) kerbGap(v);
    scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); have++; made++;
  }
}
// A kerbside car sits with its side a hand's width off the kerb, whatever its width (the spots are baked 1.15 m in
// from the road edge, which put wide cars' wheels on the kerb and grass). Same road data everywhere, so same spot.
function kerbGap(v) {
  const q = W.nearestEdge(v.x, v.z, 12); if (!q) return;
  const d = Math.hypot(v.x - q.x, v.z - q.z); if (d < 0.5) return;
  const want = q.e.width / 2 - ((v.T.wid || 1.9) / 2 + 0.35);
  if (want < 0.5 || d <= want) return;
  const k = want / d, x = q.x + (v.x - q.x) * k, z = q.z + (v.z - q.z) * k;
  v.x = v.home.x = x; v.z = v.home.z = z; v.y = W.groundHeight(x, z); v.mesh.position.set(x, v.y, z);
}
function freeTraffic(v, noFlee, keepDriver) {
  if (v.mode !== 'traffic') return;
  v.mode = 'free'; v.driver = ''; v.localSim = true; v.amb = null; // (someone else's traffic car: ours to simulate now, shared as a vehicle)
  // keepDriver = crash impact: the driver reacts a beat after the car comes to rest (see driverReacts)
  if (keepDriver) {
    const imp = keepDriver, r = Math.random();
    v.npcDriver = true; v.npcOutT = 0.6 + Math.random() * 0.9;
    if (imp >= 13 && Math.random() < (imp > 22 ? 0.85 : 0.55)) { // knocked out cold, hazards on; a third come to and stagger out
      v.npcReact = 'ko'; v.ko = true; v.npcOutT = Math.random() < 0.35 ? 8 + Math.random() * 12 : 0; v.alarmUntil = performance.now() / 1000 + 90;
    } else v.npcReact = r < 0.25 + Math.min(0.2, (imp - 4) * 0.02) ? 'angry' : r < 0.55 ? 'flee' : imp < 13 && r < 0.78 ? 'drive' : 'stay';
    // a rider can't sit tight on a knocked bike or quad: they come off (a hard hit leaves them down a while), then run or fight
    if (v.T.bike || v.T.open) { v.npcOutT = 0.25; if (v.npcReact !== 'angry') v.npcReact = imp >= 13 ? 'ko' : 'flee'; }
  }
  else if (!noFlee) spawnFleeing(v.x + Math.cos(v.h) * 1.6, v.z - Math.sin(v.h) * 1.6, v.h + Math.PI / 2);
  writeVeh(v, true);
}
const DRIVER_YELLS = ['Learn to drive!', 'Are you blind?!', 'Hey! My car!', 'Watch it, pal!', 'Seriously?!'];
function honkYell(v) { fx.soundHorn(0, v.x, v.z, !!(v.T.truck || v.T.bus), fx.hornPitch(v)); if (Math.random() < 0.5) say(v.yeller || (v.yeller = { ch: { g: v.mesh } }), DRIVER_YELLS[Math.floor(Math.random() * DRIVER_YELLS.length)]); }
// A driver whose car got hit decides what to do: floor it back into traffic, sit and yell, or get out
// (angry ones come at you, the rest run; a knocked-out driver who comes to stumbles out and falls).
function driverReacts(v) {
  const k = v.npcReact, lx = Math.cos(v.h), lz = -Math.sin(v.h);
  if (k === 'drive' && v.hp > 0 && !v.T.bike && !v.T.open && joinTraffic(v)) { v.ag.panicT = 5 + Math.random() * 4; honkYell(v); writeVeh(v, true); return; }
  if ((k === 'drive' || k === 'stay') && !v.T.bike && !v.T.open) { honkYell(v); return; }
  v.npcDriver = false; v.doorOpen = 1; v.doorCloseAt = performance.now() + 1200;
  const n = emptyCar(v);
  spawnFleeing(v.x + lx * 1.7, v.z + lz * 1.7, v.h + Math.PI / 2, k === 'ko' ? (v.T.bike || v.T.open ? 4 : 1.6) : 0, k === 'angry');
  for (let i = 1; i < n; i++) spawnFleeing(v.x - lx * 1.6 + Math.sin(v.h) * (i - 1.5), v.z - lz * 1.6 + Math.cos(v.h) * (i - 1.5), v.h - Math.PI / 2, 0);
}
// by: who did it (a player's uid; a vehHit names its sender), for the kill when it blows up
// crash: a collision (not a weapon): a bike or quad can be wrecked by it but doesn't catch fire
const CAR_TOUGH = 0.8, CRASH_SOFT = 0.75;
function damageVehicle(v, dmg, hit, by = net.uid, crash = false) {
  if (v.exploded || dmg <= 0) return;
  if (v.driver && v.driver !== net.uid) { // their car: they apply it (bullets add up and go as one event, queueHit)
    if (hit) sendEvent('vehHit', { id: v.id, dmg: r1(dmg), px: r1(hit.cp[0]), pz: r1(hit.cp[1]), imp: r1(hit.imp), ...(v.driver ? { to: v.driver } : {}) }); // (to: net.js sends it to the driver alone)
    else queueHit(vehQ, v.id, dmg, false);
    return;
  }
  if (v.mode === 'traffic') freeTraffic(v);
  v.mode = 'free';
  if (hit) damageZone(v, hit.cp[0], hit.cp[1], hit.imp);
  dmg *= armorMul(v); // Arnett Auto armor (v.mods.armor)
  // tougher cars (Dain, 2026-12-14: "cars are way more fragile than they should be and just total"): road vehicles take
  // a fifth less from everything and, on top, a quarter less from crashes (a sedan into a wall at 20 m/s ≈ 22 HP, was 36;
  // wrecked from about 37 m/s, was 27). Planes, helicopters and the military hardware are left as they were.
  if (!v.T.plane && !v.T.heli && !v.T.mil) dmg *= CAR_TOUGH * (crash ? CRASH_SOFT : 1);
  v.hp = Math.max(crash && (v.T.bike || v.T.open) ? Math.min(v.hp, -v.T.hp * 0.3) : -v.T.hp, v.hp - dmg);
  if (by) v.hitBy = by;
  if (v.T.heli) { if (heliDamaged(v)) return; }
  else if (v.T.plane && (v.hp <= -v.T.hp * 0.4 || (v.hp <= 0 && !(v.air > 0)))) { explodeVehicle(v); return; } // a plane shot to pieces, or wrecked on the ground
  else if (v.T.tank && v.hp <= 0) { explodeVehicle(v); return; } // the ammunition goes up
  // at 0 the engine dies; it only catches fire if you keep wrecking it
  else if (v.hp <= -v.T.hp * 0.4 && !v.burnAt) { v.burnAt = net.now(); v.burnBy = v.hitBy || net.uid; }
  writeVeh(v, true);
}
// A helicopter we simulate took damage. Shot to pieces (or killed sitting on the ground): it blows up. At 0 in the air
// the engine and tail rotor are gone: it spins down (vehicles.js stepHeli) and blows up where it hits (heliCrash).
// Returns true when it blew up.
function heliDamaged(v) {
  const onGround = !(v.air > 0) || (v.alt ?? 0) < 1;
  if (v.hp <= -v.T.hp * 0.4 || (v.hp <= 0 && onGround)) { explodeVehicle(v); return true; }
  if (v.hp <= 0 && v !== me.veh) v.localSim = true; // nobody flying it: we run the fall
  return false;
}
// After a step of a helicopter we simulate: going down (no engine, or no pilot) and it hit the ground or a wall.
function heliCrash(v, imp) {
  if (v.exploded || !(v.hp <= 0 || v.crash)) return false;
  if (!(v.landed > 0 || imp > 2 || !(v.air > 0))) return false; // (touched down, or into a wall)
  explodeVehicle(v);
  return true;
}
// A plane (or the jet) we simulate: a hard hit (a building, the ground nose-first or wheels-up, another vehicle, the
// river too fast) blows it up, and so does any touchdown once it's been shot to pieces. imp: the crash speed (m/s).
function planeCrash(v, imp) {
  if (v.exploded) return false;
  const hard = imp > (v.T.jet ? 16 : 14), dead = v.hp <= 0 && (v.landed > 0 || imp > 2 || v.sinkT > 0);
  if (!hard && !dead) return false;
  explodeVehicle(v, 2);
  if (v === me.veh && !me.seat) market.event('plane'); // QuadJet Airways takes the hit (src/market.js)
  return true;
}
// A tank shell or a missile went straight into a vehicle or a police unit (on top of the blast): cars go up at once.
function directHit(hit, dmg) {
  if (hit.kind === 'veh') {
    const v = hit.ref;
    damageVehicle(v, dmg * (v.T.heli || v.T.plane ? 1.5 : 1));
    if (!v.T.mil && !v.exploded && v.hp <= 0 && !(v.driver && v.driver !== net.uid)) explodeVehicle(v);
  } else if (hit.kind === 'cop') damageCopUnit(hit.ref, dmg);
}
// The tank pushing into a car: its roof caves in and it's wrecked in a few seconds (damage sent 4 times a second)
function tankCrush(v, o, cp, dt) {
  if (!o.T || o.T.mil || o.mode === 'cop' || o.exploded) return;
  if (((o.x - v.x) * Math.sin(v.h) + (o.z - v.z) * Math.cos(v.h)) * (v.speed || 0) <= 0) return; // (driving into it, not away)
  const k = Math.abs(v.speed || 0);
  if (!o.driver || o.driver === net.uid) damageZone(o, cp[0], cp[1], 5 + k, o.T.hgt);
  o.crushDmg = (o.crushDmg || 0) + 40 * dt * (1 + k / 4);
  if (performance.now() - (o.crushAt || 0) > 250) {
    o.crushAt = performance.now();
    fx.soundCrunch(0.5 + Math.min(1, k / 8), distCam(o.x, o.z), o.x, o.z); fx.glass(o.x, o.y + o.T.hgt, o.z, 4);
    damageVehicle(o, o.crushDmg); o.crushDmg = 0;
  }
}
// Bullet damage to things other players run (a cop unit the group host runs, a car someone else drives) adds up
// here and goes out as one event per target every 0.25 s, not one per bullet.
const copQ = new Map(), vehQ = new Map();
let hitQT = 0;
function queueHit(Q, id, dmg, pk) { const q = Q.get(id); if (q) { q.dmg += dmg; q.pk = q.pk || pk; } else Q.set(id, { dmg, pk }); }
function flushHits(dt) {
  if ((hitQT -= dt) > 0 || (!copQ.size && !vehQ.size)) return;
  hitQT = 0.25;
  for (const [id, q] of copQ) sendEvent('copHit', q.pk ? { id, dmg: r1(q.dmg), pk: 1 } : { id, dmg: r1(q.dmg) });
  for (const [id, q] of vehQ) { const d = vehById.get(id)?.driver; sendEvent('vehHit', d ? { id, dmg: r1(q.dmg), to: d } : { id, dmg: r1(q.dmg) }); }
  copQ.clear(); vehQ.clear();
}
let lastIncident = 0;
function crashFx(v, hit) {
  const [px, pz] = hit.cp, d = distCam(px, pz);
  if (hit.imp > 4) { fx.sparks(px, v.y + 0.6, pz, Math.min(24, Math.round(hit.imp * 1.2)), hit.nx, hit.nz); fx.soundCrunch(hit.imp / 18, d, px, pz); }
  else if (hit.imp > 0.6) { fx.sparks(px, v.y + 0.5, pz, 2, hit.nx, hit.nz); fx.soundScrape(d); }
  if (hit.imp > 15) fx.glass(px, v.y + 1, pz, 8);
  if (hit.imp > 12 && (!lastIncident || performance.now() - lastIncident > 8000)) { lastIncident = performance.now(); incident(px, pz, 'crash'); }
  if (v === me.veh && hit.imp > 8) shake = Math.max(shake, Math.min(1, hit.imp / 30));
}
// Hand out impulses that couldn't be applied here (other players' cars, host-run cops).
function flushBump(o) {
  const b = o.pending;
  if (!b) return;
  o.pending = null;
  if (o === me.veh && !me.seat) { applyBump(o, b); return; }
  // (to: the one game that applies it, so net.js sends it to that player alone: a car leaning on another sends one
  // every frame of contact, which went to everyone in the world)
  if (o.mode === 'cop') { if (isHost) applyBump(o, b); else sendEvent('bump', { id: o.id, jx: r2(b.jx), jz: r2(b.jz), jw: r2(b.jw), to: hostUid() }); return; }
  if (o.driver && o.driver !== net.uid) sendEvent('bump', { id: o.id, jx: r2(b.jx), jz: r2(b.jz), jw: r2(b.jw), to: o.driver });
  else { applyBump(o, b); o.localSim = true; }
}
// pilot: a round through a police helicopter's windscreen killed the pilot (it goes down whatever its health)
// p: where a bullet struck an officer on foot (blood there, the flinch from that height); head: a headshot (hit marker)
function damageCopUnit(u, dmg, crimeType = 'hitcop', pilot = false, p = null, head = false) {
  if (u.kind === 2) { const dx = u.x - me.x, dz = u.z - me.z, l = Math.hypot(dx, dz) || 1; u.hitDir = { x: dx / l, z: dz / l }; combat.react(u.ch, u.h || 0, dx / l, dz / l, p ? p.y - (u.y || 0) : 1.2, Math.min(1, dmg / 30)); }
  const hp = u.kind < 2 ? u.v.hp : u.hp, wasDown = u.kind === 3 && (u.dead || u.predDown);
  let killed;
  if (isHost) killed = police.damageCop(u.id, dmg, pilot);
  else { // the host runs it: send the damage, and judge the kill from what we've seen plus our own hits since
    queueHit(copQ, u.id, dmg, pilot);
    const cur = Math.min(u.predHp ?? Infinity, hp);
    u.predHp = cur - dmg;
    killed = !u.predDown && !wasDown && cur > 0 && (cur - dmg <= 0 || (u.kind === 3 && pilot));
    if (killed) u.predDown = true;
  }
  report(killed ? (u.kind === 3 ? 'killheli' : 'killcop') : crimeType, u.kind < 2 ? u.v.x : u.x, u.kind < 2 ? u.v.z : u.z);
  if (killed && u.kind === 2) dropCash(u.x, u.z, 60);
  if (killed && u.kind < 2) { eco.copCars++; checkCountGoals(); }
  if (killed && u.kind === 3) { u.predDown = true; goalDone('heli'); heliDownFeed(pilot ? 'shot the pilot of a police helicopter' : 'shot down a police helicopter'); }
  if (u.kind === 2) { const dx = u.x - me.x, dz = u.z - me.z, l = Math.hypot(dx, dz) || 1; fx.blood(p ? p.x : u.x, p ? p.y : (u.y || 0) + 1.2, p ? p.z : u.z, dx / l, dz / l, 8); }
  if (u.kind === 3) fx.soundHitMark(killed);
  ui.hitMarker(killed, head);
}
// the kill feed, here and on everyone's screen
function heliDownFeed(what) { const text = `${me.name} ${what}`; ui.addFeed(text); sendEvent('kill', { text }); }
// size: how big the blast is (1 a car; 2 a crashing plane, the jet or the tank, which burn on as wrecks)
function explodeVehicle(v, size = 1) {
  v.exploded = true; v.hp = 0; v.burnAt = v.burnAt || net.now(); // (the wreck stays a minute)
  if (v.T.heli || v.T.plane || v.T.tank) v.burnBy = v.burnBy || v.hitBy || '';
  else if (!v.burnBy && v.hitBy && v.hitBy !== 'police') v.burnBy = v.hitBy; // (blown up outright: who did it rides in the record, for the owner's deductible)
  if (v.T.plane && v.sinkT > 0) v.localSim = true; // (a wreck in the river goes on sinking)
  writeVeh(v, true);
  boom(v.x, v.y + 0.5, v.z, nameOf(v.burnBy), v.burnBy || '', v.T.mil || v.T.plane ? Math.max(size, 2) : size);
}
function boom(x, y, z, by, bu, size = 1) {
  explode(x, y, z, by, bu, true, size);
  if (bu === net.uid) for (const r of remotes.values()) if (bounty.on(r.uid) && Math.hypot(r.x - x, r.z - z) < 12 + 8 * Math.sqrt(size)) stampBk(r.uid); // (a contract kill by a blast: see net.js stampBk)
  if (bu === net.uid && [...remotes.values()].some((r) => !r.dead && !r.passive && Math.hypot(r.x - x, (r.y || 0) + 1 - y, r.z - z) < 7.5 * Math.sqrt(size))) passive.attacked(); // (a blast on a player is an attack: passive.js)
  sendEvent('boom', size !== 1 ? { x: r1(x), y: r1(y), z: r1(z), by, bu, s: r1(size) } : { x: r1(x), y: r1(y), z: r1(z), by, bu }); // (s under 1: an explosive round's small blast, Phase 10)
}
// size: a bigger blast reaches further (radius 7.5 m x sqrt(size)) and looks it (fx.explosion)
// A blast's share for a vehicle: a helicopter x3 (a rocket brings it down), the tank x1.6 (6000 hp: about 25 rockets, eight or
// nine shells or missiles); a car pushed well past wrecked goes up at once, like a direct hit (its crew too).
function blastVehicle(v, dmg, by) {
  damageVehicle(v, dmg * (v.T.heli ? 3 : v.T.tank ? 1.6 : 1), null, by);
  if (!v.T.mil && !v.T.heli && !v.T.plane && !v.exploded && v.hp <= -v.T.hp * 0.8 && !(v.driver && v.driver !== net.uid)) explodeVehicle(v);
}
function explode(x, y, z, by, bu, origin, size = 1) {
  fx.explosion(x, y, z, size);
  const dc = distCam(x, z);
  fx.soundBoom(dc, x, z);
  shake = Math.max(shake, 1.2 * Math.sqrt(size) * (1 - dc / (60 * Math.sqrt(size))));
  const R = 7.5 * Math.sqrt(size), dk = size < 1 ? Math.max(0.1, size) : 1; // (dk: an explosive round's small blast hurts that much less, Phase 10)
  egg.blast(x, y, z, R);
  if (!STORY) { rob.blast(x, y, z, R); robt.blast(x, y, z, R); } // (a safe, the jewellery cases, cameras, the armored truck's doors)
  // (3D from the body's middle, and a wall or hill in between takes most of it; the shove fades with distance, so
  // only a blast within about 5 m knocks you down)
  const dm = Math.hypot(me.x - x, me.y + 1 - y, me.z - z);
  if (!me.dead && dm < R) {
    const k = 1 - dm / R, sh = blastShade(x, y, z, me.x, me.y + 1.2, me.z), dh = Math.hypot(me.x - x, me.z - z) || 1;
    hurtKind = 'blast'; damageMe(blastHurt(dm, R, size) * dk * sh * blastThroughVeh(), by, bu, dk < 1 ? null : { x: ((me.x - x) / dh) * 16 * k * sh, y: (3 + 6 * k) * sh, z: ((me.z - z) / dh) * 16 * k * sh });
  }
  if (me.veh && !me.seat && !pvpOff(bu)) { const dv = Math.hypot(me.veh.x - x, me.veh.y + 1 - y, me.veh.z - z); if (dv < R) blastVehicle(me.veh, 150 * dk * (1 - dv / R), bu || ''); }
  scare(x, z, 45, 'explosion'); startle(x, z, 60); scareTraffic(x, z, 90); blastProps(x, y, z, R + 1.5, !origin);
  if (origin) {
    for (const w of walkers) {
      if (w.dead) continue;
      const d = Math.hypot(w.x - x, (w.y || 0) + 1 - y, w.z - z); if (d >= R) continue;
      const sh = blastShade(x, y, z, w.x, (w.y || 0) + 1.2, w.z), dh = Math.hypot(w.x - x, w.z - z) || 1;
      hurtWalker(w, 200 * dk * sh, (w.x - x) / dh, (w.z - z) / dh, null, (16 * (1 - d / R) + 6) * sh * (dk < 1 ? 0.4 : 1));
    }
    for (const v of vehicles) {
      if (v === me.veh || v.exploded || (v.driver && v.driver !== net.uid)) continue;
      const d = Math.hypot(v.x - x, v.y + 1 - y, v.z - z); // (a helicopter overhead is out of reach of a blast on the street)
      if (d < R) blastVehicle(v, 150 * dk * (1 - d / R)); // a rocket brings a helicopter down
    }
    if ([...police.cops.values()].some((u) => copDist(u, x, y, z) < R)) report('hitcop', x, z);
    // a police helicopter caught in our blast: the host takes the damage (from the boom event), we take the credit
    for (const u of police.cops.values()) {
      if (u.kind !== 3 || u.dead || u.predDown) continue;
      const d = copDist(u, x, y, z);
      if (d < R && u.hp - 450 * dk * (1 - d / R) <= 0) { u.predDown = true; report('killheli', x, z); goalDone('heli'); heliDownFeed('blew up a police helicopter'); ui.hitMarker(true); }
    }
  }
  if (isHost) for (const u of police.cops.values()) { const d = copDist(u, x, y, z); if (d < R) police.damageCop(u.id, 150 * dk * (1 - d / R) * (u.kind === 3 ? 3 : 1)); }
}
// A blast's damage to the player, before damageMe's x0.38 (review CMB-02, Phase 4): within BLAST_CORE m (x sqrt(size)) of
// the body's middle it kills a full-health player without armour (290 x 0.38 = 110: a rocket in the chest, a grenade or
// sticky at their feet, a tank shell), then falls off with the square of the distance to nothing at the edge: about 84
// at 2 m, 56 at 3 m, 34 at 4 m, 17 at 5 m (size 1). It was 140 x (1 - d / R): 53 at most, so no explosive could kill.
const BLAST_HURT = 290, BLAST_CORE = 1.2;
function blastHurt(dm, R, size = 1) {
  const c = BLAST_CORE * Math.sqrt(size);
  if (dm <= c) return BLAST_HURT;
  const k = Math.max(0, (R - dm) / (R - c));
  return BLAST_HURT * k * k;
}
// How much of a blast reaches a point: all of it in the open, 15% round a wall or a hill (looked at from the blast and
// from 0.6 m towards the point, so a blast set off against a wall's face still reaches the near side)
function blastShade(x, y, z, px, py, pz) {
  if (py < W.groundHeight(px, pz) - 20) return 1; // (a room built under the street: the map's walls and hills aren't there)
  if (W.lineOfSight(x, y + 0.4, z, px, py, pz)) return 1;
  const l = Math.hypot(px - x, py - y, pz - z) || 1, f = Math.min(0.6, l * 0.5) / l;
  return W.lineOfSight(x + (px - x) * f, y + 0.4 + (py - y - 0.4) * f, z + (pz - z) * f, px, py, pz) ? 1 : 0.15;
}
function copDist(u, x, y, z) { if (u.kind === 4) return 1e9; const P = police.posOf(u); return Math.hypot(P.x - x, (u.kind < 2 ? u.v.y : u.y || 0) - y, P.z - z); }
// force: how hard the hit shoves them (bullets ~3, bat 7, cars and explosions much more)
// from: another player's uid when the hit came over the network (pedHit): they get the kill, and the person goes after them
// Someone in a shop room (interiors.js: the clerk, a bartender, a dealer, a customer) shot: they flinch and plead, or go
// down and stay there (no ragdoll: the room is a turned group, often underground). Killing one is a kill like on the
// street; a dead clerk ends the hold-up and the counter. true = killed.
const SHOT_PLEAS = ['Ahh!', "Don't shoot!", 'Please, no!', "I'm hit!"];
function hurtShopper(p, dmg, dx, dz, hp) {
  const R = interior.room;
  if (p.dead || !R) return false;
  p.hp = (p.hp ?? 100) - dmg;
  fx.blood(hp.x, hp.y, hp.z, dx, dz, 10);
  if (p.hp > 0) {
    combat.react(p.ch, Math.atan2(R.sn, R.cs) + p.h, dx, dz, hp.y - (p.y || 0), 0.6); // (p.h is in the room's frame)
    say(p, SHOT_PLEAS[Math.floor(Math.random() * SHOT_PLEAS.length)]);
    return false;
  }
  p.dead = { t: net.now() };
  if (p === R.clerk) { R.held = false; R.eRob = false; R.clerkAct = null; R.store.progress = 0; }
  report('kill', p.x, p.z);
  setTimeout(() => fx.mark('splat', { x: p.x, y: (p.y || 0) + 0.03, z: p.z }, { x: 0, y: 1, z: 0 }, 1.3), 900);
  return true;
}
function hurtWalker(w, dmg, dx, dz, p, force = 3, byNpc = false, from = null) {
  if (w.dead) return;
  w.hp -= dmg;
  const hp = p || { x: w.x, y: (w.y || 0) + 1.2, z: w.z };
  fx.blood(hp.x, hp.y, hp.z, dx, dz, 10);
  const vel = { x: dx * force, y: 1.2 + force * 0.25, z: dz * force };
  if (w.mode === 'net') { // someone another player simulates (ambnet.js): they run the reaction; we show the hit now
    amb.hitMirror(w, dmg, dx, dz, force, hp.y - (w.y || 0));
    if (w.hp <= 0 && !w.predDead) {
      w.predDead = true; w.dead = { x: r1(w.x), z: r1(w.z), h: r2(w.h), t: net.now() };
      ragdoll(w.ch, vel, { dead: true }); w.ragAt = performance.now();
      if (!byNpc) lstats.add('nk');
      if (!byNpc && !w.fair) report('kill', w.x, w.z); // (fair: the crook in a co-op job, jobnet.js)
      if (Math.random() < 0.75) dropCash(w.x, w.z, 5 + Math.floor(Math.random() * 40));
      return true;
    }
    if (force >= 6 && !w.ch.rag) { ragdoll(w.ch, vel, { getUp: 1e9 }); w.ragAt = performance.now(); }
    else combat.react(w.ch, w.h, dx, dz, hp.y - (w.y || 0), Math.min(1, force / 6));
    return false;
  }
  if (!byNpc) w.foeUid = from && from !== net.uid ? from : null;
  if (w.hp > 0) {
    if (force >= 6) knock(w, vel, false);
    else hitReact(w, dx, dz, hp.y - (w.y || 0), force, dmg, byNpc); // (npc.js: the flinch, stagger, knockdown and how they react)
  }
  else knock(w, vel, true);
  if (w.hp <= 0) {
    w.dead = { x: r1(w.x), z: r1(w.z), h: r2(w.h), t: net.now() };
    if (force >= 6 || byNpc) setTimeout(() => incident(w.x, w.z, 'down'), 1500);
    setTimeout(() => { const p = w.ch.rag ? ragPos(w.ch) : w; fx.bloodPool(p.x, p.z, 1.4); }, 1300); // pool forms where the body comes to rest
    if (!byNpc) lstats.add('nk');
    if (!byNpc && !w.foeUid && !w.fair) { report('kill', w.x, w.z); if (Math.random() < 0.75) dropCash(w.x, w.z, 5 + Math.floor(Math.random() * 40)); }
    reportDown(w);
    return true;
  }
  return false;
}
// imp (optional): a push like {x, y, z}; big pushes knock you over
// A bullet from (sx, sy, sz) at you in cover hits the cover instead: sparks or dust where it struck. true = you're safe.
function coverSaves(sx, sy, sz) {
  const p = !me.veh && cover.blocks(me, sx, sy, sz);
  if (!p) return false;
  fx.impact(p, { x: p.nx, y: 0, z: p.nz }, p.metal ? 'metal' : 'wall');
  if (p.metal) fx.sparks(p.x, p.y, p.z, 4, p.nx, p.nz);
  return true;
}
// a shot from another player or the police host: blocked by the cover you're behind?
// A player's gun hit that says where it struck (hy, from 2026-12-07) was judged on their screen against the body as
// they saw it (bones), so it stands: second-guessing it here made hits with blood and a hit marker do nothing.
// m: a punch or swing (never stopped by cover).
function shotBlocked(e) {
  if (e.m || (e.g && e.hy !== undefined)) return false;
  if (e.sx !== undefined) return coverSaves(+e.sx, +e.sy, +e.sz);
  const r = e.g && remotes.get(e.from);
  return !!r && coverSaves(r.x, r.y + 1.4, r.z);
}
// Health comes back on its own (Dain, 2026-12-04): REGEN.delay s after the last damage of any kind, REGEN.rate HP a
// second up to REGEN.cap (100 = all the way). Not while dead, knocked down, underwater out of breath or burning
// (those hurt you, which restarts the wait anyway). Armor never comes back by itself.
const REGEN = { delay: 5.5, rate: 5, cap: 100 };
let sinceHurt = 0;
// Combat log (Dain, 2026-12-17): hurt by another player, you're in combat for 20 s since the last hit; leaving the game
// in that time (closing the tab, Leave Online, a reload) costs 25% of your cash and 25% of your bank. The fine is taken
// as the page goes; a flag in this browser (tat-combat) catches a page that never got to run that (a killed tab, a
// crash) and fines it on the next start. Dying ends the fight; an admin's kick or ban isn't your doing (noFine).
const COMBAT_MS = 20000, COMBAT_FINE = 0.25, CL_KEY = 'tat-combat', CL_FINED = 'tat-combat-fined';
let combatUntil = 0, noFine = false;
const inCombat = () => !STORY && net.online && playing && !me.dead && Date.now() < combatUntil;
function markCombat() {
  combatUntil = Date.now() + COMBAT_MS;
  try { localStorage.setItem(CL_KEY, String(combatUntil)); } catch { /* private mode */ }
}
function endCombat() { combatUntil = 0; try { localStorage.removeItem(CL_KEY); } catch { /* private mode */ } }
function combatFine(why = 'Left during a fight') {
  // (casino chips count too: review ECO-11)
  const c = Math.floor(Math.max(0, eco.cash) * COMBAT_FINE), b = Math.floor(Math.max(0, eco.bank) * COMBAT_FINE), ch = Math.floor(Math.max(0, eco.chips || 0) * COMBAT_FINE);
  if (c > 0) addCash(-c, why);
  if (b > 0) payFromBank(b, why);
  if (ch > 0) setChips(eco.chips - ch);
  endCombat();
  try { localStorage.setItem(CL_FINED, String(c + b + ch)); } catch { /* private mode */ }
  return c + b + ch;
}
addEventListener('pagehide', () => { if (noFine) endCombat(); else if (inCombat()) { combatFine(); saveNow(); } }, { capture: true }); // (before the saveNow listener)
// The flag holds the fight's end time; tat-alive is stamped every second while the page runs (also when hidden, if
// slower). Only a page that went away before its fight was over is fined on the next start: a tab that was hidden or
// frozen when the 20 s ran out used to keep its flag and be fined on its next start for a fight long finished (review
// ECO-04: -$510,000 after a reload).
const CL_ALIVE = 'tat-alive';
function combatTick() {
  try {
    if (!playing) return; // (a fresh page leaves an old flag for combatStart to judge)
    const f = +localStorage.getItem(CL_KEY) || 0;
    if (f && Date.now() > f) localStorage.removeItem(CL_KEY);
    localStorage.setItem(CL_ALIVE, String(Date.now()));
  } catch { /* private mode */ }
}
function combatStart() { // (from startGame, once the profile is in: a page that closed mid-fight without paying)
  let left = null, fined = 0, alive = 0;
  try { left = localStorage.getItem(CL_KEY); alive = +localStorage.getItem(CL_ALIVE) || 0; fined = +localStorage.getItem(CL_FINED) || 0; localStorage.removeItem(CL_FINED); } catch { /* private mode */ }
  if (left && !(+left > alive)) { endCombat(); left = null; } // (the page was still alive when the fight ended)
  if (left && !STORY && net.online) { fined = combatFine(); saveNow(); try { localStorage.removeItem(CL_FINED); } catch { /* private mode */ } }
  else if (left) endCombat();
  if (fined > 0) setTimeout(() => ui.announce?.('COMBAT LOGGED', `You left during a fight: -$${fined.toLocaleString('en-US')}`, '#e53935'), 4000);
}
function regenHealth(dt) {
  sinceHurt += dt;
  // (none while the police can see you from 2 stars up: a gunfight with them has to be won, not stood out)
  const on = playing && !me.dead && !me.ch.rag && sinceHurt > REGEN.delay && me.hp < REGEN.cap && !(me.swim && swim.breath() <= 0) && !(wanted.stars >= 2 && !wanted.search);
  if (on) me.hp = Math.min(REGEN.cap, me.hp + REGEN.rate * drugs.regenMul() * dt);
  me.regen = on;
}
// ---------- sitting in a vehicle: what gets through to you (2026-12-07) ----------
// Dain: "I shouldnt be getting killed this easily when in a tank or in any vehicle". Every police / townsperson /
// remote gunshot used to go straight into damageMe whether you were on foot or in a car, and a blast hit the crew at
// full strength (a rocket next to a tank took 63 HP off its driver). Now, like GTA V:
// - tank and fighter jet: armoured, small arms only scratch the hull (vehicle hp), blasts never reach the crew; they
//   die when it blows up (updateVehicles);
// - cars, vans, trucks: most rounds stop in the body (the car's hp: the engine dies, then it burns and blows up); one in
//   GLASS goes through a window at the occupant; blasts hurt the car first and the occupant a third as much;
// - helicopters, planes, convertibles: more glass; motorbikes, scooters, e-bikes and boats: you're out in the open.
const exposedIn = (v) => !!(v.T.bike || v.T.boat);
function glassChance(v) {
  const g = v.T.convertible ? 0.45 : v.T.heli || v.T.plane ? 0.35 : 0.2;
  return g * (v.mods?.bp ? 0.25 : 1); // (Arnett Auto bulletproofing)
}
// A gunshot at us (dmg before the player's 0.45) while seated: returns what reaches us; the rest goes into the vehicle.
// bu: who fired (uid, or 'police'), credited if the car burns out.
function shotThroughVeh(dmg, bu) {
  const v = me.veh;
  if (!v || v.exploded || exposedIn(v) || dmg <= 0) return dmg;
  if (v.T.mil) { damageVehicle(v, dmg * 0.45 * (v.T.tank ? 0.01 : v.T.bmul ?? 0.25), null, bu || ''); fx.sparks(v.x, v.y + v.T.hgt * 0.6, v.z, 3); return 0; }
  if (Math.random() < glassChance(v)) return dmg * 0.8; // through a window (the glass takes some of it)
  damageVehicle(v, dmg * 0.3 * (v.mods?.bp ? 0.4 : 1), null, bu || '');
  return 0;
}
// Our round hit a car someone else sits in, at window height: now and then it goes through the glass at them
// (glassChance x 2.5, as the hit is already in the window band: a sedan's window round lands one time in two).
// Returns true when it did (they take it, the car doesn't).
function throughGlass(v, p, w, d) {
  if (v.T.mil || exposedIn(v) || v.exploded || p.y < v.y + v.T.hgt * 0.55) return false;
  const inside = [...remotes.values()].filter((r) => !r.dead && r.vehObj === v && !pvpOff(r.uid));
  if (!inside.length || Math.random() >= Math.min(0.9, glassChance(v) * 2.5)) return false;
  let r = inside[0], bd = 1e9; for (const q of inside) { const dd = Math.hypot(q.x - p.x, q.z - p.z); if (dd < bd) { bd = dd; r = q; } } // whoever sits nearest that window
  sendEvent('hit', { to: r.uid, dmg: r1(w.dmg * 0.8 * combat.PVP_MUL * combat.fallMul(w, Math.hypot(p.x - me.x, p.y - me.y - 1.4, p.z - me.z))), by: me.name, g: 1, wg: 1, hy: 1.3, sx: r1(me.x), sy: r1(me.y + 1.4), sz: r1(me.z) });
  r.myHitAt = performance.now();
  fx.glass(p.x, p.y, p.z, 3); fx.blood(p.x, p.y, p.z, d.x, d.z); fx.soundHitMark(false); ui.hitMarker(false, false);
  return true;
}
// How much of a blast reaches us in our seat (the vehicle takes its own share in explode())
function blastThroughVeh() {
  const v = me.veh;
  if (!v || v.exploded || exposedIn(v)) return 1;
  return v.T.mil ? 0 : v.T.heli || v.T.plane || v.T.convertible ? 0.6 : 0.35;
}
// src (optional): { x, z, hy? } where the blow came from: the red arc round the crosshair points there, and you flinch
// away from it (hy: how high it struck, for a head / gut / leg flinch)
// Casinos are no-kill zones between players (Dain, 2026-12-17): while you're inside one (the Arnett Belle's floor or a
// casino hall: interior kind 'casino') nothing another player does hurts you. Checked on your own screen, where every
// player hit lands, so the shooter's game can't get round it. Police and townspeople still can.
const casinoSafe = (bu) => !!bu && bu !== 'police' && bu !== net.uid && interior.room?.kind === 'casino';
let hurtKind = ''; // what the next damageMe is ('blast' | 'car' | 'fire' | 'melee' | 'gun'; '' anything else): the kill feed's icon
let soakNext = 0.7, incBurn = null; // (Phase 10 ammo: the next hit's armor soak; an incendiary round's burn on us)
function damageMe(dmg, by, bu, imp, src = null) {
  const kind = hurtKind; hurtKind = '';
  if (me.dead || dmg <= 0 || adm.god || me.shield > 0 || casinoSafe(bu) || pvpOff(bu)) return; // (spawn protection: nothing hurts you for 30 s, unless you shoot)
  sinceHurt = 0;
  if (src) ui.hurtFrom(angDiff(camYaw, Math.atan2(src.x - me.x, src.z - me.z)));
  dmg *= 0.38 * drugs.dmgTaken(); // the player is tougher than everyone else (about 2.6x the health, bar still reads 0-100; buffed from 0.45 2026-12-11); high on ice: tougher still
  const sk = soakNext; soakNext = 0.7; // (a hit's ammo: armor piercing gets past most of it, hollow points less: gunmods.armorSoak)
  if (me.armor > 0) { const soak = Math.min(me.armor, dmg * sk); me.armor -= soak; dmg -= soak; }
  me.hp -= dmg; me.lastBy = by; me.lastByUid = bu || ''; me.lastByAt = performance.now(); me.lastKind = kind;
  if (bu && bu !== 'police' && bu !== net.uid && remotes.has(bu)) markCombat(); // another player hurt you: in combat (the combat log)
  me.lastImpulse = imp || null;
  ui.flashHurt();
  fx.blood(me.x, me.y + 1.2, me.z, 0, 0, 6);
  if (me.hp <= 0) { die(); return; }
  if (imp && Math.hypot(imp.x, imp.z) > 5 && !me.veh) knockMe(imp);
  else if (!me.veh) { // flinch (the way a push came from, or away from the shooter, else a random one) and jolt the camera
    let ix = imp ? imp.x : 0, iz = imp ? imp.z : 0;
    if (Math.hypot(ix, iz) <= 0.1 && src) { ix = me.x - src.x; iz = me.z - src.z; }
    const l = Math.hypot(ix, iz), hy = src && src.hy !== undefined && isFinite(+src.hy) ? +src.hy : 1.1 + Math.random() * 0.5;
    combat.react(me.ch, me.h, l > 0.1 ? ix / l : 0, l > 0.1 ? iz / l : 0, hy, Math.min(1, dmg / 12), l > 0.1 ? null : ['gut', 'head', 'side'][Math.floor(Math.random() * 3)]);
  }
  combat.addTrauma(Math.min(0.35, 0.08 + dmg * 0.02));
}
// Knocked off your feet: physics takes over until you get back up.
function knockMe(vel, getUp = 2.2) {
  if (me.veh) return false;
  if (me.sky) endSky();
  if (me.ch.rag) { ragdoll(me.ch, vel); return true; }
  closeWheel(false); cancelEnter();
  return !!ragdoll(me.ch, vel, { getUp, net: true, onUp: (p, h) => { me.x = p.x; me.z = p.z; me.h = h; me.y = underY(p.x, p.z, p.y ?? me.y); me.vy = 0; } }); // (on a roof you get up on the roof)
}
// Dying drops part of the cash you carry (Phase 5, review ECO-07, Dain 2026-12-20: "drop 20% of cash you are holding,
// no cap"): simply gone, a money sink; chips and the bank are never touched, and the hospital bill still comes after.
// Online only, once per death (not while the respawn fade runs, and die() only runs from alive).
const DEATH_DROP = 0.2;
function dropOnDeath() {
  const el = document.getElementById('deadLoss');
  const lost = !STORY && !respawning && !me.dead && playing ? Math.floor(eco.cash * DEATH_DROP) : 0;
  if (el) { el.hidden = !(lost > 0); el.textContent = lost > 0 ? `Lost $${lost.toLocaleString('en-US')}` : ''; }
  if (!(lost > 0)) return;
  addCash(-lost, 'Dropped when you died');
  ui.addFeed(`Lost $${lost.toLocaleString('en-US')} cash`);
  ui.setCash(eco.cash);
  saveNow(); // (the loss is saved at once: a reload can't bring it back)
}
function die() {
  dropOnDeath();
  lstats.add('de'); if (wanted.stars > 0 && !me.lastByUid) lstats.add('dc'); // (lifetime stats)
  endCombat(); // (the fight's over)
  clearStickies();
  try { // (a heist bag drops where you fell: out of the car or plane you were in, on the floor under you, on the river)
    const bx = me.veh ? me.veh.x : me.x, bz = me.veh ? me.veh.z : me.z, by0 = me.veh ? (me.veh.y ?? me.y) + 1 : me.y + 0.5;
    heist.onMyDeath({ x: bx, z: bz, y: underY(bx, bz, by0) }); cheist.onMyDeath({ x: bx, z: bz, y: underY(bx, bz, by0) });
  } catch (e) { console.warn('heist death', e); }
  closeWheel(false); minigames.close(); // shot at the card table: the bet on the table comes back
  me.hp = 0; me.dead = true; me.deadT = 5; me.deadAt = performance.now();
  if (me.sky) { me.lastImpulse = { x: me.sky.vx, y: me.sky.vy, z: me.sky.vz }; endSky(); me.bail = { y0: me.y }; }
  me.hasChute = act.chuteOwned(); // (a parachute bought at a gun counter stays packed)
  fx.soundWasted();
  const air = me.veh && (me.veh.T.heli || me.veh.T.plane) && (me.veh.alt ?? 0) > 2 ? me.veh : null, pilot = air && !me.seat; // killed up in a helicopter or a plane
  if (pilot) air.crash = true; // nobody's flying it now: it goes down (we keep simulating it)
  if (me.veh) ejectMe();
  if (air) { fallFrom(air); if (pilot) air.localSim = true; me.lastImpulse = { x: air.vx || 0, y: 0, z: air.vz || 0 }; }
  cancelEnter();
  const imp = me.lastImpulse || { x: (Math.random() - 0.5) * 3, y: 1, z: (Math.random() - 0.5) * 3 };
  ragdoll(me.ch, imp, { dead: true, net: true }); // (net: other screens rebuild the same fall from s[21] / s[22])
  fx.bloodPool(me.x, me.z, 1.6);
  const text = !me.lastBy || me.lastByUid === net.uid ? `${me.name} died` : `${me.lastBy} killed ${me.name}`, kc = killCode();
  if (kc !== null && text !== `${me.name} died`) ui.addKill(me.lastBy, killIcon(kc), me.name, true); else ui.addFeed(text);
  sendEvent('kill', kc !== null ? { text, ku: me.lastByUid, k: kc } : { text, ku: me.lastByUid });
  if (me.lastByUid && performance.now() - (me.lastByAt || 0) < 20000) bounty.onMyDeath(me.lastByUid, me.lastBy); // a contract on us: the killer collects it
  if (me.lastByUid && performance.now() - (me.lastByAt || 0) < 20000) crews.onMyDeath(me.lastByUid); // at war: their crew scores the kill
  ui.el.dead.hidden = false;
  canvas.classList.add('dead');
}
// The kill feed's weapon icon (review CMB-16): our killer's weapon as their state last said (s[8]), or what kind of hit
// it was (damageMe's hurtKind): k in the kill event = a WEAPONS index, 90 a vehicle, 91 an explosion, 92 fire. Only for
// a kill by another player; null otherwise. (k is already an allowed event field: no rules change.)
function killCode() {
  const r = me.lastByUid && performance.now() - (me.lastByAt || 0) < 20000 ? remotes.get(me.lastByUid) : null;
  if (!r) return null;
  const w = WEAPONS[r.weapon], kd = me.lastKind;
  if (kd === 'car') return 90;
  if (kd === 'blast') return w && ((w.grenade && !w.molotov) || w.rocket || w.launcher) ? r.weapon : 91;
  if (kd === 'fire') return w && (w.flame || w.molotov) ? r.weapon : 92;
  return r.vehObj?.T?.mil ? 91 : r.weapon;
}
const killIcon = (k) => (k === 90 ? 'car' : k === 91 ? 'boom' : k === 92 ? 'fire' : WEAPONS[k]?.name || null);
// Out of a helicopter in the air (dead, or bailing out): the body starts up there beside it, not on the ground below.
function fallFrom(v) {
  const sg = me.seat & 1 ? -1 : 1;
  me.x = v.x + Math.cos(v.h) * 1.6 * sg; me.z = v.z - Math.sin(v.h) * 1.6 * sg; me.y = v.y + 0.8; me.vy = 0;
  me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, v.h, 0);
  syncPhysics(me.x, me.z);
  me.bail = { y0: me.y };
}
// A long drop ends: hurts by the height (from about 25 m it kills). gy: the ground where they came down.
function landFall(gy) {
  const h = me.bail.y0 - gy; me.bail = null;
  if (h > 5) damageMe((h - 4) * 10, 'a fall', '');
}
// What a body at height y over (x, z) lies or stands on: a roof, a model's floor or deck, the ground, or the water.
function underY(x, z, y) {
  if (interior.room) return standHeight(x, z, y, interior.room.y);
  return W.isLand(x, z, y) ? standHeight(x, z, y, W.surfaceHeight(x, z, y)) : W.SWIM_Y;
}
// for ragdolls (src/ragdoll.js): a roof or model floor below a torso at y (not the ground: the physics has that)
setFloorFn((x, z, y) => {
  const r = interior.room; // (a hall's floor can stand over the ground: the Davenport Bank's does)
  if (r?.hall && !r.storey && Math.abs(y - r.y) < 2.5 && r.y > W.terrainHeight(x, z) + 0.05) return r.y;
  const f = Math.max(W.surfaceHeight(x, z, y - 0.75), floorAt(x, z, y - 0.05, 0));
  return f > W.terrainHeight(x, z) + 0.5 ? f : -Infinity;
});
setStaggerFns((x, z, r, y) => W.pushOutCircle(x, z, r, y), (x, z, y) => underY(x, z, y)); // (the stumble before a fall: walls and what's underfoot)
// After dying you wake up outside the nearest hospital (the streets there load first).
let respawning = false;
// Safety net: in play, the black fade (respawn, taxi, teleport, doors) or the pictures never stay up more than 25 s;
// if a step failed or stalled, lift it so nobody sits on a black screen. Runs on a timer, not the frame loop.
let coverSince = 0;
setInterval(() => {
  const up = playing && !loader.hidden && !loader.classList.contains('out');
  if (!up) { coverSince = 0; return; }
  const now = performance.now();
  if (!coverSince) { coverSince = now; return; }
  if (now - coverSince > 25000) { console.warn('loading screen stuck in play: lifted'); coverSince = 0; respawning = false; loading(false); }
}, 1000);
// BUSTED: cuffed at 1 star. Booked at the nearest station: stars gone, a fine, back out on the sidewalk outside.
async function bustMe() {
  if (respawning || me.dead) return;
  respawning = true;
  if (me.veh) ejectMe();
  cancelEnter(); closeWheel(false); minigames.close();
  ui.announce('BUSTED', '', '#ff5e5b'); lstats.add('bu');
  try { heist.onBusted(); cheist.onBusted(); } catch (e) { console.warn('heist bust', e); } // (the police take a heist bag)
  resetWanted(); me.busted = true; // the stars go at once (the cops stand down) while you're led off
  const st = police.stations().map((s) => [Math.hypot(s.x - me.x, s.z - me.z), s]).sort((a, b) => a[0] - b[0])[0]?.[1];
  let back = false;
  try { // (as in beginRespawn: an error on the way must not leave you cuffed behind a black screen)
    await new Promise((r) => setTimeout(r, 1800));
    await loading(true, '', 'fade');
    if (st) await preloadFade(st.x, st.z);
    const sp = st ? { ...W.sidewalkSpot({ x: st.x, z: st.z, r: 70 }), name: st.name } : W.hospitalSpawn(me.x, me.z);
    if (!st) await preloadFade(sp.x, sp.z);
    manageParked(0, sp.x, sp.z, true);
    respawn(true, sp); back = true; // (no hospital bill)
    const fine = Math.min(eco.cash, 1000, Math.max(100, Math.round(eco.cash * 0.08))); // (8% of your cash, at most $1,000: Dain 2026-12-10)
    addCash(-fine, 'Bail'); // (with its reason in the cash log: review ECO-15)
    ui.addFeed(`Released from ${sp.name || 'jail'}${fine ? `: fined $${fine.toLocaleString('en-US')}` : ''}`);
  } finally {
    if (!back) try { respawn(true, { x: me.x, z: me.z, h: me.h }); } catch { me.busted = false; }
    setTimeout(() => { loading(false); startSpawnCam(); }, 300);
    respawning = false;
  }
}
const killedBy = new Map(); // uid -> when they last killed us (the repeat-kill bill waiver)
async function beginRespawn() {
  if (respawning) return;
  respawning = true;
  // (whatever goes wrong on the way, you come back and the black screen lifts: a throw here once meant dead for good)
  let sp = null, back = false;
  try {
    // killed by another player (Phase 4, review CMB-09): wake up at a hospital they're not near (world.js hospitalAway),
    // and a second death to the same player within 3 minutes waives the hospital bill
    const ku = me.lastByUid, kr = ku && performance.now() - (me.lastByAt || 0) < 20000 ? remotes.get(ku) : null;
    sp = kr && Number.isFinite(kr.x) ? await W.hospitalAway(me.x, me.z, kr.x, kr.z) : W.hospitalSpawn(me.x, me.z);
    if (kr) { const t0 = killedBy.get(ku); if (t0 && performance.now() - t0 < 180000) sp.noBill = true; killedBy.set(ku, performance.now()); }
    await loading(true, '', 'fade'); // WASTED fades to black
    ui.el.dead.hidden = true;
    await preloadFade(sp.x, sp.z);
    manageParked(0, sp.x, sp.z, true);
    respawn(false, sp); back = true;
    ui.addFeed(`Patched up at ${sp.name || 'the hospital'}`);
  } finally {
    if (!back) try { respawn(false, sp || { x: me.x, z: me.z, h: me.h }); } catch { me.hp = 100; me.dead = false; ui.el.dead.hidden = true; canvas.classList.remove('dead'); }
    setTimeout(() => { loading(false); startSpawnCam(); }, 300);
    respawning = false;
  }
}
function respawn(first, sp) {
  outOfRoom();
  me.shield = STORY ? 0 : SPAWN_SHIELD; // spawn protection (Dain 2026-12-11): ends early once you shoot
  const q = W.standSpot(sp.x, sp.z); // (a sidewalk spot inside an OSM building, a saved spot up on a roof: out in the street)
  me.x = q.x; me.z = q.z; me.h = sp.h; me.y = W.groundHeight(q.x, q.z); me.vy = 0;
  if (!first && sp.noBill) ui.addFeed('No hospital bill: the same player killed you again');
  else if (!first && eco.cash > 0) { const bill = Math.min(eco.cash, 1000, Math.max(50, Math.round(eco.cash * 0.1))); addCash(-bill, 'Hospital bill'); ui.addFeed(`Hospital bill: -$${bill.toLocaleString('en-US')}`); } // (10% of your cash, at most $1,000: Dain 2026-12-09)
  me.hp = 100; me.dead = false; me.busted = false; resetWanted(); resetDrunk(); drugs.reset(); me.enter = null; me.exitT = 0; me.reloadT = 0; me.swim = false; swim.reset(); cover.leave(); deathSpin = 0; me.rag = null; me.bail = null; if (me.sky) endSky(); me.hasChute = act.chuteOwned();
  release(me.ch);
  me.ch.body.rotation.set(0, 0, 0); me.ch.body.position.y = 0;
  camYaw = sp.h;
  ui.el.dead.hidden = true;
  canvas.classList.remove('dead');
  me.ch.g.rotation.set(0, me.h, 0);
}

// G: say hi to whoever's in front of you. H: insult them (some people swing back).
function talk(nice) {
  if (me.dead || me.veh || (interior.room && interior.room.kind !== 'bar')) return;
  let best = null, bd = 7;
  for (const w of walkers) {
    if (w.dead || w.mode === 'flee' || w.mode === 'gone') continue;
    const dx = w.x - me.x, dz = w.z - me.z, d = Math.hypot(dx, dz);
    if (d < bd && Math.abs(angDiff(me.h, Math.atan2(dx, dz))) < 1) { bd = d; best = w; }
  }
  say(me, nice ? ['Hey!', 'Hi there!', "How's it going?", 'Nice day!'][Math.floor(Math.random() * 4)] : ['Nice shirt... not.', 'Move it!', 'What are you looking at?', 'Hey, loser!'][Math.floor(Math.random() * 4)]);
  if (!best) return;
  setTimeout(() => {
    if (best.dead) return;
    best.h = Math.atan2(me.x - best.x, me.z - best.z);
    if (nice) { say(best, line('greet')); best.waveT = 1.4; } // (a wave back, npc.js)
    else if (best.temper !== 'normal' && Math.random() < 0.6) provoke(best);
    else say(best, line('insulted'));
  }, 500);
}

// ---------- vehicles: enter / exit ----------
function nearestVehicle(reach = 1.6) {
  let best = null, bd = Infinity;
  for (const v of vehicles) {
    if (v.exploded || v.hp <= 0 || v.sinkT > 0) continue;
    // distance to the car's body (not its centre), so you have to be right next to it
    const dx = me.x - v.x, dz = me.z - v.z, lf = dx * Math.sin(v.h) + dz * Math.cos(v.h), lr = dx * Math.cos(v.h) - dz * Math.sin(v.h);
    const d = Math.hypot(Math.max(0, Math.abs(lr) - v.T.wid / 2), Math.max(0, Math.abs(lf) - v.T.len / 2));
    if (d < reach && d < bd) { bd = d; best = v; }
  }
  return best;
}
// Getting in is a short sequence: walk to the door, open it, yank out whoever's driving, climb in.
function toggleVehicle() {
  if (me.dead || me.rag || me.sky) return;
  if (me.enter) { cancelEnter(); return; }
  if (me.veh) { if (me.veh.noExit) { ui.flashPrompt('Not now'); return; } leaveVehicle(); return; } // (noExit: a story chase)
  const v = nearestVehicle(1.3) || cj.cruiserNear(); // (a parked cruiser outside a station: break into it)
  if (!v) return;
  if (Math.hypot(v.vx || 0, v.vz || 0) > 3.5) { ui.flashPrompt("It's moving too fast to grab"); return; }
  if (!ebikes.beforeEnter(v)) return; // a docked Arnett Bike: pay to unlock it
  const seat = driverPlayer(v) ? freeSeat(v) : 0; // another player drives: ride along (no free seat: carjack as before)
  { const own = !seat && (driverPlayer(v) ? v.driver : v.owner && v.owner !== net.uid ? v.owner : othersCar(v) ? remoteOwner(v.id) : ''); // a crewmate's / ally's car: off limits unless the crew allows it
    if (own && !crews.allowed(own, 'car')) { ui.flashPrompt(crews.mate(own) ? "That's a crewmate's car" : "That's an ally's car"); return; } }
  me.enter = { v, phase: 'walk', t: 0, seat };
  v.jackHold = !seat;
  if (!seat && !v.driver && v.netRec && v.mode !== 'traffic' && !v.npcDriver && net.online) { // a free shared car: claim the wheel first
    const e = me.enter; e.claim = 'wait';
    Promise.race([claimSeat(v.id), new Promise((r) => setTimeout(() => r('skip'), 4000))]).then((k) => { e.claim = k; if (k === 'ok' && me.enter !== e && me.veh !== v) unclaimSeat(v.id); });
  }
}
// ---------- passengers: me.veh with me.seat > 0 is riding in another player's car; only the driver's client simulates it ----------
const driverPlayer = (v) => !!(v.driver && v.driver !== net.uid && net.players[v.driver]);
// passenger seats (the driver's not counted)
const passSeats = (T) => (T.seats !== undefined ? T.seats : T.ebike || T.mil ? 0 : T.bus ? 7 : T.limo ? 5 : T.bike || T.duster || T.truck || T.monster || T.cabbed || T.muscle || T.convertible || T.name === 'Sports car' ? 1 : 3);
function freeSeat(v) {
  const taken = new Set();
  for (const [uid, p] of Object.entries(net.players)) if (uid !== net.uid && p && Array.isArray(p.s) && p.s[5] === v.id && p.s[20] > 0) taken.add(p.s[20]);
  for (let i = 1; i <= passSeats(v.T); i++) if (!taken.has(i)) return i;
  return 0;
}
// Two players can grab the same seat in the same instant; the lower uid keeps it and the other moves to a free seat.
function seatClash(v) {
  for (const [uid, p] of Object.entries(net.players)) if (uid < net.uid && p && Array.isArray(p.s) && p.s[5] === v.id && p.s[20] === me.seat) return true;
  return false;
}
// world spot of seat i (0 driver, 1 front passenger, then rear rows left/right): the model's seat empties, else from the car's size
const SEAT_KEYS = ['D', 'P', 'RL', 'RR', 'R2L', 'R2R'], seatTmp = new THREE.Vector3();
// aiming a gun from a seat (not the jet / tank gunner, not hood view): the pose fields for animateCharacter, else {}
function seatAimFields(v) {
  if (v.T.tank && me.seat === 1) { me.seatAimNet = [Math.round((v.mgY || 0) * 100) / 100, Math.round((v.mgP || 0) * 57)]; return {}; } // the roof gunner: the gun's aim goes out instead (remotes swing it)
  const w = WEAPONS[me.weapon];
  if (!aiming || me.dead || w.kind !== 'gun' || vcam === 2 || v.T.plane || ((v.T.jet || v.T.tank) && !me.seat)) { me.seatAimNet = null; return {}; }
  const yaw = angDiff(v.h, camYaw), pitch = Math.round(-camPitch * 57);
  me.seatAimNet = [Math.round(yaw * 100) / 100, pitch];
  return { seatAim: { yaw, pitch }, weapon: 'gun', wmodel: w.model, rifle: w.long };
}
function seatPos(v, i) {
  const loc = SEAT_KEYS[i] && v.mesh.userData.parts?.seats?.[SEAT_KEYS[i]], root = v.mesh.userData.body?.children[0];
  if (loc && root) { v.mesh.position.set(v.x, v.y, v.z); v.mesh.rotation.y = v.h; root.updateWorldMatrix(true, false); // (the car may have moved since updateVehicles placed its model this frame: the driver used to trail a frame behind, floating beside the seat at speed)
    seatTmp.set(loc.x, loc.y - 0.5, loc.z); root.localToWorld(seatTmp); return { x: seatTmp.x, y: seatTmp.y, z: seatTmp.z }; }
  const T = v.T, sx = T.bike ? 0 : (i & 1 ? -1 : 1) * T.wid * 0.22, sz = T.bike ? -0.65 : T.len * 0.05 - (i >> 1) * Math.min(1.1, T.len * 0.2);
  return { x: v.x + Math.cos(v.h) * sx + Math.sin(v.h) * sz, y: v.y + (T.bike ? 0.25 : T.hgt * 0.1), z: v.z - Math.sin(v.h) * sx + Math.cos(v.h) * sz };
}
// sit in the seat and follow the car the driver's client sends (updateVehicles interpolates it like any remote car)
function rideUpdate(dt) {
  const v = me.veh;
  if (!(v.storyRide || driverPlayer(v)) || v.exploded) { ejectMe(); return; } // driver got out, left the game, or the car's wrecked (storyRide: a story mission drives it)
  if (seatClash(v)) { const s = freeSeat(v); if (!s) { ejectMe(); ui.addFeed('No room in that car'); return; } me.seat = s; } // two of us took the same seat at once
  v.speed = Math.hypot(v.vx || 0, v.vz || 0); // for the speedo
  me.x = v.x; me.z = v.z; me.y = Math.max(W.SWIM_Y, v.y); me.h = v.h; me.vx = v.vx || 0; me.vz = v.vz || 0; me.moveSpeed = 0;
  const p = seatPos(v, me.seat);
  me.ch.g.visible = true; me.ch.g.position.set(p.x, p.y, p.z); me.ch.g.rotation.set(0, v.h, 0);
  if (v.T.tank && me.seat === 1) { aimRoofGun(v, dt); animateCharacter(me.ch, dt, { sit: true, weapon: 'none', ...seatAimFields(v) }); return; }
  animateCharacter(me.ch, dt, { sit: true, weapon: WEAPONS[me.weapon].kind === 'gun' ? 'gun' : 'none', wmodel: WEAPONS[me.weapon].kind === 'gun' ? WEAPONS[me.weapon].model : null, ...seatAimFields(v) });
}
function cancelEnter() {
  const e = me.enter; if (!e) return;
  if (e.claim === 'ok') unclaimSeat(e.v.id);
  e.v.jackHold = false; e.v.doorOpen = 0; me.enter = null;
}
function doorSpot(v, seat = 0) {
  const sg = seat & 1 ? -1 : 1, lx = Math.cos(v.h) * sg, lz = -Math.sin(v.h) * sg, off = v.T.bike ? 0.7 : v.T.wid / 2 + 0.42; // (an arm's length off the door: the handle in reach)
  const fw = seat > 1 && !v.T.bike ? 0.25 - (seat >> 1) * Math.min(1.1, v.T.len * 0.2) : 0.25; // rear seats: the back door
  return { x: v.x + lx * off + Math.sin(v.h) * fw, z: v.z + lz * off + Math.cos(v.h) * fw };
}
function enterUpdate(dt) {
  const e = me.enter, v = e.v;
  e.t += dt;
  if (v.exploded || v.hp <= 0 || v.sinkT > 0 || Math.hypot(v.vx || 0, v.vz || 0) > 5) { cancelEnter(); return; }
  if (e.claim === 'lost') { cancelEnter(); ui.flashPrompt('Someone else got in first'); return; } // (the server gave the wheel to another player)
  const occupied = v.mode === 'traffic' || v.npcDriver || (v.driver && v.driver !== net.uid);
  const sg = e.seat & 1 ? -1 : 1; // which side of the car: the pose is mirrored on the passenger side
  let pose = { speed: 0 };
  if (e.phase === 'walk') {
    const d = doorSpot(v, e.seat), dx = d.x - me.x, dz = d.z - me.z, dist = Math.hypot(dx, dz);
    // (Dain, 2026-12-14 evening: getting in looked "super funky": from up to 0.6 m off the door spot you reached for the
    // handle at arm's length past the car's side and then slid a metre sideways into the seat. Now you walk right up to
    // the door (a jog from further off, a step or two close up, the legs matching the pace) and only then open it.)
    if (dist < 0.12 || e.t > 2.4) { e.phase = v.T.bike || v.T.open ? 'in' : cj.firstPhase(v, e.seat); e.t = 0; } // locked: try the handle first (carjack.js)
    else {
      const sp = Math.min(dist / dt, dist > 2.5 ? 5 : 1.6 + dist);
      me.x += (dx / dist) * sp * dt; me.z += (dz / dist) * sp * dt;
      me.h += angDiff(me.h, dist > 0.5 ? Math.atan2(dx, dz) : v.h - sg * Math.PI / 2) * Math.min(1, dt * 10); // (the last step already turning to the door)
      pose = { speed: sp };
    }
  } else {
    if (e.phase !== 'in') me.h += angDiff(me.h, v.h - sg * Math.PI / 2) * Math.min(1, dt * 10); // face the car
    const brk = cj.enterStep(e, v, dt, sg); // try the handle, smash the window, reach in for the lock
    if (brk) pose = brk;
    else if (e.phase === 'open') { // reach for the handle and swing the door open (the animated door is the driver's)
      const k = Math.min(1, e.t / 0.55);
      if (!e.seat && k > 0.45) v.doorOpen = 1;
      else if (e.seat && k > 0.45) { v.doorSeat = e.seat; v.doorSeatAt = performance.now() + 1500; } // (a passenger's own door: ANI-03)
      pose = { act: { n: 'carOpen', k, side: sg } };
      if (e.t > 0.55 && !(e.claim === 'wait' && occupied)) { e.t = 0; const jack = occupied && !e.seat; e.phase = jack ? 'yank' : 'in'; if (jack) yankDriver(v); }
    } else if (e.phase === 'yank') {
      pose = { pull: Math.min(1, e.t / 0.9) };
      if (e.t > 0.9) { e.phase = 'in'; e.t = 0; }
    } else if (e.phase === 'in') { // duck under the roof, then turn and slide into the seat
      // turn your back to the seat first, step in under the roof, then drop into it (the old one turned, slid and sank
      // all at once, a sideways glide)
      const dur = v.T.bike ? 0.45 : 0.9, k = Math.min(1, e.t / dur), sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
      const uh = v.T.bike ? sm(k) : sm(k / 0.55), u = v.T.bike ? sm(k) : sm((k - 0.15) / 0.7), uy = v.T.bike ? sm(k) : sm((k - 0.4) / 0.6);
      if (!e.from) e.from = { x: me.x, y: me.y, z: me.z, h: me.h };
      const st = v.T.bike ? { x: v.x - Math.sin(v.h) * 0.25, y: v.y + 0.2, z: v.z - Math.cos(v.h) * 0.25 } : seatPos(v, e.seat);
      me.x = e.from.x + (st.x - e.from.x) * u; me.z = e.from.z + (st.z - e.from.z) * u; me.y = e.from.y + (st.y - e.from.y) * uy;
      me.h = e.from.h + angDiff(e.from.h, v.h) * uh;
      pose = v.T.bike ? (k < 0.85 && !v.T.open ? { act: { n: 'bikeOn', k: k / 0.85, side: sg } } : { sit: k > 0.5 }) : { act: { n: entryAct(v), k, side: sg } }; // (ANI-03: duck into a low car, climb up into a truck, over a boat's rail)
      if (k >= 1 && (e.claim !== 'wait' || e.t > dur + 2)) { finishEnter(v); return; } // (the claim's answer, or 2 s without one: in anyway)
    }
  }
  myAct = pose.act || null;
  me.ch.g.visible = true;
  me.ch.g.position.set(me.x, me.y, me.z);
  me.ch.g.rotation.set(0, me.h, 0);
  animateCharacter(me.ch, dt, pose);
}
// your engine (2026-12-08): rpm and gear come from the gearbox (handling.js), load from the throttle; a gear change
// dips the revs and blips, lifting off at high revs crackles and pops out of sporty exhausts, the limiter bounces
let offT = 0, lastShift = 0, wasGas = false, lastGear = 1, blipT = 0;
function engineSound(v, fwd, dt) {
  if (v.T.ebike) { ebikes.ebikeSound(v, fwd, dt); return; }
  const T = v.T, kind = engineKind(T);
  if (v.hp <= 0) { fx.setEngine(null); return; }
  const wheeled = !T.heli && !T.plane && !T.tank && !T.boat;
  const sp = Math.abs(v.speed || 0), s = Math.min(1, sp / T.max), gas = fwd > 0;
  let rpm;
  if (T.heli) rpm = v.driver || v.y > 0.5 ? 0.55 + 0.25 * (v.thrHeli || 0) + 0.2 * Math.min(1, Math.abs(v.vy || 0) / 6) : 0;
  else if (T.plane) rpm = Math.min(1, 0.15 + 0.85 * (v.thr || 0) * (v.ab ? 1.2 : 1));
  else if (T.tank) rpm = 0.25 + 0.6 * s + (fwd ? 0.15 : 0);
  else if (T.boat) rpm = Math.min(1.05, 0.12 + 0.75 * s + (gas ? 0.18 : 0) + (v.air > 0 ? 0.25 : 0)); // (out of the water on a wave the prop over-revs)
  else rpm = Math.max(v.rpm || 0, gas && sp < 0.5 ? 0.3 : 0.04); // the gearbox's rpm (handling.js)
  const limiter = wheeled && gas && rpm > 0.99 && (v.gearN || 1) >= hspec(T).gears;
  if (limiter) rpm -= Math.random() * 0.06; // bouncing off the limiter
  // gear-shift feel (2026-12-10): a rev-matching blip on each downshift; a big V8's idle lopes
  if (wheeled) {
    const g = v.gearN || 1;
    if (g < lastGear && !gas && sp > 3 && kind !== 'electric') blipT = 0.18;
    lastGear = g;
    if (blipT > 0) { rpm = Math.min(1, rpm + 0.16 * (blipT / 0.18)); blipT -= dt; }
    if ((kind === 'muscle' || kind === 'v8') && rpm < 0.2 && sp < 1) rpm += 0.018 * Math.sin(performance.now() * 0.011) * Math.sin(performance.now() * 0.0037);
  }
  const load = gas ? 1 : blipT > 0 ? 0.6 : v.brk ? 0.1 : 0.25;
  fx.setEngine(kind, rpm, load, { shift: (v.shiftT || 0) > 0, spin: v.spin || 0 });
  if (wheeled && v.shifted !== undefined && v.shifted !== lastShift) { if (v.shifted > lastShift && gas) fx.soundShift(kind); lastShift = v.shifted; }
  // exhaust: a faint puff now and then pulling away (darker from a diesel)
  if (wheeled && kind && kind !== 'electric' && gas && sp < 5 && Math.random() < dt * 2.5) vfx.exhaustPuff(v, kind === 'diesel' || kind === 'bus');
  // lift off at high revs: crackle and pop (a flame out of the pipe on the loud ones, and when the turbo's on)
  const loud = kind === 'muscle' || kind === 'sports' || kind === 'bike' || v.mods?.turbo;
  if (wheeled && wasGas && !gas && rpm > 0.62 && loud && offT <= 0) {
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) setTimeout(() => { // (at the pipe where it is now: the car has moved on since the lift)
      if (v.exploded) return;
      fx.soundBackfire(); vfx.backfire(v, i ? 0.8 : 1.1);
    }, 60 + i * (90 + Math.random() * 120));
    fx.soundCrackle(rpm, kind === 'muscle' ? 0.8 : 1); // the burble that follows
    offT = 1.4;
  } else if (wheeled && !gas && loud && rpm > 0.45 && sp > 8 && offT <= 0 && Math.random() < dt * 0.5) { // coasting down: the odd pop
    fx.soundCrackle(rpm * 0.6, 1); if (Math.random() < 0.3) vfx.backfire(v, 0.6);
    offT = 0.5;
  }
  offT -= dt; wasGas = gas;
}
function yankDriver(v) {
  if (v.mode === 'traffic' || v.npcDriver) cj.yank(v); // thrown down, then they run, fight, pull a gun or call the cops; passengers bail
  else if (driverPlayer(v)) { sendEvent('jack', { to: v.driver, id: v.id }); ui.announce('CARJACKED', nameOf(v.driver)); }
  if (v.patrol || v.T.police) report('hitcop', v.x, v.z); // dragging a cop out of a squad car
  eco.jacked++; checkCountGoals();
  fx.soundHit();
  report('carjack', v.x, v.z);
  ui.announce('CARJACKED');
}
function finishEnter(v) {
  if (me.enter.seat && driverPlayer(v)) { // (if the driver got out meanwhile you take the wheel instead)
    me.enter = null; v.jackHold = false;
    const seat = freeSeat(v); // again: someone may have taken it while we walked up
    if (!seat) { ui.flashPrompt('No free seat'); return; }
    me.veh = v; me.seat = seat;
    if (v.T.plane || v.T.heli) me.hasChute = true; // (every aircraft has a parachute aboard)
    ui.flashPrompt(`Riding with ${nameOf(v.driver)}`);
    return;
  }
  const wasParked = v.mode === 'parked' || (!v.driver && v.mode !== 'traffic');
  me.enter = null;
  v.jackHold = false;
  if (!v.T.bike && !v.T.open) { v.doorOpen = 1; v.doorCloseAt = performance.now() + 330; cj.afterEnter(v, anim.play('carShut', 0.6, { lock: false })); } else { v.doorOpen = 0; cj.afterEnter(v); } // (a broken-into car still needs hotwiring)
  if (v.T.plane || v.T.heli) me.hasChute = true; // (every aircraft has a parachute aboard)
  me.veh = v; v.driver = net.uid; v.mode = 'free'; v.localSim = false; v.tgt = null; v.vx = v.vx || 0; v.vz = v.vz || 0;
  me.ch.g.visible = true; // you can see yourself at the wheel
  writeVeh(v, true);
  if (wasParked && !v.stolenOnce) { v.stolenOnce = true; report('steal', v.x, v.z); }
  if ((v.T.mil || v.milBase) && !v.milTaken && v.personal === undefined) { v.milTaken = true; report('military', v.x, v.z); } // a jet or a tank off the Arsenal (or anyone else's): everyone comes; your own bought one is fine
  if (v.T.police) goalDone('copcar');
}
// Getting out: slow = step out through the door, fast = bail and tumble.
function leaveVehicle() {
  const v = me.veh;
  if ((v.T.heli || v.T.plane) && (v.alt ?? 0) > 3) { // bailing out in the air: a long way down. Nobody at the controls: it goes down too.
    const pilot = !me.seat;
    ejectMe();
    if (pilot) { v.crash = true; v.localSim = true; }
    fallFrom(v);
    if (sky.heightAbove(me.x, me.y, me.z) > sky.MIN_EXIT) { // high enough to skydive (src/parachute.js): the chute comes with the aircraft
      me.bail = null; me.hasChute = true;
      const ej = v.T.jet; // the jet's seat fires you up and clear
      if (ej) { me.x = v.x; me.z = v.z; me.y = v.y + v.T.hgt + 1; fx.play('whoosh', 0.6, { rate: 0.8 }); }
      sky.start(me, (v.vx || 0) * 0.85, ej ? 16 : Math.min(4, v.vy || 0), (v.vz || 0) * 0.85);
      ui.announce(ej ? 'EJECTED' : 'BAILED OUT');
      return;
    }
    const bv = { x: (v.vx || 0) * 0.8 + Math.cos(v.h) * 2, y: 1, z: (v.vz || 0) * 0.8 - Math.sin(v.h) * 2 };
    if (!knockMe(bv, 3)) me.rag = { t: 3, vx: bv.x, vy: bv.y, vz: bv.z, spin: 4, landed: false };
    ui.announce('BAILED OUT');
    return;
  }
  if (v.sinkT > 0 && !v.T.boat && !me.seat) { // a car in the river: out through the door and swim for it (under, if it's gone under)
    const y = v.y + 0.4;
    ejectMe(); me.swim = true; me.x = v.x + (me.x - v.x) * 0.6; me.z = v.z + (me.z - v.z) * 0.6;
    swim.enter(me, 0, y < W.SWIM_Y - 0.6 ? y : null);
    return;
  }
  const sp = Math.hypot(v.vx, v.vz);
  if (sp > 9 && !v.T.bike) {
    const sg = me.seat & 1 ? -1 : 1, lx = Math.cos(v.h) * sg, lz = -Math.sin(v.h) * sg; // out of your own side
    ejectMe();
    const bv = { x: v.vx * 0.55 + lx * 3, y: 3, z: v.vz * 0.55 + lz * 3 };
    if (!knockMe(bv, 2)) me.rag = { t: 1.8, vx: bv.x, vy: bv.y, vz: bv.z, spin: 6, landed: false };
    damageMe(Math.min(45, sp * 0.8), 'bailing out', '');
    ui.announce('BAILED OUT');
    return;
  }
  if (v.T.bike || me.exitT > 0 || me.seat) { ejectMe(); return; } // (a passenger never steps the car, so no slow exit)
  me.exitT = 0.4;
  v.doorOpen = 1;
}
// The driver you jacked came back and hauled you out (carjack.js 'pull', npc.js 'reclaim'): thrown down beside the car,
// they get in and floor it back into traffic.
function takeBack(v) {
  if (me.veh !== v || me.seat || me.dead || v.exploded) return false;
  ejectMe(); me.enter = null;
  const lx = Math.cos(v.h), lz = -Math.sin(v.h);
  if (!knockMe({ x: lx * 3.4 - Math.sin(v.h) * 0.6, y: 1.8, z: lz * 3.4 - Math.cos(v.h) * 0.6 }, 2)) me.rag = { t: 1.6, vx: lx * 3, vy: 2, vz: lz * 3, spin: 3, landed: false };
  damageMe(8, 'an angry driver', '');
  fx.soundDoor(true, v.x, v.z); combat.addTrauma(0.5); ui.addFeed('The owner dragged you out of the car');
  v.doorOpen = 1; v.doorCloseAt = performance.now() + 900; v.unlocked = true; v.needsHotwire = false;
  if (joinTraffic(v)) { v.ag.panicT = 8 + Math.random() * 4; honkYell(v); } else v.npcDriver = true;
  writeVeh(v, true);
  return true;
}
function ejectMe() {
  const v = me.veh;
  if (!v) return;
  if (v.T.jet) { mil.jetCannonStop(v); mil.clearLock(); }
  me.veh = null;
  me.exitT = 0; me.exitStep = null; anim.stop('carShut');
  v.doorOpen = 1; v.doorCloseAt = performance.now() + 500;
  const lx = Math.cos(v.h), lz = -Math.sin(v.h), off = v.T.wid / 2 + 0.7, seat = me.seat;
  me.seat = 0;
  const d = seat ? doorSpot(v, seat) : { x: v.x + lx * off, z: v.z + lz * off }; // passengers: out beside their own seat
  // (a door against a wall: never out into the building behind it; the other side, the ends, else the nearest clear spot)
  const ex = Math.sin(v.h) * (v.T.len / 2 + 0.6), ez = Math.cos(v.h) * (v.T.len / 2 + 0.6);
  // (and never through a wall: a spot on the far side of a building's wall is inside it, and you were stuck in there)
  // (nor inside the car itself: with the doors and both ends walled off, the nearest clear spot was in its own body,
  // where you couldn't take a step)
  const hl = v.T.len / 2 + 0.35, hw = v.T.wid / 2 + 0.35, fx_ = Math.sin(v.h), fz_ = Math.cos(v.h);
  const reach = (x, z) => { const dx = x - v.x, dz = z - v.z; return !(Math.abs(dx * lx + dz * lz) < hw && Math.abs(dx * fx_ + dz * fz_) < hl) && W.lineOfSight(v.x, v.y + 0.9, v.z, x, v.y + 0.9, z); };
  const p = W.isLand(d.x, d.z) ? W.standSpot(d.x, d.z, [[v.x - lx * off, v.z - lz * off], [v.x - ex, v.z - ez], [v.x + ex, v.z + ez]], v.y, reach) : W.pushOutCircle(d.x, d.z, 0.4);
  me.x = p.x; me.z = p.z; me.y = W.isLand(p.x, p.z) ? underY(p.x, p.z, v.y + 0.5) : W.SWIM_Y; me.vy = 0; me.h = v.h; // (a helicopter on a roof: out onto the roof)
  me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, me.h, 0); // (the body was left where you got in; a ragdoll would start there)
  me.ch.g.visible = true;
  if (v.driver === net.uid) {
    v.driver = '';
    v.localSim = Math.hypot(v.vx, v.vz) > 0.5;
    if (!v.localSim) v.vx = v.vz = v.speed = 0; // (it stops here: no leftover creep in its record)
    writeVeh(v, true);
  }
}

// ---------- combat ----------
const tmpDir = new THREE.Vector3();
function aimRay() {
  camera.getWorldDirection(tmpDir);
  const c = camera.position;
  const t = Math.max(0, (me.x - c.x) * tmpDir.x + (me.y + 1.3 - c.y) * tmpDir.y + (me.z - c.z) * tmpDir.z);
  return { o: { x: c.x + tmpDir.x * t, y: c.y + tmpDir.y * t, z: c.z + tmpDir.z * t }, d: { x: tmpDir.x, y: tmpDir.y, z: tmpDir.z } };
}
function vehRay(o, d, v) {
  const T = v.T, hy = (0.3 + T.hgt) / 2;
  return rayOBB(o.x, o.y, o.z, d.x, d.y, d.z, v.x, v.y + hy, v.z, Math.cos(v.h), -Math.sin(v.h), T.wid / 2, hy, Math.sin(v.h), Math.cos(v.h), T.len / 2);
}
function raycast(o, d, maxT, skip = null) { // skip: a vehicle to ignore (the one a shell or missile came from)
  let best = { t: W.rayBuildings(o.x, o.y, o.z, d.x, d.y, d.z, maxT), kind: 'wall' };
  if (!interior.room?.under) { const t = W.rayGround(o.x, o.y, o.z, d.x, d.y, d.z, Math.min(best.t, maxT)); if (t < best.t) best = { t, kind: 'ground' }; } // (a room under the street: the casino, your place)
  const test = (t, kind, ref, head) => { if (t < best.t) best = { t, kind, ref, head }; };
  const near = (x, z) => Math.abs(x - o.x) < maxT && Math.abs(z - o.z) < maxT;
  // people: capsules along their bones as drawn (combat.rayPerson), head / body / limb
  const person = (ch, x, y, z, kind, ref, low) => { const t = combat.rayPerson(ch, x, y, z, o.x, o.y, o.z, d.x, d.y, d.z, best.t, low); if (t < best.t) best = { t, kind, ref, head: combat.hb.zone === 'head', zone: combat.hb.zone }; };
  for (const w of walkers) {
    if (w.dead || !near(w.x, w.z)) continue;
    person(w.ch, w.x, w.y || 0, w.z, 'walker', w, w.ducked && w.mode === 'hostile'); // (crouched behind cover)
  }
  for (const r of remotes.values()) {
    if (r.dead || r.hideRoom || (r.vehObj && !r.vehObj.T.bike) || !near(r.x, r.z)) continue;
    person(r.ch, r.x, r.y, r.z, 'player', r, r.coverLow);
  }
  const IR = interior.room; // the clerk, the bartender, the casino staff and customers in the shop you're in (interiors.js)
  if (IR?.people) for (const p of IR.people) if (!p.dead && near(p.x, p.z)) person(p.ch, p.x, p.y || 0, p.z, 'shopper', p);
  for (const v of vehicles) if (v !== me.veh && v !== skip && !v.exploded && near(v.x, v.z)) {
    if (v.T.heli) { if (heliRay(o, d, v.x, v.y, v.z, v.h, HELI[v.T.hshape || 'player'], best.t) < best.t) best = { t: heliHit.t, kind: 'veh', ref: v, zone: heliHit.zone }; }
    else test(vehRay(o, d, v), 'veh', v);
  }
  for (const u of police.cops.values()) {
    if (u.kind === 3) { if (!u.exploded && heliRay(o, d, u.x, u.y, u.z, u.h, HELI.police, best.t) < best.t) best = { t: heliHit.t, kind: 'cop', ref: u, zone: heliHit.zone }; continue; } // (still hittable going down)
    if (police.isDown(u)) continue;
    if (u.kind < 2) { if (near(u.v.x, u.v.z)) test(vehRay(o, d, u.v), 'cop', u); }
    else if (u.kind === 2) { if (near(u.x, u.z)) person(u.ch, u.x, u.y || 0, u.z, 'cop', u, u.inCover && (u.aimT || 0) < 0.5); }
  }
  // someone crouched behind cover (a low wall, a car's bonnet): a round that would only reach them through it stops there
  const R = best.ref;
  if (R && (best.kind === 'player' ? R.coverLow : best.kind === 'walker' ? R.ducked && R.mode === 'hostile' : best.kind === 'cop' && R.kind === 2 && R.inCover)) {
    const ry = R.y || 0, c = cover.blocksAt(R.x, ry, R.z, o.y + d.y * best.t - ry, o.x, o.y, o.z);
    if (c) best = { t: Math.max(0, (c.x - o.x) * d.x + (c.y - o.y) * d.y + (c.z - o.z) * d.z), kind: 'cover', n: { x: c.nx, y: 0, z: c.nz }, metal: c.metal };
  }
  best.p = { x: o.x + d.x * best.t, y: o.y + d.y * best.t, z: o.z + d.z * best.t };
  return best;
}
// A shotgun's pellets that hit the same player in one shot go as one hit event (bandwidth, 2026-12-19: one each
// before), added up once the frame's shooting is done.
const shotQ = new Map();
function shotHit(uid, dmg, hy) {
  const q = shotQ.get(uid);
  if (q) { q.dmg += dmg; return; }
  if (!shotQ.size) queueMicrotask(flushShots);
  shotQ.set(uid, { dmg, hy });
}
function flushShots() {
  for (const [uid, q] of shotQ) sendEvent('hit', { to: uid, dmg: r1(q.dmg), by: me.name, g: 1, hy: r1(q.hy), sx: r1(me.x), sy: r1(me.y + 1.4), sz: r1(me.z) });
  shotQ.clear();
}
// The same zone damage for everyone (combat.ZONE_MUL: head x2.5, legs x0.75); players also get PVP_MUL
// (their health counts for more, see damageMe). hy: the hit's height above their feet, for their flinch.
function applyHit(hit, w, d) {
  const am = w.mod?.ammo || 0, ak = am ? gunmods.ammoK(am, hit.kind === 'veh' || (hit.kind === 'cop' && hit.ref.kind !== 2) ? 'veh' : 'flesh') : 1; // (Phase 10 ammo types: src/gunmods.js ammoK)
  const head = hit.zone === 'head', zm = ak * (hit.kind === 'veh' || hit.kind === 'cop' && hit.zone ? 1 : combat.zoneMul(w, hit.zone) * combat.fallMul(w, hit.t)); // (per-weapon headshots and falloff by range: combat.js)
  if (hit.kind === 'shopper') { const k = hurtShopper(hit.ref, w.dmg * zm, d.x, d.z, hit.p); ui.hitMarker(k, head); fx.soundHitMark(k); }
  else if (hit.kind === 'walker') {
    // how hard it shoves them: heavy rounds more; a shotgun up close knocks them flat (once a blast, not per pellet)
    const wk = hit.ref, now = performance.now(), close = w.pellets && hit.t < (w.name === 'Sawed-Off' ? 9 : 7) && now - (wk.blastAt || 0) > 300;
    if (close) wk.blastAt = now;
    const k = hurtWalker(wk, w.dmg * zm, d.x, d.z, hit.p, close ? 7 : w.pellets ? 2.2 : w.force || (w.name === 'Rifle' ? 4.5 : 3)); ui.hitMarker(k, head); fx.soundHitMark(k);
  }
  else if (hit.kind === 'player') {
    const r = hit.ref, hy = hit.p.y - r.y;
    if (r.shield || pvpOff(r.uid)) { fx.impact(hit.p, { x: -d.x, y: 0, z: -d.z }, 'metal'); return; } // spawn protected (or passive mode, theirs or ours): their game ignores it, so no blood or hit marker here either
    shotHit(r.uid, w.dmg * zm * combat.PVP_MUL, hy);
    r.myHitAt = performance.now(); // (their death in the next moment is our kill: the kill marker)
    combat.react(r.ch, r.h, d.x, d.z, hy, 0.4); // (their own screen plays it too, and sends it on)
    fx.blood(hit.p.x, hit.p.y, hit.p.z, d.x, d.z); fx.soundHitMark(false); ui.hitMarker(false, head);
  } else if (hit.kind === 'veh' && hit.zone) shootHeli(hit.ref, hit.zone, w);
  else if (hit.kind === 'veh') { if (!hit.ref.T.mil) cj.bulletHit(hit.ref, hit.p); if (throughGlass(hit.ref, hit.p, w, d)) return; damageVehicle(hit.ref, w.dmg * ak * 0.45 * (hit.ref.mods?.bp ? 0.4 : 1) * (hit.ref.T.tank ? 0.01 : hit.ref.T.jet ? 0.25 : hit.ref.T.bmul ?? 1)); if (hit.ref.patrol) report('hitcop', hit.ref.x, hit.ref.z); } // (a tank's armour shrugs bullets off)
  else if (hit.kind === 'cop' && hit.zone) damageCopUnit(hit.ref, w.dmg * ak * HELI_MUL[hit.zone], 'hitcop', hit.zone === 'pilot' && Math.random() < pilotChance(w.dmg));
  else if (hit.kind === 'cop') { damageCopUnit(hit.ref, w.dmg * (hit.ref.kind === 2 ? zm : 0.6 * ak), 'hitcop', false, hit.ref.kind === 2 ? hit.p : null, head); if (hit.ref.kind === 2) fx.soundHitMark(!!hit.ref.dead || !!hit.ref.predDown); }
}
// A player-flown (or parked) helicopter hit by a bullet: the zone scales the damage, and a round through the
// windscreen can kill whoever's flying it (their screen runs that: they die, and the helicopter goes down).
function shootHeli(v, zone, w) {
  const remote = v.driver && v.driver !== net.uid, was = v.hp - (remote ? vehQ.get(v.id)?.dmg || 0 : 0), dmg = w.dmg * HELI_MUL[zone] * (v.T.bmul ?? 1);
  if (zone === 'pilot' && remote && performance.now() - (v.pilotShot || -1e9) > 3000 && Math.random() < pilotChance(w.dmg)) { // (one kill shot, not one per pellet)
    v.pilotShot = performance.now();
    sendEvent('hit', { to: v.driver, dmg: 500, by: me.name, g: 1 });
    const r = remotes.get(v.driver);
    heliDownFeed(`shot the pilot of ${r ? r.name + "'s" : 'a'} helicopter`);
    ui.hitMarker(true); fx.soundHitMark(true);
    return;
  }
  damageVehicle(v, dmg);
  const down = was > 0 && (remote ? was - dmg <= 0 : v.hp <= 0);
  if (down && !v.downFeed) { v.downFeed = true; heliDownFeed('shot down a helicopter'); }
  ui.hitMarker(down); fx.soundHitMark(down);
}
function handPos() {
  if (me.veh) { // out of your window (your seat, a hand's length towards where you aim), not the middle of the roof
    const sp = seatPos(me.veh, me.seat || 0), T = me.veh.T;
    return { x: sp.x + Math.sin(camYaw) * 0.55, y: sp.y + (T.bike ? 1.25 : Math.min(1.1, T.hgt * 0.6)), z: sp.z + Math.cos(camYaw) * 0.55 };
  }
  const mz = muzzleOf(me.ch); if (mz) return { x: mz.x, y: mz.y, z: mz.z };
  return { x: me.x + Math.sin(me.h) * 0.6 - Math.cos(me.h) * 0.35, y: me.y + 1.35, z: me.z + Math.cos(me.h) * 0.6 + Math.sin(me.h) * 0.35 };
}
function fire(w) {
  if (me.shield > 0) dropShield(); // shooting (or swinging) ends spawn protection
  if (w.melee) { me.cd = 0; if (!brawl.tryAttack()) melee(w); return; } // (combat.js paces the combo and buffers presses; people/brawl.js: a counter or a takedown first)
  me.cd = combat.nextShot(me.cd, w, lastDt);
  const a = ammoOf(me.weapon);
  if (w.inf) { a.mag = w.mag + 1; me.reloadT = 0; } // (the raygun never runs dry)
  if (me.reloadT > 0) return;
  if (a.mag <= 0) { if (hasRes(a)) { if (w.grenade) { a.mag = 1; takeRes(a, 1); refreshWeaponHud(); } else startReload(); } else { fx.soundDryFire(); ui.flashPrompt('Out of ammo. Buy more at Arnett Arms (red ⌖ on the map), a corner store, or on your phone.'); } return; }
  a.mag--;
  if (w.grenade) { if (a.mag <= 0 && hasRes(a)) { a.mag = 1; takeRes(a, 1); } throwGrenade(w.molotov ? 'molotov' : w.sticky ? 'sticky' : 'nade'); refreshWeaponHud(); return; }
  if (w.rocket) { if (a.mag <= 0 && hasRes(a)) startReload(); fireRocket(); refreshWeaponHud(); return; }
  if (w.launcher) { fireLauncher(); if (a.mag <= 0 && hasRes(a)) startReload(); refreshWeaponHud(); return; }
  if (w.flame) { fireFlame(w); if (a.mag <= 0 && hasRes(a)) startReload(); refreshWeaponHud(); return; }
  if (w.taser) { fireTaser(w); if (a.mag <= 0 && hasRes(a)) startReload(); refreshWeaponHud(); return; }
  me.aimT = 0.8;
  const blind = cover.blind() && !aiming; // blind-firing over / round cover: wild
  if (blind) cover.blindShot();
  if (!me.veh && !cover.inCover()) me.h = camYaw;
  const { o, d } = aimRay();
  const from = handPos();
  // the round leaves the gun, not the camera: a wall between the gun and where the crosshair points stops it (the
  // over-the-shoulder camera can see past a corner your body is still behind). Checked from the chest, which is
  // never inside a wall, unless the gun is already round the corner (peeking out of cover).
  const cx = me.veh ? from.x : me.x, cy = me.veh ? from.y : me.y + 1.35, cz = me.veh ? from.z : me.z;
  const g0 = me.veh ? from : W.rayBuildings(cx, cy, cz, from.x - cx, from.y - cy, from.z - cz, 1) < Math.hypot(from.x - cx, from.y - cy, from.z - cz) ? from : { x: cx, y: cy, z: cz };
  let last = null;
  for (let i = 0; i < (w.pellets || 1); i++) {
    const dd = combat.coneDir(d, w.spread * combat.spreadMul(aiming, me.crouch || cover.inCover(), w) * (me.veh ? (aiming ? 1.15 : 1.5) : 1) * (blind ? 3.2 : 1) * (1 + Math.min(1, drunk.lvl) * 1.5), {});
    let hit = raycast(o, dd, w.range);
    const gx = hit.p.x - g0.x, gy = hit.p.y - g0.y, gz = hit.p.z - g0.z, gl = Math.hypot(gx, gy, gz);
    if (gl > 0.5) {
      const bt = W.rayBuildings(g0.x, g0.y, g0.z, gx / gl, gy / gl, gz / gl, gl - 0.3);
      if (bt < gl - 0.3) { const p = { x: g0.x + (gx / gl) * bt, y: g0.y + (gy / gl) * bt, z: g0.z + (gz / gl) * bt }; hit = { t: Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z), kind: 'wall', p }; }
    }
    const eh = egg.shot(o, dd, hit.t, w); if (eh) { hit = { t: eh.t, kind: 'egg', p: eh.p }; if (!eh.dale) { ui.hitMarker(eh.kill); fx.soundHitMark(eh.kill); } } // (Uncle Dale's aliens)
    shootProps(o, dd, hit.t);
    if (!STORY && rob.shot(o, dd, hit.t)) { ui.hitMarker(false); fx.soundHitMark(false); } // (a store's CCTV camera, a jewellery case)
    if (STORY && story.shot(o, dd, hit.t)) { ui.hitMarker(true); fx.soundHitMark(true); } // (a mission's own target: Mission 2's possum)
    applyHit(hit, w, dd);
    if (w.mod?.ammo >= 3) roundEffect(w.mod.ammo, hit, dd, i === (w.pellets || 1) - 1);
    bulletMarks(hit, dd);
    if (w.ray) ray.bolt(from, hit.p); else if (i < 3) fx.tracer(from, hit.p, w.mod?.tracer);
    last = hit.p;
  }
  me.shotSeq++; me.shot = [last.x, last.y, last.z];
  const sup = !!w.mod?.sup; // (a suppressor: no flash, a quiet shot, and fewer people notice)
  if (w.ray) ray.zap();
  else {
    if (!sup) fx.muzzleFlash(from, d, w.flash || (w.pellets || w.name === 'Sniper' ? 1.5 : w.name === 'Pistol' ? 0.85 : 1));
    if (sup) fx.soundShotSup(w.name === 'Sniper' ? 'sniper' : w.snd); else fx.soundShot(w.name === 'Sniper' ? 'sniper' : w.snd);
  }
  me.recoil = 1; combat.shot(w, aiming);
  if (!w.rocket && !w.ray && !me.veh && w.name !== 'Revolver' && w.name !== 'Sawed-Off') fx.casing({ x: from.x - Math.sin(me.h) * 0.25, y: from.y + 0.03, z: from.z - Math.cos(me.h) * 0.25 }, { x: -Math.cos(me.h), z: Math.sin(me.h) });
  if (w.auto && w.rate > 9 && (me.heat = (me.heat || 0) + 1) % 6 === 0) fx.smokePuff(from.x, from.y + 0.05, from.z, true, 0.25); // a long burst: the barrel smokes
  if (performance.now() - lastAttack > 1000) report('gunfire'); else lastAttack = performance.now();
  if (a.mag <= 0 && hasRes(a)) startReload();
  refreshWeaponHud();
  if (sup) { panicNear(me.x, me.z, 9); startle(me.x, me.z, 9); scareTraffic(me.x, me.z, 12); } else { panicNear(me.x, me.z, 30); startle(me.x, me.z, 30); scareTraffic(me.x, me.z, 60); bailOut(me.x, me.z, 22); }
}
// Phase 10 special rounds where they land: incendiary can set a person alight, cook a car off, light a patch of ground;
// explosive goes off in a small blast (one a shot, at most four a second: a shotgun's pellets make one blast)
let expAt = 0;
function roundEffect(am, hit, d, lastPellet) {
  const p = hit.p, now = performance.now();
  if (am === gunmods.AMMO_T.EXP) {
    if (!lastPellet || now - expAt < 250 || hit.kind === 'none' || !p) return;
    if (Math.hypot(p.x - me.x, p.y - me.y - 1, p.z - me.z) < 2.5) return; // (never in your own face)
    expAt = now; boom(p.x - d.x * 0.15, p.y - d.y * 0.15, p.z - d.z * 0.15, me.name, net.uid, 0.2); return;
  }
  if (Math.random() > 0.3) return; // incendiary: about one round in three catches
  if (hit.kind === 'walker' && !hit.ref.dead) setAlight(hit.ref, true);
  else if (hit.kind === 'player' && !pvpOff(hit.ref.uid) && !hit.ref.shield) burnPlayer(hit.ref.ch, 2); // (their game rolls its own burn: from our gun's code)
  else if (hit.kind === 'cop' && hit.ref.kind === 2 && hit.ref.ch) burnPlayer(hit.ref.ch, 1.5);
  else if (hit.kind === 'veh') { const v = hit.ref; if (v !== me.veh && !v.exploded && !v.burnAt && !v.T.mil) { v.heat = (v.heat || 0) + 0.35; if (v.heat > 2.4 && !(v.driver && v.driver !== net.uid)) { v.hp = Math.min(v.hp, -v.T.hp * 0.5); v.burnAt = net.now(); v.burnBy = net.uid; v.mode = 'free'; writeVeh(v, true); } } }
  else if (hit.kind === 'ground' && now - flameGround > 900 && fires.filter((f) => f.mine).length < 3) { flameGround = now; molotovFire(p.x, W.groundHeight(p.x, p.z) + 0.05, p.z, true, 2.5); }
}
// Gunfire next to a car stuck in traffic: some drivers jump out and run, leaving the door open.
function bailOut(x, z, r) {
  for (const v of [...vehicles]) {
    if (v.mode !== 'traffic' || Math.abs(v.speed || 0) > 3 || v.T.bike || Math.hypot(v.x - x, v.z - z) > r || Math.random() > 0.35) continue;
    freeTraffic(v, true); v.npcDriver = false; v.doorOpen = 1; v.doorCloseAt = 0;
    const n = emptyCar(v), lx = Math.cos(v.h), lz = -Math.sin(v.h);
    for (let i = 0; i < Math.max(1, n); i++) spawnFleeing(v.x + lx * (i % 2 ? -1.7 : 1.7), v.z + lz * (i % 2 ? -1.7 : 1.7), Math.atan2(v.x - x, v.z - z), 0);
  }
}
// Where a bullet ends: holes and dust on walls and the ground, sparks off metal, and blood sprayed
// onto the wall or the road behind whoever got hit.
function bulletMarks(hit, d) {
  const p = hit.p;
  if (hit.kind === 'wall') fx.impact(p, W.wallNormal(p.x, p.y, p.z), 'wall');
  else if (hit.kind === 'cover') { fx.impact(p, hit.n, hit.metal ? 'metal' : 'wall'); if (hit.metal) fx.sparks(p.x, p.y, p.z, 4, hit.n.x, hit.n.z); }
  else if (hit.kind === 'ground') fx.impact(p, { x: 0, y: 1, z: 0 }, 'ground');
  else if (hit.kind === 'veh' || (hit.kind === 'cop' && hit.ref.kind !== 2)) fx.impact(p, { x: -d.x, y: -d.y, z: -d.z }, 'metal');
  else if (hit.kind === 'walker' || hit.kind === 'player' || hit.kind === 'cop' || hit.kind === 'shopper') {
    const t = W.rayBuildings(p.x, p.y, p.z, d.x, d.y, d.z, 3.5);
    if (t < 3.5) { const q = { x: p.x + d.x * t, y: p.y + d.y * t, z: p.z + d.z * t }; fx.mark('splat', q, W.wallNormal(q.x, q.y, q.z), 0.8 + Math.random() * 0.5); }
    else if (Math.random() < 0.6) { const gx = p.x + d.x * 1.5, gz = p.z + d.z * 1.5; if (W.isLand(gx, gz)) fx.mark('splat', { x: gx, y: W.groundHeight(gx, gz) + 0.03, z: gz }, { x: 0, y: 1, z: 0 }, 0.7); }
  }
}
// Melee: combat.js runs the combo (wind-up, contact, recovery, a buffered next press); a press picks who you're
// going for (the body turns and steps in during the wind-up) and meleeLand deals the blow at the contact frame.
const isLow = (wk) => wk.ch.rag || wk.ch.getUp > 0 || wk.mode === 'cower' || wk.freezeT > 0 || (wk.mode === 'surrender' && wk.giveUp && wk.giveUp !== 'cash');
function meleeTargets() {
  const L = [];
  for (const wk of walkers) if (!wk.dead) L.push({ x: wk.x, z: wk.z, ref: wk, kind: 'walker' });
  for (const u of police.cops.values()) if (u.kind === 2 && !u.dead) L.push({ x: u.x, z: u.z, ref: u, kind: 'cop' });
  for (const r of remotes.values()) if (!r.dead && !r.veh && !r.hideRoom) L.push({ x: r.x, z: r.z, ref: r, kind: 'player' });
  return L;
}
function melee(w) {
  const t = combat.meleeTarget(me.x, me.z, camYaw, meleeTargets(), 3);
  me.meleeTgt = t ? t.ref : null;
  combat.meleePress(w, !!(t && t.kind === 'walker' && isLow(t.ref)), meleeLand);
}
function meleeLand(n, mv, low) {
  const w = WEAPONS[me.weapon];
  mv = combat.weaponMove(mv, w); // (the weapon's own damage, reach and knockback)
  lastAttack = performance.now();
  const fx_ = Math.sin(me.h), fz_ = Math.cos(me.h);
  const inFront = (x, z) => { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz); return d < mv.range && (dx * fx_ + dz * fz_) / (d || 1) > 0.3; };
  const hy = low ? 0.3 : mv.react === 'head' ? 1.58 : mv.react === 'gut' ? 1.05 : 1.35;
  const landed = () => { fx.soundHit(w.kind, mv.down); combat.hitPause(mv.pause); combat.addTrauma(mv.down ? 0.38 : 0.1 + mv.dmg * 0.005); };
  const rm = STORY ? story.rage.mul() : 1; // (story mode: Flynn's rage hits six times as hard)
  if (STORY && story.melee(me.x, me.z, fx_, fz_, mv.range)) { ui.hitMarker(true); landed(); return; } // (a mission's own target)
  if (egg.melee(me.x, me.z, fx_, fz_, mv.range, mv.dmg * rm)) { landed(); return; } // (Uncle Dale's aliens)
  if (!STORY && rob.melee(me.x, me.z, fx_, fz_, mv.range)) { landed(); return; } // (a jewellery case's glass)
  for (const wk of walkers) if (!wk.dead && inFront(wk.x, wk.z)) {
    const k = hurtWalker(wk, mv.dmg * rm, fx_, fz_, { x: wk.x, y: (wk.y || 0) + hy, z: wk.z }, mv.force * (rm > 1 ? 3 : 1));
    if (!k && !wk.fair) report('assault', wk.x, wk.z); ui.hitMarker(k); landed(); // (fair: a street event's thief you're chasing down, nobody calls that in)
    if (!wk.fair && performance.now() - lastIncident > 6000) { lastIncident = performance.now(); incident(wk.x, wk.z, 'fight'); }
    return;
  }
  for (const u of police.cops.values()) if (u.kind === 2 && !u.dead && inFront(u.x, u.z)) { damageCopUnit(u, mv.dmg); landed(); return; }
  for (const r of remotes.values()) if (!r.dead && !r.veh && !r.hideRoom && !r.shield && !pvpOff(r.uid) && inFront(r.x, r.z)) { // (not a spawn-protected one: it wouldn't count)
    sendEvent('hit', { to: r.uid, dmg: r1(mv.dmg * combat.PVP_MUL), by: me.name, m: 1, hy: r1(hy), sx: r1(me.x), sy: r1(me.y + 1.4), sz: r1(me.z), ...(mv.down ? { ix: r1(fx_ * 7), iz: r1(fz_ * 7) } : {}) }); // a finisher knocks them over
    r.myHitAt = performance.now();
    combat.react(r.ch, r.h, fx_, fz_, hy, 0.6);
    report('assault', r.x, r.z); fx.blood(r.x, r.y + hy, r.z, fx_, fz_); landed(); return;
  }
  if (rm > 1) for (const v of vehicles) { // raging: fists dent cars
    const dx = v.x - me.x, dz = v.z - me.z, d = Math.hypot(dx, dz);
    if (v !== me.veh && d < v.T.len / 2 + 1.2 && (dx * fx_ + dz * fz_) / (d || 1) > 0.2) { damageVehicle(v, 35); landed(); return; }
  }
  fx.soundSwish(w.kind === 'bat'); // nothing there
}
const nadeGeo = new THREE.SphereGeometry(0.15, 6, 5), glGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8).rotateX(Math.PI / 2);
const rocketGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.8, 8).rotateX(Math.PI / 2), bottleGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.3, 8);
// g.kind: 'nade' (bounces, NADE_FUSE s fuse) | 'molotov' (smashes and burns) | 'rocket' (flies straight, blows on contact)
// | 'gl' (a launcher round: an arc, blows on contact) | 'sticky' (sticks where it lands, G sets it off)
const NADE_FUSE = 4; // 0.9.00: a longer fuse (was 2.4 s)
function spawnNade(g) {
  g.kind = g.kind || 'nade';
  g.m = g.kind === 'shell' || g.kind === 'missile' ? mil.shotMesh(g.kind) : g.kind === 'gl' ? new THREE.Mesh(glGeo, mat(0x4a5a2a)) : weaponModel(g.kind === 'rocket' ? 'rocket' : g.kind === 'molotov' ? 'molotov' : g.kind === 'sticky' ? 'sticky' : 'grenade') || new THREE.Mesh(g.kind === 'rocket' ? rocketGeo : g.kind === 'molotov' ? bottleGeo : nadeGeo, mat(g.kind === 'sticky' ? 0x8a7a5a : 0x2e7d32));
  g.m.position.set(g.x, g.y, g.z);
  if (g.kind === 'rocket' || g.kind === 'shell' || g.kind === 'missile') g.m.lookAt(g.m.position.x + g.vx, g.m.position.y + g.vy, g.m.position.z + g.vz);
  scene.add(g.m); grenades.push(g);
}
function throwGrenade(kind = 'nade') {
  me.swing = 1;
  camera.getWorldDirection(tmpDir);
  const p = handPos();
  const g = { x: p.x, y: p.y + 0.3, z: p.z, vx: tmpDir.x * 17, vy: tmpDir.y * 17 + 4, vz: tmpDir.z * 17, t: kind === 'molotov' ? 6 : kind === 'sticky' ? 600 : NADE_FUSE, mine: true, kind };
  if (kind === 'sticky') { stickies.push(g); if (stickies.length > 8) detonateSticky(stickies[0]); }
  spawnNade(g);
  sendEvent('nade', { x: r1(g.x), y: r1(g.y), z: r1(g.z), vx: r1(g.vx), vy: r1(g.vy), vz: r1(g.vz), k: kind });
}
const ROCKET_FUSE = 4; // m: a rocket passing this close to a helicopter goes off
function fireRocket() {
  me.aimT = 0.8; if (!me.veh) me.h = camYaw;
  const { o, d } = aimRay(), p = handPos();
  // out of the front of the tube, straight at whatever the crosshair is on (not parallel to the camera's line, which
  // passes half a metre to the side of the launcher)
  const hit = raycast(o, d, 300), ht = Math.min(hit.t, 300);
  const tx = o.x + d.x * ht - p.x, ty = o.y + d.y * ht - p.y, tz = o.z + d.z * ht - p.z, tl = Math.hypot(tx, ty, tz);
  const f = tl > 2 && (tx * d.x + ty * d.y + tz * d.z) / tl > 0.7 ? { x: tx / tl, y: ty / tl, z: tz / tl } : d;
  const g = { x: p.x + f.x * 0.2, y: p.y + f.y * 0.2, z: p.z + f.z * 0.2, vx: f.x * 55, vy: f.y * 55, vz: f.z * 55, t: 4, mine: true, kind: 'rocket' };
  spawnNade(g);
  sendEvent('nade', { x: r1(g.x), y: r1(g.y), z: r1(g.z), vx: r1(g.vx), vy: r1(g.vy), vz: r1(g.vz), k: 'rocket' });
  fx.muzzleFlash(p, f, 2.4);
  const rear = !me.veh && rearOf(me.ch); // the back-blast out of the back of the tube
  fx.backBlast(rear || { x: p.x - f.x * 1.1, y: p.y - f.y * 1.1, z: p.z - f.z * 1.1 }, f);
  fx.soundShot('shotgun'); shake = Math.max(shake, 0.25);
  report('gunfire'); panicNear(me.x, me.z, 40); scareTraffic(me.x, me.z, 80);
}
// ---------- 0.9.00 weapons ----------
// Grenade launcher: a round on an arc that goes off on whatever it touches
function fireLauncher() {
  me.aimT = 0.8; if (!me.veh) me.h = camYaw;
  const { o, d } = aimRay(), p = handPos();
  const hit = raycast(o, d, 120), ht = Math.min(hit.t, 120);
  const tx = o.x + d.x * ht - p.x, ty = o.y + d.y * ht - p.y, tz = o.z + d.z * ht - p.z, tl = Math.hypot(tx, ty, tz);
  const f = tl > 2 ? { x: tx / tl, y: ty / tl, z: tz / tl } : d, sp = 34;
  const g = { x: p.x + f.x * 0.3, y: p.y + f.y * 0.3, z: p.z + f.z * 0.3, vx: f.x * sp, vy: f.y * sp + Math.min(4, tl * 0.06), vz: f.z * sp, t: 4, mine: true, kind: 'gl' };
  spawnNade(g);
  sendEvent('nade', { x: r1(g.x), y: r1(g.y), z: r1(g.z), vx: r1(g.vx), vy: r1(g.vy), vz: r1(g.vz), k: 'gl' });
  fx.muzzleFlash(p, f, 1.6); fx.smokePuff(p.x, p.y, p.z, true, 0.5); fx.soundLauncher();
  me.recoil = 1; combat.shot(WEAPONS[me.weapon], aiming); me.shotSeq++; me.shot = [r1(p.x + f.x * 4), r1(p.y + f.y * 4), r1(p.z + f.z * 4)];
  report('gunfire'); panicNear(me.x, me.z, 35); scareTraffic(me.x, me.z, 70);
}
// Flamethrower: a short cone of fire. Whoever it reaches catches light (burning: they take damage for a few seconds and
// run about), cars in it cook until they burn, and the ground it plays over catches here and there.
const burning = []; // { w, t, fire, mine }
let flameGround = 0, flameHit = 0;
function setAlight(w, mine) {
  const b = burning.find((x) => x.w === w);
  if (b) { b.t = Math.max(b.t, 5); return; }
  burning.push({ w, t: 5, fire: fx.startFire(w.ch.g), mine });
  if (!w.dead && w.mode !== 'net') { flinch(w); provoke(w); }
}
// a player caught in a flamethrower's stream: flames on them for a moment (on the shooter's screen and their own)
const burnFx = new Map(); // ch -> { fire, t }
function burnPlayer(ch, t = 2.5) {
  const b = burnFx.get(ch);
  if (b) { b.t = Math.max(b.t, t); return; }
  burnFx.set(ch, { fire: fx.startFire(ch.g), t });
}
function updateBurning(dt) {
  if (incBurn) { incBurn.t -= dt; if (incBurn.t <= 0 || me.dead || me.veh) incBurn = null; else { hurtKind = 'fire'; damageMe(9 * dt, incBurn.by, incBurn.bu); } } // (an incendiary round on us: about 18 over two seconds)
  for (const [ch, b] of burnFx) { b.t -= dt; if (b.t <= 0 || !ch.g.parent) { fx.stopFire(b.fire); burnFx.delete(ch); } }
  for (let i = burning.length - 1; i >= 0; i--) {
    const b = burning[i], w = b.w; b.t -= dt;
    if (!w.dead && Math.random() < dt * 4) { if (b.mine) hurtWalker(w, 4, 0, 0, null, 0.3); else w.hp -= 4; }
    if (Math.random() < dt * 4) fx.smokePuff(w.x, (w.y || 0) + 1.6, w.z, false, 0.4);
    if (b.t <= 0 || !w.ch.g.parent || (w.dead && b.t < 3)) { fx.stopFire(b.fire); burning.splice(i, 1); }
  }
}
function fireFlame(w) {
  me.aimT = 0.8; if (!me.veh && !cover.inCover()) me.h = camYaw;
  const { o, d } = aimRay(), from = handPos(), R = w.range;
  // aim the stream from the nozzle at what the crosshair is on
  const hit = raycast(o, d, R + 4), ht = Math.min(hit.t, R + 4);
  let fx_ = o.x + d.x * ht - from.x, fy = o.y + d.y * ht - from.y, fz = o.z + d.z * ht - from.z; const fl = Math.hypot(fx_, fy, fz) || 1; fx_ /= fl; fy /= fl; fz /= fl;
  const wall = W.rayBuildings(from.x, from.y, from.z, fx_, fy, fz, R), reach = Math.min(R, wall);
  fx.flameJet(from, { x: fx_, y: fy, z: fz }, reach, 2);
  fx.soundFlame();
  me.shotSeq++; me.shot = [r1(from.x + fx_ * reach), r1(from.y + fy * reach), r1(from.z + fz * reach)];
  combat.shot(w, aiming);
  const inCone = (x, y, z) => { const dx = x - from.x, dy = y - from.y, dz = z - from.z, l = Math.hypot(dx, dy, dz); return l < reach + 0.6 && l > 0.2 && (dx * fx_ + dy * fy + dz * fz) / l > 0.9 - 0.25 / Math.max(1, l); };
  const now = performance.now(), tick = now - flameHit > 180; if (tick) flameHit = now;
  for (const wk of walkers) if (!wk.dead && inCone(wk.x, (wk.y || 0) + 1, wk.z)) { if (tick) { if (wk.mode === 'net') amb.hitMirror(wk, 6, fx_, fz, 0.5, 1); else hurtWalker(wk, 6, fx_, fz, null, 0.4); } setAlight(wk, true); }
  if (tick) {
    for (const u of police.cops.values()) if (u.kind === 2 && !u.dead && inCone(u.x, (u.y || 0) + 1, u.z)) { damageCopUnit(u, 8); if (u.ch) burnPlayer(u.ch, 2); }
    for (const r of remotes.values()) if (!r.dead && !r.veh && !r.hideRoom && !r.shield && !pvpOff(r.uid) && inCone(r.x, r.y + 1, r.z)) { sendEvent('hit', { to: r.uid, dmg: r1(9 * combat.PVP_MUL), by: me.name, m: 1, fire: 1 }); r.myHitAt = now; burnPlayer(r.ch); }
    for (const v of vehicles) if (v !== me.veh && !v.exploded && !v.burnAt && inCone(v.x, v.y + 0.8, v.z)) {
      v.heat = (v.heat || 0) + 0.18;
      if (v.heat > 2.4 && !(v.driver && v.driver !== net.uid)) { v.hp = Math.min(v.hp, -v.T.hp * 0.5); v.burnAt = net.now(); v.burnBy = net.uid; v.mode = 'free'; writeVeh(v, true); }
    }
  }
  // the ground catches where the stream lands (a few patches at most)
  if (now - flameGround > 700 && hit.kind === 'ground' && hit.t < R + 2 && fires.filter((f) => f.mine).length < 4) { flameGround = now; molotovFire(hit.p.x, W.groundHeight(hit.p.x, hit.p.z) + 0.05, hit.p.z, true, 3.5); }
  if (now - lastAttack > 1000) report('assault'); else lastAttack = now;
  panicNear(me.x, me.z, 25); scareTraffic(me.x, me.z, 40);
}
// Taser: a short-range dart that drops whoever it hits for a few seconds (no damage to speak of)
function fireTaser(w) {
  me.aimT = 0.8; if (!me.veh && !cover.inCover()) me.h = camYaw;
  const { o, d } = aimRay(), from = handPos();
  let hit = raycast(o, d, w.range + Math.hypot(from.x - o.x, from.y - o.y, from.z - o.z)); // (the range counts from the gun, not the camera behind you)
  if (Math.hypot(hit.p.x - from.x, hit.p.y - from.y, hit.p.z - from.z) > w.range + 0.5) { const l = Math.hypot(hit.p.x - from.x, hit.p.y - from.y, hit.p.z - from.z); hit = { kind: 'none', p: { x: from.x + (hit.p.x - from.x) * w.range / l, y: from.y + (hit.p.y - from.y) * w.range / l, z: from.z + (hit.p.z - from.z) * w.range / l } }; }
  fx.taserWire(from, hit.p); fx.soundTaser();
  me.shotSeq++; me.shot = [r1(hit.p.x), r1(hit.p.y), r1(hit.p.z)]; combat.shot(w, aiming);
  if (hit.kind === 'walker') {
    const wk = hit.ref, vel = { x: d.x * 1.5, y: 0.5, z: d.z * 1.5 };
    if (wk.mode === 'net') amb.hitMirror(wk, 1, d.x, d.z, 6, 1); else if (knock(wk, vel, false, 5 + Math.random() * 2)) { flinch(wk); wk.foeUid = null; }
    ui.hitMarker(false); fx.soundHitMark(false); if (!wk.fair) report('assault', wk.x, wk.z);
  } else if (hit.kind === 'player' && !pvpOff(hit.ref.uid)) { const r = hit.ref; sendEvent('hit', { to: r.uid, dmg: 1, by: me.name, m: 1, ix: r1(d.x * 2), iz: r1(d.z * 2), stun: 1 }); r.myHitAt = performance.now(); ui.hitMarker(false); }
  else if (hit.kind === 'cop' && hit.ref.kind === 2) { damageCopUnit(hit.ref, 2); }
  else if (hit.kind === 'shopper') { hurtShopper(hit.ref, 1, d.x, d.z, hit.p); }
}
// Sticky bombs: thrown, they stay where they land (on a car they ride along); G sets off every one you've placed
const stickies = [];
function detonateSticky(g) {
  const i = grenades.indexOf(g); if (i >= 0) grenades.splice(i, 1);
  const j = stickies.indexOf(g); if (j >= 0) stickies.splice(j, 1);
  scene.remove(g.m); boom(g.x, g.y, g.z, me.name, net.uid);
}
function detonateStickies() {
  if (!stickies.length) return false;
  if (me.shield > 0) dropShield(); // (setting them off ends spawn protection, like a shot)
  fx.soundUi('click');
  const list = [...stickies]; list.forEach((g, k) => setTimeout(() => { if (stickies.includes(g)) detonateSticky(g); refreshWeaponHud(); }, k * 90));
  return true;
}
// dying takes your placed sticky bombs with you (no setting them off from behind the new life's spawn protection)
function clearStickies() {
  for (const g of stickies) { scene.remove(g.m); const i = grenades.indexOf(g); if (i >= 0) grenades.splice(i, 1); }
  stickies.length = 0;
}
function dropRemoteSticky(x, y, z) { // a remote player's sticky that just went off (their boom event)
  for (let i = grenades.length - 1; i >= 0; i--) { const g = grenades[i]; if (g.kind === 'sticky' && !g.mine && Math.hypot(g.x - x, g.y - y, g.z - z) < 1.5) { scene.remove(g.m); grenades.splice(i, 1); } }
}
// burning patches left by Molotovs (and the flamethrower)
const fires = [];
function molotovFire(x, y, z, mine, t = 7) {
  const holder = new THREE.Group(); holder.position.set(x, y, z); scene.add(holder);
  fires.push({ x, y, z, t, mine, fire: fx.startFire(holder), holder });
  if (t >= 7) fx.soundBoom(distCam(x, z) * 2.5);
  scare(x, z, 25, 'attack');
  if (mine) report('assault', x, z);
}
function updateFires(dt) {
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i]; f.t -= dt;
    if (Math.random() < dt * 3) fx.smokePuff(f.x + (Math.random() - 0.5) * 3, f.y + 0.3, f.z + (Math.random() - 0.5) * 3);
    const burns = (x, z) => Math.hypot(x - f.x, z - f.z) < 3.2;
    if (!me.dead && !me.veh && burns(me.x, me.z)) damageMe(22 * dt, f.mine ? 'a Molotov' : 'a fire', '');
    if (f.mine) {
      for (const w of walkers) if (!w.dead && burns(w.x, w.z)) { w.burnT = (w.burnT || 0) + dt; if (w.burnT > 0.5) { w.burnT = 0; hurtWalker(w, 12, 0, 0, null, 1); setAlight(w, true); } }
      for (const v of vehicles) if (!v.exploded && !v.burnAt && burns(v.x, v.z) && v !== me.veh) { v.hp = Math.min(v.hp, -v.T.hp * 0.5); v.burnAt = net.now(); v.burnBy = net.uid; v.mode = 'free'; writeVeh(v, true); }
    }
    if (f.t <= 0) { fx.stopFire(f.fire); scene.remove(f.holder); fires.splice(i, 1); }
  }
}
function updateGrenades(dt) {
  updateFires(dt); updateBurning(dt);
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    if (g.kind === 'shell' || g.kind === 'missile') { if (mil.stepShot(g, dt)) { scene.remove(g.m); grenades.splice(i, 1); } continue; } // (military.js)
    if (g.kind === 'rocket') { // straight line until it hits something
      const sp = Math.hypot(g.vx, g.vy, g.vz), dx = g.vx / sp, dy = g.vy / sp, dz = g.vz / sp, step = sp * dt;
      const hit = raycast({ x: g.x, y: g.y, z: g.z }, { x: dx, y: dy, z: dz }, step);
      // a near miss on a helicopter still gets it (a proximity fuse: it's a hard shot from a moving car)
      const fuse = (x, y, z) => { const t = Math.max(0, Math.min(step, (x - g.x) * dx + (y - g.y) * dy + (z - g.z) * dz)); if (t < hit.t && Math.hypot(g.x + dx * t - x, g.y + dy * t - y, g.z + dz * t - z) < ROCKET_FUSE) { hit.t = t; hit.p = { x: g.x + dx * t, y: g.y + dy * t, z: g.z + dz * t }; } };
      if (g.mine) { for (const v of vehicles) if (v.T.heli && v !== me.veh && !v.exploded && Math.abs(v.x - g.x) < step + 6 && Math.abs(v.z - g.z) < step + 6) fuse(v.x, v.y + 1.3, v.z); for (const u of police.cops.values()) if (u.kind === 3 && !u.dead && Math.abs(u.x - g.x) < step + 6 && Math.abs(u.z - g.z) < step + 6) fuse(u.x, u.y, u.z); }
      g.t -= dt;
      if (hit.t < step || g.t <= 0) { scene.remove(g.m); grenades.splice(i, 1); if (g.mine) boom(hit.p.x, hit.p.y, hit.p.z, me.name, net.uid); else fx.explosion(hit.p.x, hit.p.y, hit.p.z); continue; }
      g.x += dx * step; g.y += dy * step; g.z += dz * step;
      g.m.position.set(g.x, g.y, g.z); g.m.lookAt(g.x + dx, g.y + dy, g.z + dz);
      if (Math.random() < 0.7) fx.smokePuff(g.x, g.y, g.z, true, 0.4);
      continue;
    }
    if (g.kind === 'gl' || (g.kind === 'sticky' && !g.stuck)) { // an arc that stops at the first thing it touches
      g.vy -= 18 * dt;
      const sp = Math.hypot(g.vx, g.vy, g.vz) || 1, dx = g.vx / sp, dy = g.vy / sp, dz = g.vz / sp, step = sp * dt;
      const hit = raycast({ x: g.x, y: g.y, z: g.z }, { x: dx, y: dy, z: dz }, step + 0.1);
      g.t -= dt;
      if (hit.t < step + 0.1 || g.t <= 0 || (!W.isLand(g.x, g.z) && g.y < W.WATER_Y)) {
        const P = hit.t < step + 0.1 ? hit.p : { x: g.x, y: g.y, z: g.z };
        if (g.kind === 'gl') { scene.remove(g.m); grenades.splice(i, 1); if (g.mine) boom(P.x, P.y, P.z, me.name, net.uid); else fx.explosion(P.x, P.y, P.z); continue; }
        g.stuck = true; g.t = g.mine ? 1e9 : 120; g.x = P.x - dx * 0.06; g.y = P.y - dy * 0.06; g.z = P.z - dz * 0.06; g.vx = g.vy = g.vz = 0; // (sticks)
        if (hit.kind === 'veh' && hit.ref) { const v = hit.ref, c = Math.cos(v.h), s2 = Math.sin(v.h), ox = g.x - v.x, oz = g.z - v.z; g.on = { v, lx: ox * c - oz * s2, lz: ox * s2 + oz * c, ly: g.y - v.y }; }
        fx.soundUi('click'); if (g.mine) refreshWeaponHud();
      } else { g.x += dx * step; g.y += dy * step; g.z += dz * step; }
      g.m.position.set(g.x, g.y, g.z); if (g.kind === 'gl') g.m.lookAt(g.x + dx, g.y + dy, g.z + dz); else g.m.rotation.x += dt * 8;
      continue;
    }
    if (g.kind === 'sticky') { // stuck: ride along with the car it's on; blink
      if (g.on) { const v = g.on.v; if (v.exploded || !vehicles.includes(v)) g.on = null; else { const c = Math.cos(v.h), s2 = Math.sin(v.h); g.x = v.x + g.on.lx * c + g.on.lz * s2; g.z = v.z - g.on.lx * s2 + g.on.lz * c; g.y = v.y + g.on.ly; } }
      g.m.position.set(g.x, g.y, g.z);
      g.blink = (g.blink || 0) + dt; if (g.blink > 0.8) { g.blink = 0; fx.muzzleFlash({ x: g.x, y: g.y + 0.06, z: g.z }, null, 0.18); }
      g.t -= dt; if (g.t <= 0) { scene.remove(g.m); grenades.splice(i, 1); const j = stickies.indexOf(g); if (j >= 0) stickies.splice(j, 1); }
      continue;
    }
    g.vy -= 18 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
    const land = W.isLand(g.x, g.z), gy = land ? W.groundHeight(g.x, g.z) + 0.07 : W.WATER_Y - 0.15;
    if (g.y < gy) {
      g.y = gy;
      if (g.kind === 'molotov') { scene.remove(g.m); grenades.splice(i, 1); fx.glass(g.x, g.y, g.z, 10); if (land) molotovFire(g.x, gy, g.z, g.mine); continue; }
      if (land) { g.vy = -g.vy * 0.35; g.vx *= 0.6; g.vz *= 0.6; } else { g.vx *= 0.2; g.vz *= 0.2; g.vy = 0; }
    }
    const p = W.pushOutCircle(g.x, g.z, 0.15);
    if (p.hit) { const vn = g.vx * p.nx + g.vz * p.nz; if (vn < 0) { g.vx -= 1.6 * vn * p.nx; g.vz -= 1.6 * vn * p.nz; } g.x = p.x; g.z = p.z; }
    g.m.position.set(g.x, g.y, g.z);
    g.t -= dt;
    if (g.t <= 0) {
      scene.remove(g.m); grenades.splice(i, 1);
      if (g.mine) boom(g.x, g.y, g.z, me.name, net.uid);
    }
  }
}

// Semi trailers (trailer.js): hooked ones follow their cab, standing ones go once nobody's near
let trailerSweepT = 0;
function trailerTick(dt) {
  trailer.tick(vehicles, dt);
  if ((trailerSweepT -= dt) <= 0) { trailerSweepT = 2; const p = me.veh || me; trailer.sweep(p.x, p.z); }
}
// tornadoes and floods (storms.js), holidays (holidays.js): what they need from here
const stormCtx = {
  now: () => net.now(), weatherAt, get me() { return { x: me.veh ? me.veh.x : me.x, y: me.veh ? me.veh.y : me.y, z: me.veh ? me.veh.z : me.z, veh: me.seat ? null : me.veh }; },
  get vehicles() { return vehicles; }, get walkers() { return walkers; },
  knockWalker: (w, vel) => knock(w, vel, false), knockMe: (vel) => (adm.god ? false : knockMe(vel)), hurtMe: (n) => damageMe(n, 'a tornado', ''),
  blast: (x, y, z, r) => blastProps(x, y, z, r, true), note: (t) => ui.flashPrompt(t),
};
const holCtx = { now: () => net.now(), get me() { return me.veh || me; }, get walkers() { return walkers; }, setProp };
// The freight train and the barges don't stop for anyone.
function trainAndBargeHits(dt) {
  if (me.dead) return;
  const px = me.veh ? me.veh.x : me.x, pz = me.veh ? me.veh.z : me.z;
  const big = [];
  for (const c of trainCars) if (c.active && Math.abs(c.x - px) < 30 && Math.abs(c.z - pz) < 30) big.push(c);
  for (const b of bargeList()) if (Math.abs(b.x - px) < 140 && Math.abs(b.z - pz) < 140) big.push(b);
  for (const b of trailer.solids(px, pz, me.veh)) big.push(b); // semi trailers, standing or on someone else's rig
  for (const o of big) {
    if (me.veh) {
      const i = me.seat ? 0 : collideVehicles(me.veh, o, false); // (a passenger's car is the driver's to collide)
      if (i > 0) { crashFx(me.veh, me.veh.hit); if (i > 6) damageVehicle(me.veh, 0.12 * (i - 4) ** 2, me.veh.hit, net.uid, true); }
    } else if (!me.ch.rag) {
      const q = pushCharOut(me.x, me.z, 0.4, o);
      if (Math.hypot(q.x - me.x, q.z - me.z) > 1e-3) {
        me.x = q.x; me.z = q.z;
        if (o.len && Math.hypot(o.vx, o.vz) > 2 && me.hitCd <= 0) { damageMe(260, 'a freight train', '', { x: o.vx * 1.5 + (q.x - o.x), y: 6, z: o.vz * 1.5 + (q.z - o.z) }); me.hitCd = 1; }
      }
    }
  }
}
// Stairwells (the rooftop helipad): a quick fade and you're there.
const fadeEl = Object.assign(document.createElement('div'), { id: 'fade' });
Object.assign(fadeEl.style, { position: 'fixed', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none', transition: 'opacity .35s', zIndex: '50' });
document.body.append(fadeEl);
function doorNear() { if (me.veh || me.dead) return null; for (const d of doors) if (Math.hypot(d.x - me.x, d.z - me.z) < 2.2 && Math.abs(d.y - me.y) < 3) return d; return null; }
function useDoor(d) {
  anim.play('door', 0.5); // push it open as the screen fades
  fadeEl.style.opacity = '1';
  setTimeout(() => { me.x = d.to.x; me.z = d.to.z; me.y = d.to.y; me.vy = 0; me.h = d.to.h; camYaw = d.to.h; fadeEl.style.opacity = '0'; }, 380);
}

// ---------- per-frame updates ----------
// Crash v (simulated here) into everything nearby. Returns the biggest hit this frame.
function collideAround(v, sliding) {
  let best = null;
  for (const o of vehicles) {
    if (o === v || o.sinkT > 0 || Math.abs(o.x - v.x) > 8 || Math.abs(o.z - v.z) > 8) continue;
    if (v.load === o || o.load === v) continue; // (the tow truck / rollback and what it's carrying)
    // a traffic car that gets hit becomes a real physics car
    if (o.mode === 'traffic') {
      const i0 = collideVehicles(v, o, false);
      if (i0 <= 0) continue;
      const pb = o.pending; o.pending = null;
      if (o.patrol && !sliding) {
        copBump(Math.max(2.1, i0), o.x, o.z); // any touch on a patrol car counts as a tap
        // (only our own traffic: a mirror of someone else's patrol car stays theirs, or they keep sending it and it
        // comes back next to the new unit)
        if (isHost && wanted.stars > 0 && !o.amb) { // it takes the call on the spot: now a police unit that chases you
          const u = adoptPatrol(o); if (pb) applyBump(o, pb);
          const hit = v.hit; if (!best || hit.imp > best.imp) best = hit;
          crashFx(v, hit); damageZone(o, hit.cp[0], hit.cp[1], hit.imp);
          if (hit.imp > 7) police.damageCop(u.id, (hit.imp - 7) * 3);
          continue;
        }
      }
      // tap: they brake, then a beat later lean on the horn and yell, or floor it out of there.
      // Anything harder knocks the car loose with the driver still in it; freeTraffic picks how they react.
      if (i0 < 4) {
        bumpTraffic(o);
        if (!o.honkCd || performance.now() > o.honkCd) { o.honkCd = performance.now() + 2500; setTimeout(() => { if (o.mode !== 'traffic' || !o.ag) return; if (Math.random() < 0.3) o.ag.panicT = 4 + Math.random() * 3; else honkYell(o); }, 600 + Math.random() * 900); }
      }
      else { freeTraffic(o, false, i0); if (pb) applyBump(o, pb); o.alarmUntil = Math.max(o.alarmUntil || 0, performance.now() / 1000 + 45); } // knocked loose: hazards on (pileups)
    } else {
      const pushable = !o.driver || o.driver === net.uid;
      if (collideVehicles(v, o, pushable) <= 0) continue;
      if (o.patrol && !sliding) copBump(v.hit.imp, o.x, o.z);
      if (pushable) { o.mode = 'free'; o.localSim = true; } else flushBump(o);
    }
    const hit = v.hit, i = hit.imp;
    if (!best || i > best.imp) best = hit;
    crashFx(v, hit);
    if (i > 6) {
      damageZone(v, hit.cp[0], hit.cp[1], i);
      damageVehicle(o, 0.07 * Math.max(0, i - 6) ** 2 * (v.T.mass / o.T.mass) ** 0.5, { cp: hit.cp, imp: i }, net.uid, true);
    } else if (!o.driver) writeVeh(o);
  }
  for (const u of police.cops.values()) {
    if (u.kind > 1 || Math.abs(u.v.x - v.x) > 8 || Math.abs(u.v.z - v.z) > 8) continue;
    const i = collideVehicles(v, u.v, false);
    if (i <= 0) continue;
    flushBump(u.v);
    const hit = v.hit;
    if (!best || i > best.imp) best = hit;
    crashFx(v, hit);
    damageZone(u.v, hit.cp[0], hit.cp[1], i);
    if (!sliding && i > 7) damageCopUnit(u, (i - 7) * 3, 'ramcop'); else if (!sliding) copBump(i, u.v.x, u.v.z);
  }
  v.hit = best;
  return best ? best.imp : 0;
}

// (a car that had a shared record (shot at, say: cj.bulletHit writes one) loses it: it's a police unit now, drawn from
// the cop snapshot, and the record left behind came back as a second cruiser on the other screens and after a reload)
function adoptPatrol(v) {
  const i = vehicles.indexOf(v); if (i >= 0) vehicles.splice(i, 1); vehById.delete(v.id);
  if (v.fst?.cell) dropVehFast(v.fst.cell, v.id);
  v.fst = null;
  if (v.lastWrite || v.fullAt || v.netRec) { removeVehicle(v.id); pendingVeh.delete(v.id); farVeh.delete(v.id); }
  return police.adoptCar(v, net.uid);
}
// A cruiser the host just made out of its traffic (adoptPatrol) arrives in the cop snapshot: our mirror of that patrol
// car (ambnet.js) becomes the unit, so there aren't two of it on the same spot.
function claimPatrol(x, z) {
  let best = null, bd = 4;
  for (const v of vehicles) { if (!v.patrol || !v.amb || v.mode !== 'traffic' || v === me.veh) continue; const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = v; } }
  if (!best) return null;
  const i = vehicles.indexOf(best); if (i >= 0) vehicles.splice(i, 1); vehById.delete(best.id);
  best.amb = null; best.patrol = false; best.fst = null; amb.released(best.id);
  return best;
}
// Traffic: local to each player (see traffic.js). Cars stop for anyone in front of them unless that
// person is wanted or just attacked someone, and pull over for police chasing a suspect.
const allCars = [];
function updateTraffic(dt, tSec) {
  const nowP = performance.now();
  const obs = [];
  if (playing && !me.dead && !me.veh && !(wanted.stars > 0 || nowP - lastAttack < 15000)) obs.push({ x: me.x, z: me.z, r: 0.5, person: true, vx: me.vx || 0, vz: me.vz || 0 });
  for (const r of remotes.values()) {
    if (r.dead || r.hideRoom || r.vehObj || r.stars > 0 || nowP - (r.lastShot || -1e9) < 15000) continue;
    obs.push({ x: r.x, z: r.z, r: 0.5, person: true });
  }
  for (const w of walkers) if (!w.dead && w.mode !== 'gone') { const k = dt > 0 && w.tvx !== undefined ? 1 / dt : 0, vx = k ? (w.x - w.tvx) * k : 0, vz = k ? (w.z - w.tvz) * k : 0; w.tvx = w.x; w.tvz = w.z; obs.push({ x: w.x, z: w.z, r: 0.45, person: true, fixed: w.mode === 'fixed', vx: Math.abs(vx) < 12 ? vx : 0, vz: Math.abs(vz) < 12 ? vz : 0 }); } // (where they're heading: traffic brakes for someone about to step out)
    else if (w.dead && w.mode !== 'gone') obs.push({ x: w.x, z: w.z, r: 0.9, hl: 1, h: w.dead.h || 0, body: true }); // a body in the road: stop, honk, go round
  for (const d of fx.debrisList) obs.push({ x: d.m.position.x, z: d.m.position.z, r: 0.6 });
  for (const c of closedCrossings()) obs.push({ x: c.x, z: c.z, r: c.e.width / 2 + 1, hl: 4, h: c.rh + Math.PI / 2 });
  for (const c of trainCars) if (c.active) obs.push({ x: c.x, z: c.z, r: 1.6, hl: c.len / 2, h: c.h });
  allCars.length = 0; allCars.push(...vehicles);
  const sirens = [];
  const chase = wanted.stars > 0 || [...remotes.values()].some((r) => r.stars > 0);
  for (const u of police.cops.values()) if (u.kind < 2 && !police.isDown(u)) { allCars.push(u.v); if (chase && u.kind === 0 && u.target) sirens.push({ x: u.v.x, z: u.v.z }); }
  for (const v of vehicles) if (v.T.siren && v.sirenOn) sirens.push({ x: v.x, z: v.z });
  const fxp = me.veh ? me.veh.x : me.x, fzp = me.veh ? me.veh.z : me.z;
  camera.getWorldDirection(tmpDir);
  const q = activeQuality, night = weather.night > 0.5;
  const count = Math.round((q === 'low' ? 12 : q === 'medium' ? 30 : 42) * (night ? 0.6 : 1));
  const patrols = wanted.stars > 0 ? 0 : Math.round((q === 'low' ? 1 : q === 'medium' ? 2 : 3) * (night ? 1.5 : 1));
  const camV = { x: camera.position.x, z: camera.position.z, fx: tmpDir.x, fz: tmpDir.z }, F = amb.foci(), follow = amb.mirroring();
  F[0].cam = camV;
  tickTraffic(dt, { x: fxp, z: fzp }, camV, obs, sirens, tSec, { radius: q === 'low' ? 200 : q === 'medium' ? 260 : 320, count: follow || skyOnly ? 0 : count, night, patrols: follow || skyOnly ? 0 : patrols, foci: F });
  // once you're wanted, the nearest patrol car out on the streets takes the call (one at a time, while the response is short)
  if (wanted.stars > 0 && isHost) {
    let best = null, bd = 420;
    for (const v of traffic) { const d = v.patrol && v.mode === 'traffic' ? Math.hypot(v.x - fxp, v.z - fzp) : 1e9; if (d < bd) { bd = d; best = v; } }
    if (best && police.wantsUnit(net.uid)) adoptPatrol(best);
  }
  updateSignals(tSec);
}

// beyond this distance a car is drawn as a simple instanced silhouette
const farCarDist = () => (activeQuality === 'low' ? 45 : activeQuality === 'medium' ? 70 : 95) * (weather.night > 0.5 ? 1.6 : 1);
function updateVehicles(dt, tSec, nowMs) {
  applyNetSnapshots(dt);
  updateTraffic(dt, tSec);
  farCarsBegin();
  const FAR = farCarDist(), cx = camera.position.x, cz = camera.position.z;
  for (const v of vehicles) {
    const head = v.mesh.userData.driverHead;
    if (v.mode === 'traffic') {
      if (head) head.visible = true;
    } else {
      if (head) {
        head.visible = (!!v.driver || !!v.npcDriver) && !v.exploded;
        // a driver whose car got knocked loose reacts once it has come to rest
        if (v.npcDriver && v.npcOutT > 0 && Math.abs(v.speed || 0) < 1 && me.enter?.v !== v) {
          v.npcOutT -= dt;
          if (v.npcOutT <= 0) driverReacts(v);
        }
        if (v.driver && v.headFor !== v.driver) {
          v.headFor = v.driver;
          const look = v.driver === net.uid ? me.look : net.players[v.driver]?.c;
          if (Array.isArray(look)) { const L = normLook(look); head.material = mat(SKIN_TONES[L[3]]); }
        }
      }

      if (v === me.veh && !me.seat) { /* driven in updatePlayer */ }
      else if (v.towedBy) { /* on a rollback's deck: placed by carryLoad */ }
      else if (v.localSim) {
        const wi = stepVehicle(v, {}, dt);
        if (v.T.heli) heliCrash(v, wi);
        else if (v.T.plane) planeCrash(v, wi);
        if (v.hit && wi > 6) { crashFx(v, v.hit); damageZone(v, v.hit.cp[0], v.hit.cp[1], wi, v.hit.ly); }
        collideAround(v, true);
        if (Math.hypot(v.vx, v.vz) < 0.3 && Math.abs(v.frV || 0) + Math.abs(v.fpV || 0) < 0.2 && !(v.air > 0)) { v.localSim = false; v.vx = v.vz = 0; writeVeh(v, true); }
        else writeVeh(v);
      } else if (v.tgt) followNet(v, dt);
    }
    if (v.burnAt && !v.exploded) {
      if (!v.fire) v.fire = fx.startFire(v.mesh);
      if (nowMs - v.burnAt > 12000 && (v.burnBy === net.uid || (isHost && nowMs - v.burnAt > 16000))) explodeVehicle(v);
    }
    if (v.exploded && !v.charred) {
      v.charred = true; fx.stopFire(v.fire); v.fire = null; charVehicle(v); if (v.mesh.userData.neon) v.mesh.userData.neon.visible = false; // no neon glow under a burnt-out shell
      if (v.T.heli) { const rt = v.mesh.userData.rotor; if (rt) rt.visible = false; fx.wreckDebris(v.x, v.y, v.z, v.vx || 0, v.vz || 0); v.fire = fx.startFire(v.mesh); }
      else if (v.T.plane || v.T.tank) { fx.wreckDebris(v.x, v.y, v.z, v.vx || 0, v.vz || 0); if (!(v.sinkT > 0)) v.fire = fx.startFire(v.mesh); if (v.T.tank) mil.blowTurret(v); } // a burning wreck
    }
    if (v.exploded && me.veh === v && !exposedIn(v) && !me.dead) damageMe(1e4, nameOf(v.burnBy || v.hitBy), v.burnBy || v.hitBy || ''); // nobody walks away from that (cars too since 2026-12-07: you had a burning car's 12 s to get out)
    if (v.T.heli && !v.exploded && v.hp <= 0 && v.air > 0 && Math.random() < 0.7) fx.smokePuff(v.x - Math.sin(v.h) * 2, v.y + 2, v.z - Math.cos(v.h) * 2, false, 0.9); // going down: black smoke
    if (v.doorCloseAt && performance.now() > v.doorCloseAt) { v.doorOpen = 0; v.doorCloseAt = 0; }
    const dl = v.mesh.userData.parts && v.mesh.userData.parts.doorL;
    if (dl) { v.doorAng = (v.doorAng || 0) + ((v.doorOpen ? 1.15 : 0) - (v.doorAng || 0)) * Math.min(1, dt * 9); dl.rotation.y = -v.doorAng; }
    if (v.doorSeat || v.doorAngS) seatDoor(v, dt);
    v.mesh.position.set(v.x, v.y, v.z);
    v.mesh.rotation.y = v.h;
    const isFar = v !== me.veh && !v.fire && Math.hypot(v.x - cx, v.z - cz) > FAR && farCarAdd(v);
    v.mesh.visible = !isFar;
    if (isFar) continue;
    const body = v.mesh.userData.body;
    animateWheels(v, dt, Math.abs(v.x - camera.position.x) < 40 && Math.abs(v.z - camera.position.z) < 40 ? W.groundHeight : null); // (close up: each tyre follows the road under it)
    vfx.vehicleFx(v, dt, v === me.veh || v.localSim || v.mode === 'service' ? 1 : v.tgt && v.driver ? 2 : 0); // skid marks, tyre smoke, dust, spray, a boat's wake
    if (v.T.bike && v.driver && v.tgt && !v.localSim && v !== me.veh) { // someone else's bike: lean from how it turns, their wheelie from the bits
      v.tilt = (v.tilt || 0) + (clamp(-Math.atan2((v.w || 0) * (v.speed || 0), 9.8) * 0.9, -0.65, 0.65) - (v.tilt || 0)) * Math.min(1, dt * 6);
      v.wh = (v.wh || 0) + ((v.netWh || 0) - (v.wh || 0)) * Math.min(1, dt * 8);
    }
    body.rotation.z = v.T.bike ? (v.driver ? v.tilt : v.dock ? 0 : 0.3) : v.T.boat ? v.tilt || 0 : 0;
    body.rotation.x = v.T.boat || v.T.heli ? v.pitch || 0 : v.air > 0.05 ? clamp(-(v.vy || 0) * 0.025, -0.35, 0.35) + (v.gp || 0) : v.gp || 0;
    if (v.T.bike) { // a wheelie (or a stoppie) pivots on the back (front) wheel
      const p = v.driver ? v.wh || 0 : 0, piv = (p >= 0 ? -1 : 1) * v.T.len * 0.32;
      body.rotation.x -= p; body.position.y = Math.abs(piv * Math.sin(p)); body.position.z = piv * (1 - Math.cos(p));
    }
    // cars: ground slope + weight transfer / suspension (sr, sp, sy) + tipping over (fr, fp), lifted onto the lowest corner
    if (v.T.jet) mil.milVisual(v, body, dt);
    else if (v.T.plane) planeVisual(v, body, dt);
    else if (!v.T.bike && !v.T.heli && !v.T.boat) {
      body.rotation.set((v.gp || 0) + (v.sp || 0) + (v.fp || 0), 0, (v.gr || 0) + (v.sr || 0) + (v.fr || 0));
      body.position.y = (v.sy || 0) + tipLift(v.T, v.fr, v.fp);
      if (v.T.tank) mil.milVisual(v, body, dt); else animateDamage(v, dt);
    }
    if (v.T.heli) { body.rotation.z = v.tilt || 0; const rt = v.mesh.userData.rotor, tr = v.mesh.userData.tailrotor, k = v.driver || v.y > 0.5 ? (v.hp > 0 ? 32 : 14) : 0; if (rt && !v.exploded) rt.rotation.y += dt * k; if (tr && !v.exploded) tr.rotation.x += dt * k * 4.5; }
    if (v.hp < v.T.hp * 0.35 && !v.exploded && (v.hp > 0 || Math.random() < 0.6) && Math.abs(v.x - camera.position.x) < 120 && Math.abs(v.z - camera.position.z) < 120) { if (v.T.heli || v.T.plane || v.T.boat) fx.damageSmoke(v); else vfx.engineSmoke(v, dt); }
  }
}

function updatePlayer(dt) {
  const px = me.x, pz = me.z;
  voidTick(dt);
  if (me.ch.rag || me.dead || me.rag || me.enter) { combat.meleeCancel(); cover.leave(); }
  if (me.ch.rag || me.dead || me.rag || me.enter || me.exitStep || me.veh || me.sky || me.swim || adm.fly) me.fallTop = null; // (a fall on foot starts afresh)
  if (me.ch.rag) {
    // ragdolled: the body is physics-driven; we just follow it
    const p = ragPos(me.ch); me.x = p.x; me.z = p.z; me.y = underY(p.x, p.z, p.y);
    if (me.bail && p.y - me.y < 1.1) landFall(me.y); // (down from a helicopter)
    me.ch.g.visible = true; me.moveSpeed = 0;
    if (me.dead && performance.now() - me.deadAt > 5200) beginRespawn();
    me.vx = (me.x - px) / dt; me.vz = (me.z - pz) / dt;
    return;
  }
  if (me.dead) {
    me.deadT = 5 - (performance.now() - me.deadAt) / 1000;
    animateCharacter(me.ch, dt, { dead: true });
    me.ch.g.visible = true;
    placeCharacter(me.ch, me.x, me.y, me.z, me.h);
    if (me.deadT <= 0) beginRespawn();
    return;
  }
  if (me.busted) { // hands up while they cuff you (bustMe)
    animateCharacter(me.ch, dt, { handsUp: true }); me.ch.g.visible = true;
    placeCharacter(me.ch, me.x, me.y, me.z, me.h); me.vx = me.vz = 0; me.moveSpeed = 0;
    return;
  }
  me.cd -= dt; me.hitCd -= dt; me.aimT = Math.max(0, me.aimT - dt); lastDt = dt;
  if (me.shield > 0 && !paused) { me.shield -= dt; if (me.shield <= 0) dropShield(); else shieldHud(); }
  combat.tickMelee(dt);
  if (me.reloadT > 0) {
    me.reloadT -= dt;
    if (me.reloadT <= 0) { const w = WEAPONS[me.weapon], a = ammoOf(me.weapon), n = UNLIMITED_AMMO ? w.mag - a.mag : Math.min(w.mag - a.mag, a.res); a.mag += n; takeRes(a, n); refreshWeaponHud(); }
  }
  myAct = anim.update(dt); // the action playing now (src/anim.js), if any
  me.ch.g.visible = !me.hidden; // (hidden: a story cut-scene somewhere he isn't)
  if (me.enter) { enterUpdate(dt); me.vx = (me.x - px) / dt; me.vz = (me.z - pz) / dt; me.moveSpeed = 3; return; }
  if (me.exitT > 0 && me.veh) { // still sat: push the door open
    const v = me.veh;
    me.exitT -= dt;
    stepVehicle(v, { handbrake: true }, dt);
    me.x = v.x; me.z = v.z;
    const p = seatPos(v, 0);
    me.ch.g.position.set(p.x, p.y, p.z); me.ch.g.rotation.set(0, v.h, 0);
    myAct = { n: exitAct(v), k: 0.3 * (1 - me.exitT / 0.4), side: 1 };
    animateCharacter(me.ch, dt, { act: myAct });
    if (me.exitT <= 0) { ejectMe(); me.exitStep = { v, from: p, to: { x: me.x, y: me.y, z: me.z }, h0: v.h, t: 0 }; v.doorCloseAt = performance.now() + 1200; }
    return;
  }
  if (me.exitStep) { exitStep(dt); me.vx = (me.x - px) / dt; me.vz = (me.z - pz) / dt; return; }
  if (me.rag) { ragdollUpdate(dt); me.vx = (me.x - px) / dt; me.vz = (me.z - pz) / dt; return; }
  if (me.swing > 0) me.swing = Math.max(0, me.swing - dt * 3);
  const still = adm.frozen ? 0 : 1; // frozen by an admin: no moving or shooting
  const pm = gamepad.move(me.veh && !me.seat ? 'drive' : 'foot'); // (a controller's stick / triggers)
  const fwd = still * clamp((keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + pm.fwd, -1, 1);
  const side = still * clamp((keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + pm.side, -1, 1);
  if (me.seat) rideUpdate(dt); else if (me.veh) { if (!modshop.drive(me.veh, dt) && !propcut.drive(me.veh, dt)) driveUpdate(dt, fwd, side); } else if (propcut.walk(dt)) { /* your door's cut-scene walks you (propcut.js) */ } else if (me.sky) skyStep(dt, fwd, side); else if (adm.fly) flyUpdate(dt, fwd, side); else if (me.swim && !me.move && !anim.busy()) swimStep(dt, fwd, side); else footUpdate(dt, fwd, side);
  if (!me.veh) { me.vx = (me.x - px) / dt; me.vz = (me.z - pz) / dt; }
  unstickTick(dt, fwd, side);
  const w = WEAPONS[me.weapon];
  // the minigun winds up while you hold the trigger (or aim) and only fires once it's up to speed
  if (w.spin) {
    const want = live() && still && !me.dead && !me.swim && (mouseDown || aiming);
    me.spin = clamp((me.spin || 0) + (want ? dt / (w.spinUp || 0.55) : -dt / 1.1), 0, 1); fx.soundSpin(me.spin);
    const bm = me.ch.held?.userData.barrels; if (bm) bm.rotation.z += dt * me.spin * 40;
  } else if (me.spin) { me.spin = 0; fx.soundSpin(0); }
  const wantFire = live() && still && (w.auto ? mouseDown : clicked) && (!w.spin || me.spin >= 1);
  // a click a moment before the gun is ready again still fires when it is (it used to be dropped: fast clicking a
  // pistol or the shotgun swallowed shots)
  if (clicked && (w.auto || w.melee || !live() || performance.now() - clickAt > 250)) clicked = false;
  if (wantFire && w.melee && cover.active()) cover.leave(); // a punch from cover: step out and throw it
  if (me.veh && (me.veh.T.jet || me.veh.T.tank) && !me.seat) { if (live() && still && !me.dead) milFire(dt); } // the jet's cannon, the tank's gun (military.js)
  else if (me.veh && me.veh.T.tank && me.seat === 1) { // the tank's roof machine gun
    if (live() && still && !me.dead && mouseDown) { if (me.shield > 0) dropShield(); const p = mil.tankMG(me.veh, dt); if (p) { me.shotSeq++; me.shot = [r1(p.x), r1(p.y), r1(p.z)]; combat.shot(WEAPONS[me.weapon], false); } }
    clicked = false;
  }
  else if (wantFire && (me.cd <= 0 || w.melee) && !me.dead && !me.swim && !me.sky && !(me.veh && w.melee)) {
    clicked = false;
    // at a low frame rate an automatic still fires at its real rate: the shots due this frame all go (up to 3)
    let n = 0;
    do { fire(w); n++; } while (w.auto && n < 3 && me.cd <= 0 && mouseDown && !me.dead && me.reloadT <= 0 && ammoOf(me.weapon).mag > 0);
  }
  if (me.veh || me.swim || me.dead || !w.melee) combat.meleeCancel();
  if (me.veh && me.swim) { me.swim = false; swim.reset(); } // climbed into a boat from the water
  // a long fall with a parachute on your back (left over from an aircraft): skydive, so you can pull it
  if (me.hasChute && !me.sky && !me.veh && !me.swim && !me.grounded && !me.move && !adm.fly && !me.dead && me.vy < -9 && sky.heightAbove(me.x, me.y, me.z) > 25) sky.start(me, me.vx, me.vy, me.vz);
  if (!me.swim && !(me.veh && me.veh.sinkT > 0)) swim.state.breath = Math.min(1, swim.state.breath + dt / 3.5); // air again
}
let lastDt = 1 / 60;
// spawn protection: SPAWN_SHIELD seconds untouchable after every spawn and respawn; firing any weapon ends it at once
const SPAWN_SHIELD = 30;
function shieldHud() { const el = document.getElementById('shieldTag'); if (!el) return; el.hidden = !(me.shield > 0); if (me.shield > 0) el.textContent = `Spawn protection ${Math.ceil(me.shield)}`; }
function dropShield() { me.shield = 0; shieldHud(); if (me.ch) me.ch.g.visible = true; }
// Under the map (Dain, 2026-12-18: "people are able to get under the map and hide from their contract"): more than 4 m
// under the raw ground and in no room (property rooms, the casino, the vault, mod shops are all built down there on
// purpose). The contract clock stops while you're down there (bounty.js ctx.hiding), and after 1.5 s you're put back
// on the ground close by, on foot or with the car you're driving: whatever got you there (a fall through a seam, a
// ragdoll, a car wedged under the road), unstick.js skips falls, swims and cars in the air.
let voidT = 0;
function underMap() {
  if (!playing || STORY || me.dead || respawning || adm.fly || interior.room || modshop.active() || propcut.active()) return false;
  const v = me.veh, x = v ? v.x : me.x, z = v ? v.z : me.z, y = v ? v.y : me.y;
  if (!Number.isFinite(y) || !W.tiles.has(`${Math.floor(x / 200)}_${Math.floor(z / 200)}`)) return false; // (the ground isn't loaded: can't tell)
  return y < W.terrainHeight(x, z) - 4;
}
function voidTick(dt) {
  if (groundSnapT > 0) { // (just placed by a fade: preloadFade)
    groundSnapT -= dt;
    if (!me.veh && !me.swim && !me.rag && !me.ch?.rag && !interior.room && !me.dead && W.isLand(me.x, me.z)) { const g = W.groundHeight(me.x, me.z); if (me.y < g - 0.05) { me.y = g; me.vy = Math.max(0, me.vy || 0); } }
  }
  voidT = underMap() ? voidT + dt : 0;
  if (voidT < 1.5 || me.rag || me.ch?.rag) return; // (a ragdoll lands first: it's put back once it's up)
  voidT = 0;
  const v = !me.seat && me.veh;
  if (me.seat) return; // (a passenger goes where the driver's car goes: the driver's game puts it back)
  const x = v ? v.x : me.x, z = v ? v.z : me.z, at = W.standSpot(x, z, [], undefined) || { x, z }, gy = W.groundHeight(at.x, at.z);
  if (v) { v.x = at.x; v.z = at.z; v.y = gy + 0.2; v.vx = v.vz = v.vy = v.speed = v.w = 0; v.air = 0; me.x = v.x; me.z = v.z; me.y = v.y; writeVeh(v, true); }
  else { if (me.swim) { me.swim = false; swim.reset(); } me.x = at.x; me.z = at.z; me.y = gy + 0.05; me.vy = me.vx = me.vz = 0; me.grounded = true; me.fallTop = null; } // (a swimmer under dry land: out of the water too)
  unstick.reset();
  console.warn('under the map: put back on the ground', Math.round(x), Math.round(z));
}
// stuck in the ground, or boxed in with every way out blocked: back onto open ground close by (unstick.js)
function unstickTick(dt, fwd, side) {
  const v = !me.seat && me.veh;
  if (me.dead || me.seat || interior.room || propcut.active() || modshop.active() || me.rag || me.swim || me.sky || adm.fly || me.move || me.enter || me.exitStep || (!v && !me.grounded)
    || (v && (v.T.boat || v.T.heli || v.T.plane || v.air > 0 || v.sinkT > 0 || v.exploded))) { unstick.reset(); return; }
  const at = unstick.tick(dt, v ? { car: true, x: v.x, y: v.y, z: v.z, h: v.h, len: v.T.len, wid: v.T.wid, try: fwd } : { car: false, x: me.x, y: me.y, z: me.z, h: me.h, try: fwd || side ? 1 : 0 });
  if (!at) return;
  if (v) { v.x = at.x; v.z = at.z; v.y = at.y; v.vx = v.vz = v.vy = v.speed = v.w = 0; v.air = 0; me.x = v.x; me.z = v.z; writeVeh(v, true); }
  else { me.x = at.x; me.z = at.z; me.y = at.y; me.vy = me.vx = me.vz = 0; }
}

// ANI-03: a driver braces in a crash: a sudden loss of speed (a wall, another car) holds the arms locked for a moment
function braceOf(v, dt) {
  const sp = Math.abs(v.speed || 0), was = v.braceSp ?? sp;
  v.braceSp = sp;
  if (was - sp > 5.5 && was > 7) v.braceT = Math.min(1, 0.5 + (was - sp) / 20);
  if (!(v.braceT > 0)) return 0;
  v.braceT = Math.max(0, v.braceT - dt * 1.3);
  return Math.min(1, v.braceT * 1.6);
}
// ANI-03: how you get in, by the vehicle's shape (pose.js acts; the old carIn for an ordinary car)
function entryAct(v) {
  const T = v.T;
  if (T.boat) return 'boatIn';
  if (T.hgt < 1.32) return 'carInLow';
  if (T.hgt > 1.85) return 'carInHigh';
  return 'carIn';
}
const exitAct = (v) => (v && !v.T.boat && v.T.hgt > 1.85 ? 'carOutHigh' : 'carOut');
// a passenger's door swings open and shut like the driver's (seat 1 front right, 2 rear left, 3 rear right)
const SEAT_DOOR = [null, ['doorR', 1], ['doorL2', -1], ['doorR2', 1]];
function seatDoor(v, dt) {
  if (v.doorSeatAt && performance.now() > v.doorSeatAt) v.doorSeatAt = 0;
  const sd = SEAT_DOOR[v.doorSeat], d = sd && v.mesh.userData.parts?.[sd[0]];
  if (!d) { v.doorSeat = 0; v.doorAngS = 0; return; }
  v.doorAngS = (v.doorAngS || 0) + ((v.doorSeatAt ? 1.1 : 0) - (v.doorAngS || 0)) * Math.min(1, dt * 9);
  if (!v.doorSeatAt && v.doorAngS < 0.01) { v.doorAngS = 0; d.rotation.y = 0; v.doorSeat = 0; return; }
  d.rotation.y = sd[1] * v.doorAngS;
}
// Out of the seat: swing the legs out, stand up beside the car (turning toward the door and back), then shove it shut.
function exitStep(dt) {
  const e = me.exitStep;
  e.t += dt;
  const k = Math.min(1, e.t / 0.7), u = k * k * (3 - 2 * k);
  if (keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD') ? k > 0.6 : false) e.t = 0.7; // in a hurry: cut it short
  me.x = e.from.x + (e.to.x - e.from.x) * u; me.z = e.from.z + (e.to.z - e.from.z) * u; me.y = e.from.y + (e.to.y - e.from.y) * u;
  me.h = e.h0 + Math.PI / 2 * Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.7;
  myAct = { n: exitAct(e.v), k: 0.3 + 0.7 * k, side: 1 };
  me.moveSpeed = 0; me.vy = 0;
  me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, me.h, 0);
  animateCharacter(me.ch, dt, { act: myAct });
  if (k >= 1) { me.exitStep = null; me.h = e.h0; e.v.doorCloseAt = performance.now() + 220; anim.play('shutStand', 0.5, { lock: false }); }
}

// Thrown out of a car: tumble, bounce, lie there, get up.
function launchMe(v, vx, vy, vz) {
  me.veh = null;
  me.exitT = 0;
  if (v.driver === net.uid) { v.driver = ''; v.localSim = true; writeVeh(v, true); }
  const f = { x: Math.sin(v.h), z: Math.cos(v.h) };
  // start at the windshield, not past the bumper (that's inside whatever you hit)
  me.x = v.x + f.x * v.T.len * 0.2; me.z = v.z + f.z * v.T.len * 0.2; me.y = v.y + 1.2; me.h = v.h;
  // the body mesh was left where you got in: move it here first, the ragdoll is built from its matrix
  me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, v.h, 0); me.ch.g.visible = true;
  syncPhysics(me.x, me.z); // ground/walls exist only near the last sync point; a fast car can outrun it
  if (!knockMe({ x: vx, y: vy, z: vz }, 2.6)) me.rag = { t: 2.6, vx, vy, vz, spin: 8 + Math.random() * 5, landed: false };
  fx.glass(me.x, me.y, me.z, 20);
  ui.announce('THROUGH THE WINDSHIELD', '', '#ff5e5b');
  damageMe(Math.min(70, Math.hypot(vx, vz) * 1.4), 'a windshield', '');
}
function ragdollUpdate(dt) {
  const r = me.rag;
  r.t -= dt;
  r.vy -= 20 * dt;
  me.x += r.vx * dt; me.y += r.vy * dt; me.z += r.vz * dt;
  const p = W.pushOutCircle(me.x, me.z, 0.4, me.y);
  if (p.hit) { me.x = p.x; me.z = p.z; r.vx *= -0.3; r.vz *= -0.3; damageMe(8, 'a wall', ''); }
  const land = W.isLand(me.x, me.z, me.y), gy = underY(me.x, me.z, me.y); // (a roof holds you; off its edge you drop)
  if (me.y <= gy) {
    if (r.vy < -5) { fx.blood(me.x, gy + 0.3, me.z, r.vx * 0.1, r.vz * 0.1, 6); fx.soundHit(); }
    if (me.bail) landFall(gy);
    me.y = gy; r.vy = Math.abs(r.vy) > 3 ? -r.vy * 0.3 : 0; r.vx *= 0.55; r.vz *= 0.55; r.spin *= 0.5; r.landed = true;
    if (!land) { me.swim = true; r.t = Math.min(r.t, 0.1); }
  }
  me.ch.g.position.set(me.x, me.y, me.z);
  me.ch.g.rotation.y = Math.atan2(r.vx, r.vz) || me.ch.g.rotation.y;
  if (r.landed && Math.hypot(r.vx, r.vz) < 2) animateCharacter(me.ch, dt, { dead: true });
  else { me.ch.body.rotation.x += r.spin * dt; me.ch.body.position.y = 0.6; }
  if (me.dead) return;
  if (r.t <= 0) { me.rag = null; me.ch.body.rotation.set(0, 0, 0); me.ch.body.position.y = 0; me.vy = 0; me.h = me.ch.g.rotation.y; }
}

// ---------- skydiving and the parachute (src/parachute.js) ----------
function pullChute() {
  if (!me.sky || me.dead || !me.hasChute) return;
  if (!sky.pull(me, sky.paletteOf(net.uid))) return;
  me.hasChute = false; act.chuteBought(false);
  fx.soundChute();
}
function endSky() {
  const s = me.sky; if (!s) return;
  sky.drop(s.rig, s.vx, s.vz);
  me.sky = null; me.netPose = 0; me.netPitch = 0; me.netK = 0;
  fx.emitSelf('sky', 'amb_wind', 0);
  me.ch.g.rotation.set(0, me.h, 0); me.ch.g.position.set(me.x, me.y, me.z);
}
function skyStep(dt, fwd, side) {
  cover.leave(); me.crouch = false; aiming = false; me.lockOn = null;
  if (myAct) { anim.stop(); myAct = null; }
  if (clicked && live() && me.sky.mode === 'free') pullChute(); // (left click pulls it too)
  const r = sky.step(dt, me, { fwd, side });
  const s = me.sky;
  if (performance.now() - lastMouse > 1200) camYaw += angDiff(camYaw, me.h) * Math.min(1, dt * 1.2); // the camera swings in behind
  const spd = Math.hypot(s.vx, s.vy, s.vz);
  fx.emitSelf('sky', 'amb_wind', s.mode === 'free' ? Math.min(1.6, spd / 30) : 0.35, s.mode === 'free' ? 0.8 + spd / 90 : 0.8);
  me.vy = s.vy; me.grounded = false; me.moveSpeed = 0;
  [me.netPose, me.netPitch, me.netK] = sky.netFields(me);
  if (r) { skyLand(r, s); return; }
  anim.holdProps(me.ch, null);
  animateCharacter(me.ch, dt, { ...s.pose, weapon: 'none', wmodel: null });
  sky.place(me.ch, s.rig, me.x, me.y, me.z, me.h, s.bank, s.k);
}
function skyLand(r, s) {
  const open = r.mode === 'chute' && s.k > 0.7;
  endSky();
  if (!STORY) act.landed(me.x, me.z, open && r.land !== 'wall' && (r.land === 'water' || !(r.impact > 9 || Math.hypot(s.vx, s.vz) > 15))); // (a BASE jump's landing ring: src/activities)
  if (r.land === 'water') {
    me.y = W.SWIM_Y; me.swim = true; swim.enter(me, Math.max(-9, -r.impact));
    if (!open && r.impact > 28) damageMe((r.impact - 28) * 11, 'a fall', '');
    return;
  }
  if (r.land === 'wall') { // into a wall: the canopy folds, down you go
    syncPhysics(me.x, me.z); me.bail = { y0: me.y };
    damageMe(Math.max(8, (r.impact - 6) * 5), 'a wall', '');
    if (!me.dead && !knockMe({ x: -s.vx * 0.3, y: s.vy, z: -s.vz * 0.3 }, 2.5)) me.rag = { t: 2.5, vx: -s.vx * 0.3, vy: s.vy, vz: -s.vz * 0.3, spin: 4, landed: false };
    return;
  }
  me.y = r.gy; me.vy = 0;
  const hard = open ? r.impact > 9 || Math.hypot(s.vx, s.vz) > 15 : r.impact > 7;
  if (!hard) { me.grounded = true; fx.footstep('grass', 1.4); fx.soundBodyFall(me.x, me.z); return; } // touchdown
  syncPhysics(me.x, me.z);
  me.ch.g.position.set(me.x, me.y, me.z);
  const imp = { x: s.vx * 0.5, y: 1, z: s.vz * 0.5 };
  damageMe(open ? (r.impact - 6) * 6 : (r.impact - 6) * 6, 'a fall', '', null);
  if (me.dead) return;
  if (!knockMe(imp, 2.4)) me.rag = { t: 2.4, vx: imp.x, vy: 0, vz: imp.z, spin: 6, landed: true };
}

// Landing on your feet after a drop of h metres (walked off a roof, jumped off a wall): from 5 m it hurts, like a long
// drop from a helicopter (landFall), from 7 m it also knocks you flat. True when you're down (dead or ragdolled).
function footFall(h) {
  if (h > 3.2 && !adm.god) me.limpUntil = performance.now() + Math.min(14000, (h - 2.5) * 2500); // (RAG-02: a long drop lands hurt: limping a while)
  if (!(h > 5) || adm.god) return false;
  fx.soundBodyFall(me.x, me.z);
  damageMe((h - 4) * 10, 'a fall', '');
  if (me.dead) return true;
  if (h < 7) return false;
  syncPhysics(me.x, me.z);
  if (!knockMe({ x: me.vx * 0.3 || 0, y: 0.5, z: me.vz * 0.3 || 0 }, 2)) me.rag = { t: 1.6, vx: 0, vy: 0, vz: 0, spin: 3, landed: true };
  return true;
}
// Space in front of something: climb onto a low roof or wall top, or vault over a car / low wall.
// (Phase 10, ANI-02: people/ledge.js finds the ledge, decides vault / climb and checks the landing is clear)
function tryClimb() {
  const m = findLedge(W, { x: me.x, y: me.y, z: me.z, h: me.h }, vehicles, pushCharOut);
  if (!m) return false;
  // onto a top: only one the feet code will stand on afterwards (a collision box with no floor under it would drop you back)
  if (m.kind === 'climb' && underY(m.to.x, m.to.z, m.to.y) < m.to.y - 0.25) return false;
  me.move = { kind: m.kind, t: 0, dur: m.dur, from: { x: me.x, y: me.y, z: me.z }, to: m.to, peak: m.peak };
  return true;
}
// Dodge, counter and stealth takedown (Phase 10, ANI-04; people/brawl.js)
function dodgeKey() {
  if (me.veh || me.dead || me.swim || me.sky || me.move || me.ch.rag || me.rag || !me.grounded || anim.busy() || cover.active()) return false;
  const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), sd = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const cx = Math.sin(camYaw), cz = Math.cos(camYaw);
  return brawl.tryDodge(cx * f - cz * sd, cz * f + cx * sd);
}
brawl.initBrawl({
  me: () => me,
  canFight: () => playing && !me.veh && !me.dead && !me.swim && !me.ch.rag && !me.rag && !me.move && !!WEAPONS[me.weapon]?.melee && !interior.room?.own,
  down: () => me.dead || !!me.ch.rag || !!me.rag,
  play: (n, dur) => anim.play(n, dur),
  foeNear: (r) => { for (const w of walkers) if (!w.dead && !w.ch.rag && (w.mode === 'hostile' || w.mode === 'brawl') && Math.hypot(w.x - me.x, w.z - me.z) < r) return w; for (const rr of remotes.values()) if (!rr.dead && !rr.veh && Math.hypot(rr.x - me.x, rr.z - me.z) < r && WEAPONS[rr.weapon]?.melee) return rr; return incomingSwing()?.f || null; },
  incoming: () => incomingSwing(),
  counterHit: (f) => { counterHit(f); fx.soundSwish(false); },
  counterLand: (f) => { if (f.dead) return; const fx_ = Math.sin(me.h), fz_ = Math.cos(me.h); const k = hurtWalker(f, 22 * (STORY ? story.rage.mul() : 1), fx_, fz_, { x: f.x, y: (f.y || 0) + 1.58, z: f.z }, 5); ui.hitMarker(k); fx.soundHit('fist', true); combat.hitPause(0.07); combat.addTrauma(0.3); },
  // right behind someone who hasn't seen you: their back to you, within r
  behindTarget: (r) => {
    let best = null, bd = r;
    for (const w of walkers) {
      if (!unaware(w) || w.evOwned) continue;
      const dx = w.x - me.x, dz = w.z - me.z, d = Math.hypot(dx, dz);
      if (d > bd || d < 0.2) continue;
      if ((dx * Math.sin(w.h) + dz * Math.cos(w.h)) / d < 0.55) continue; // (they face away from us)
      if ((dx * Math.sin(camYaw) + dz * Math.cos(camYaw)) / d < 0.3) continue; // (and we look at them)
      best = { walker: w, x: w.x, z: w.z, h: w.h }; bd = d;
    }
    if (best || STORY) return best;
    for (const rr of remotes.values()) { // another player: same rules, their heading from the state
      if (rr.dead || rr.veh || rr.hideRoom || rr.shield || pvpOff(rr.uid) || rr.ch?.rag) continue;
      const dx = rr.x - me.x, dz = rr.z - me.z, d = Math.hypot(dx, dz);
      if (d > bd || d < 0.2 || (dx * Math.sin(rr.h) + dz * Math.cos(rr.h)) / d < 0.55) continue;
      best = { remote: rr, x: rr.x, z: rr.z, h: rr.h }; bd = d;
    }
    return best;
  },
  grab: (w, h) => grab(w, h),
  stepMe: (dx, dz) => { const ox = me.x, oz = me.z; me.x += dx; me.z += dz; const p = W.pushOutCircle(me.x, me.z, 0.4, me.y); if (p.hit) { me.x = p.x; me.z = p.z; } if (!interior.room && W.walledAt(me.x, me.z) > me.y + 1) { me.x = ox; me.z = oz; } },
  placeMe: (x, z, h) => { const p = W.pushOutCircle(x, z, 0.4, me.y); if (!p.hit && !(!interior.room && W.walledAt(x, z) > me.y + 1)) { me.x = x; me.z = z; } me.h = h; },
  // the takedown lands: a townsperson goes down for a long count; a player gets a normal capped melee hit with a knockdown
  takedownLand: (D) => {
    const fx_ = Math.sin(D.h), fz_ = Math.cos(D.h);
    lastAttack = performance.now();
    if (D.w && !D.w.dead) {
      const w = D.w; w.mode = 'daze'; w.modeT = 0;
      hurtWalker(w, 30, fx_, fz_, { x: w.x, y: (w.y || 0) + 1.5, z: w.z }, 1);
      if (!w.dead && !w.ch.rag) knock(w, { x: fx_ * 1.5, y: 0.3, z: fz_ * 1.5 }, false, 7 + Math.random() * 3);
      fx.soundHit('fist', true); combat.addTrauma(0.25); ui.hitMarker(w.dead);
      if (!w.fair && Math.random() < 0.35) report('assault', w.x, w.z); // (quiet: only sometimes seen)
    } else if (D.r && !D.r.dead && !D.r.veh && Math.hypot(D.r.x - me.x, D.r.z - me.z) < 2.2) {
      const r = D.r;
      sendEvent('hit', { to: r.uid, dmg: r1(30 * combat.PVP_MUL), by: me.name, m: 1, hy: 1.5, sx: r1(me.x), sy: r1(me.y + 1.4), sz: r1(me.z), ix: r1(fx_ * 7), iz: r1(fz_ * 7) }); // (their hitCap still applies)
      r.myHitAt = performance.now();
      fx.soundHit('fist', true); combat.addTrauma(0.25); report('assault', r.x, r.z);
    }
  },
});
function footUpdate(dt, fwd, side) {
  brawl.tickBrawl(dt); // a dodge / counter / takedown playing (people/brawl.js)
  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (anim.busy() && !me.move) { // an action holds you: doors, the counter, a seat, a minigame
    const sitting = anim.playing('sit') || anim.playing('stool');
    if (sitting && (fwd || side || me.sitAt?.bench?.broken)) standUp_(); // (a car took the bench out)
    else {
      if (me.sitAt) { me.x = me.sitAt.x; me.z = me.sitAt.z; me.h = me.sitAt.h; }
      me.moveSpeed = 0; me.vy = 0; me.netPose = 0; me.netK = 0;
      me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, me.h, 0);
      anim.holdProps(me.ch, myAct);
      animateCharacter(me.ch, dt, { ...anim.poseFields(myAct), weapon: 'none', wmodel: null });
      return;
    }
  }
  // mid-climb / mid-vault: the move drives you, no steering
  if (me.move) {
    const m = me.move; m.t += dt;
    const k = Math.min(1, m.t / m.dur), e = k * k * (3 - 2 * k);
    me.x = m.from.x + (m.to.x - m.from.x) * (m.kind === 'climb' ? Math.max(0, (k - 0.55) / 0.45) : e);
    me.z = m.from.z + (m.to.z - m.from.z) * (m.kind === 'climb' ? Math.max(0, (k - 0.55) / 0.45) : e);
    me.y = m.kind === 'climb' ? m.from.y + (m.to.y - m.from.y) * Math.min(1, k / 0.6) : m.from.y + (m.to.y - m.from.y) * e + Math.sin(k * Math.PI) * Math.max(0.3, m.peak - Math.max(m.from.y, m.to.y));
    me.vy = 0; me.moveSpeed = 0;
    me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, me.h, 0);
    me.netPose = m.kind === 'climb' ? 8 : 16; me.netK = Math.round(k * 100) / 100;
    animateCharacter(me.ch, dt, m.kind === 'climb' ? { climb: k } : { vault: k });
    if (k >= 1) { me.move = null; me.grounded = true; }
    return;
  }
  if (cover.active() && !me.swim && coverStep(dt, fwd, side)) return;
  const crouch = !!me.crouch && !me.swim;
  const mv = combat.meleeNow(); // throwing a punch / swinging: feet mostly planted
  const bag = !STORY && (heist.heavy() || cheist.heavy()); // (a heist cash bag: slower, no sprint)
  const speed = (me.swim ? 2.6 : aiming ? 2.6 : crouch ? 2.0 : sprint && !bag ? 8 * drugs.sprintMul() : 4.5) * (bag ? 0.82 : 1) * (me.swim ? 1 : storms.wadeMul(me.x, me.z, me.y)) * adm.speed * (STORY ? story.rage.speed() : 1) * (mv ? combat.meleeMoveScale() : 1) * (me.swim ? 1 : (WEAPONS[me.weapon].heavy || 1) * (WEAPONS[me.weapon].mod?.move || 1));
  if (sprint && crouch && fwd) me.crouch = false;
  const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  let mx = Math.sin(camYaw) * fwd + rx * side, mz = Math.cos(camYaw) * fwd + rz * side;
  const ml = Math.hypot(mx, mz);
  if (ml > 0) { mx /= ml; mz /= ml; }
  if (ml > 0 && drunk.lvl > 0.15 && !me.swim) { const d = wobble(dt) * 0.6; [mx, mz] = [mx + mz * d, mz - mx * d]; } // drunk: weave sideways
  const wk = WEAPONS[me.weapon].kind;
  const aimPose = wk === 'gun' && !me.swim && (aiming || me.aimT > 0 || me.robAim); // (holding up a store: gun on the clerk)
  let lunge = 0;
  if (mv) { // face who you're hitting (or where you look) and step in during the wind-up
    const t = me.meleeTgt && !me.meleeTgt.dead ? me.meleeTgt : null;
    const tx = t ? t.x - me.x : Math.sin(camYaw), tz = t ? t.z - me.z : Math.cos(camYaw);
    me.h += angDiff(me.h, Math.atan2(tx, tz)) * Math.min(1, dt * 22);
    const info = combat.moveInfo(mv.n);
    if (combat.meleeWindup() && t && Math.hypot(tx, tz) > 1.05) lunge = (info.lunge / (info.dur * info.hit)) * dt;
  } else if (ml > 0 || aimPose || me.swing > 0) {
    const target = me.robFace != null && !(me.swing > 0) ? me.robFace : aimPose || me.swing > 0 ? camYaw : Math.atan2(mx, mz);
    me.h += angDiff(me.h, target) * Math.min(1, dt * 12);
  }
  const ox = me.x, oz = me.z;
  me.x += mx * speed * dt + Math.sin(me.h) * lunge; me.z += mz * speed * dt + Math.cos(me.h) * lunge;
  // walls of earth: steep steps block you (but you can climb out of the river onto the bank)
  if (!interior.room && ((W.offMap(me.x, me.z) && !W.offMap(ox, oz)) || (W.isLand(me.x, me.z, me.y) && W.surfaceHeight(me.x, me.z, me.y) - me.y > (me.swim ? 1.9 : 0.7)))) { me.x = ox; me.z = oz; } // (already off the map, say out of an aircraft: free to walk, so you can get back)
  const p = W.pushOutCircle(me.x, me.z, 0.4, me.y);
  me.x = p.x; me.z = p.z;
  const pushers = [...vehicles];
  for (const u of police.cops.values()) if (u.kind < 2) pushers.push(u.v);
  for (const v of pushers) {
    if (Math.abs(v.x - me.x) > 5 || Math.abs(v.z - me.z) > 5) continue;
    const before = { x: me.x, z: me.z };
    const q = pushCharOut(me.x, me.z, 0.4, v);
    me.x = q.x; me.z = q.z;
    const moved = Math.hypot(q.x - before.x, q.z - before.z) > 1e-4;
    const vs = Math.hypot(v.vx || 0, v.vz || 0);
    if (moved && vs > 6 && me.hitCd <= 0 && (v.mode === 'traffic')) { damageMe(vs * 2.5, 'traffic', '', { x: v.vx * 0.8, y: 3.5, z: v.vz * 0.8 }); me.hitCd = 1; }
  }
  // never through a wall into a building (a sharp corner at a low frame rate, a car shoving you): stay where you were
  if (!interior.room && W.walledAt(me.x, me.z) > me.y + 1 && !(W.walledAt(ox, oz) > me.y + 1)) { me.x = ox; me.z = oz; }
  const land = !!interior.room || W.isLand(me.x, me.z, me.y); // (off a bridge you fall past the deck into the river)
  const wasAir = !me.grounded;
  if (me.fallTop == null || Math.abs(me.y - (me.fallPrev ?? me.y)) > 3) me.fallTop = me.y; // (a teleport isn't a fall)
  me.vy -= 20 * adm.gravity * dt;
  me.y += me.vy * dt;
  if (land) {
    me.swim = false;
    const gh = standHeight(me.x, me.z, me.y, interior.room ? interior.room.y : W.surfaceHeight(me.x, me.z, me.y), me.climb ??= {}, Math.hypot(me.x - ox, me.z - oz)); // roofs count when you're on them; a model's floors, stairs and porches (modelfloors.js)
    if (me.y <= gh + 0.05 && me.vy <= 0) { me.y = gh; me.vy = 0; me.grounded = true; } else me.grounded = false;
    if (me.grounded && wasAir && footFall(me.fallTop - gh)) { me.fallTop = null; return; } // off a roof or a wall: it hurts, a big one knocks you down
    if (me.grounded && keys.has('Space') && !me.move) { if (!tryClimb()) { me.vy = 6.5 * adm.jump; me.grounded = false; me.crouch = false; } }
  } else {
    if (me.y <= W.SWIM_Y) { const vy = me.vy; me.y = W.SWIM_Y; me.vy = 0; me.swim = true; me.crouch = false; cover.leave(); swim.enter(me, vy); } // in: src/swim.js takes over
    me.grounded = false;
  }
  me.fallTop = me.grounded || me.swim ? me.y : Math.max(me.fallTop, me.y); me.fallPrev = me.y;
  me.moveSpeed = ml > 0 ? speed : 0;
  // footsteps: twice per walk cycle, a sound for the ground under you
  if (me.grounded && ml > 0) {
    const ph = Math.floor((me.ch.walk || 0) / Math.PI);
    if (ph !== me.stepPh) {
      me.stepPh = ph;
      const cls = interior.room ? 'wood' : W.classAt(me.x, me.z), onRoof = W.buildingKindAt(me.x, me.z) >= 0 && me.y > W.groundHeight(me.x, me.z) + 1;
      const kind = weather.snow > 0.4 && !interior.room ? 'snow' : weather.wet > 0.6 ? 'water' : onRoof ? 'metal' : cls === W.C.lawn || cls === W.C.park || cls === W.C.wood ? 'grass' : 'concrete';
      fx.footstep(kind, sprint ? 1.3 : 1);
    }
  }
  me.ch.g.visible = true;
  me.ch.g.position.set(me.x, me.y, me.z);
  me.ch.g.rotation.set(0, me.h, 0);
  const wpn = WEAPONS[me.weapon];
  me.recoil = Math.max(0, (me.recoil || 0) - dt * 8);
  me.netPose = ((crouch && !aimPose) ? 1 : 0) | (me.reloadT > 0 ? 4 : 0); me.netPitch = aimPose ? Math.round(-camPitch * 57) : 0; me.netK = 0;
  // the phone: thumbing it in front of you, or held to your ear on a call (stacks with walking)
  if (phone.isOpen() && !myAct) myAct = { n: phone.inCall() ? 'call' : 'phone', k: 0, side: 1 };
  if (myAct && me.moveSpeed > 0 && !anim.busy() && myAct.n !== 'phone' && myAct.n !== 'call') { anim.stop(); myAct = null; } // walking off cancels a small action
  anim.holdProps(me.ch, myAct);
  animateCharacter(me.ch, dt, { ...anim.poseFields(myAct), crouch: crouch && !aimPose, speed: aimPose ? Math.min(me.moveSpeed, 3) : me.moveSpeed, aim: aimPose, swim: me.swim,
    melee: me.swim ? null : mv, swing: me.swing > 0 ? 1 - me.swing : 0, // (swing: a grenade throw)
    moveRel: aimPose && ml > 0 ? angDiff(me.h, Math.atan2(mx, mz)) : 0, aimYaw: aimPose && me.robFace == null ? angDiff(me.h, camYaw) : 0,
    weapon: me.swim ? 'none' : wk, wmodel: me.swim ? null : wpn.model, rifle: wpn.long, recoil: me.recoil, reload: me.reloadT > 0 ? 1 - me.reloadT / (me.reloadDur || combat.reloadTime(wpn)) : 0, pitch: aimPose ? -camPitch * 57 : 0, carry: !aimPose && wpn.long, air: me.grounded || me.swim || me.move ? null : me.vy, limp: performance.now() < (me.limpUntil || 0) && !aimPose && !me.swim });
}

// In cover (src/cover.js works out where you are along it and how far you've popped out); false = you just left it.
function coverStep(dt, fwd, side) {
  const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  let mx = Math.sin(camYaw) * fwd + rx * side, mz = Math.cos(camYaw) * fwd + rz * side;
  const ml = Math.hypot(mx, mz); if (ml > 0) { mx /= ml; mz /= ml; }
  const wpn = WEAPONS[me.weapon], wk = wpn.kind;
  const r = cover.update(dt, { x: me.x, y: me.y, z: me.z, mx, mz, cfx: Math.sin(camYaw), cfz: Math.cos(camYaw), aiming: aiming || !!me.robAim, gun: wk === 'gun', jump: keys.has('Space') });
  if (r.left) {
    if (r.x !== undefined) { me.x = r.x; me.z = r.z; }
    if (r.vault) { me.h = r.h; tryClimb(); }
    return false;
  }
  me.x = r.x; me.z = r.z;
  const aimPose = !!r.aimOut;
  me.h += angDiff(me.h, aimPose ? camYaw : r.h) * Math.min(1, dt * 14);
  const gh = standHeight(me.x, me.z, me.y, interior.room ? interior.room.y : W.surfaceHeight(me.x, me.z, me.y), me.climb ??= {}, 0.05);
  me.y = gh; me.vy = 0; me.grounded = true;
  me.moveSpeed = r.speed;
  me.recoil = Math.max(0, (me.recoil || 0) - dt * 8);
  me.netPose = me.reloadT > 0 ? 4 : 0; me.netPitch = aimPose ? Math.round(-camPitch * 57) : 0; me.netK = 0;
  me.ch.g.visible = true; me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, me.h, 0);
  if (myAct && !anim.busy() && myAct.n !== 'phone' && myAct.n !== 'call') { anim.stop(); myAct = null; }
  anim.holdProps(me.ch, myAct);
  animateCharacter(me.ch, dt, { ...anim.poseFields(myAct), ...r.pose, speed: r.speed, aim: aimPose, aimYaw: aimPose && me.robFace == null ? angDiff(me.h, camYaw) : 0,
    weapon: wk, wmodel: wpn.model, rifle: wpn.long, recoil: me.recoil, reload: me.reloadT > 0 ? 1 - me.reloadT / (me.reloadDur || combat.reloadTime(wpn)) : 0, pitch: aimPose ? -camPitch * 57 : 0 });
  return true;
}
// In the water (src/swim.js does the strokes, diving, breath and climbing out).
function swimStep(dt, fwd, side) {
  cover.leave(); me.crouch = false; aiming = false; me.lockOn = null;
  const r = swim.update(dt, me, { fwd, side, camYaw, camPitch: camPitch - 0.22, sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'), up: keys.has('Space'), down: keys.has('KeyC') });
  me.x = r.x; me.y = r.y; me.z = r.z; me.h = r.h; me.vy = 0; me.grounded = false; me.moveSpeed = r.speed;
  if (r.drown) drownMe(r.drown);
  me.netPose = 0; me.netK = 0; me.netPitch = 0;
  me.ch.g.visible = true; me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, me.h, 0);
  if (myAct && !anim.busy()) { anim.stop(); myAct = null; }
  anim.holdProps(me.ch, null);
  if (r.out) { me.swim = false; me.grounded = true; animateCharacter(me.ch, dt, { speed: 0, weapon: 'none', wmodel: null }); return; }
  if (r.climb !== undefined) { me.netPose = 8; me.netK = Math.round(r.climb * 100) / 100; animateCharacter(me.ch, dt, { climb: r.climb }); return; }
  animateCharacter(me.ch, dt, { ...r.pose, speed: r.speed, weapon: 'none', wmodel: null });
}
// out of breath underwater: armor doesn't help
function drownMe(d) {
  if (me.dead || adm.god) return;
  sinceHurt = 0;
  me.hp -= d; me.lastBy = 'drowning'; me.lastByUid = '';
  if (Math.random() < 0.08) ui.flashHurt();
  if (me.hp <= 0) die();
}
// the view under the water: murky green-brown, short sight, no sky, sound muffled
const UNDER_COL = new THREE.Color(0x335a4c);
let riverBed = null; // a muddy floor under you while diving (the map has no mesh under open water)
function waterView() {
  const c = camera.position, uw = playing && c.y < W.WATER_Y - 0.05 && !W.isLand(c.x, c.z) && !interior.room;
  scene.userData.sky.visible = !uw;
  if (uw) {
    scene.fog.color.copy(UNDER_COL); scene.background.copy(UNDER_COL); scene.fog.near = 0.5; scene.fog.far = 26;
    if (!riverBed) { riverBed = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x5a5638 })); riverBed.receiveShadow = false; scene.add(riverBed); }
    riverBed.position.set(c.x, W.terrainHeight(c.x, c.z) - 0.03, c.z);
  }
  if (riverBed) riverBed.visible = uw;
  fx.setUnderwater(uw);
}
// admin noclip: fly where the camera looks, through everything. Space up, Shift down, Ctrl fast.
function flyUpdate(dt, fwd, side) {
  const sp = (keys.has('ControlLeft') || keys.has('ControlRight') ? 60 : 18) * adm.speed, cp = Math.cos(camPitch);
  const up = (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0);
  me.x += (Math.sin(camYaw) * cp * fwd - Math.cos(camYaw) * side) * sp * dt;
  me.z += (Math.cos(camYaw) * cp * fwd + Math.sin(camYaw) * side) * sp * dt;
  me.y = Math.max(W.SWIM_Y - 30, me.y + (-Math.sin(camPitch) * fwd + up) * sp * dt);
  me.vy = 0; me.h = camYaw; me.swim = false; me.grounded = false; me.move = null; me.moveSpeed = 0; me.netPose = 0; me.netK = 0;
  me.ch.g.visible = true; me.ch.g.position.set(me.x, me.y, me.z); me.ch.g.rotation.set(0, me.h, 0);
  animateCharacter(me.ch, dt, { speed: 0, weapon: WEAPONS[me.weapon].kind, wmodel: WEAPONS[me.weapon].model });
}
// the tank's roof gun follows the crosshair: whatever the camera's ray meets (or 300 m out)
function aimRoofGun(v, dt) {
  const { o, d } = aimRay(), hit = raycast(o, d, 400, v), t = hit.kind === 'none' ? 300 : Math.max(8, hit.t);
  mil.aimMG(v, o.x + d.x * t, o.y + d.y * t, o.z + d.z * t, dt);
}
// the jet and the tank's weapons and gear, each frame you drive one (military.js)
function milFire(dt) {
  const v = me.veh;
  if (mouseDown && me.shield > 0) dropShield(); // (firing ends spawn protection, like a gun)
  if (v.T.tank) { if (mouseDown) mil.tankFire(v); return; }
  if (mouseDown) mil.jetCannon(v, dt, mil.lock.cand); else mil.jetCannonStop(v);
}
function milDrive(v, dt) {
  if (v.T.tank) { mil.aimTurret(v, camYaw, camPitch, dt); mil.tankTick(v, dt); }
  else { mil.jetTick(v, dt); mil.updateLock(v, dt); }
}
// ---- the rollback (flatbed tow truck): back up slowly into a vehicle and it winches onto the deck; G sets it down
// behind (Dain 2026-12-11). The load rides on the deck as a shared record with no driver, so everyone sees it carried.
const DECK_Y = 1.12; // the deck's top over the ground (assets/src/cars3.py rollback_body; checked side-on 2026-12-11)
const towable = (o, v) => o !== v && !o.exploded && !o.towedBy && !o.driver && !o.npcDriver && o.mode !== 'traffic' && !o.show && !o.T.heli && !o.T.plane && !o.T.boat && !o.T.mil && !o.T.bus && o.T.len <= 7.2 && !(o.load) && o.ti !== V.ROLLBACK && o.ti !== V.TOW;
function rollback(v) {
  if (v.load) { if (!vehById.has(v.load.id) || v.load.exploded) dropLoad(v, true); else carryLoad(v); return; }
  if (!(v.speed < -0.3 && v.speed > -4.5)) return; // (reversing slowly)
  const bx = v.x - Math.sin(v.h) * (v.T.len / 2), bz = v.z - Math.cos(v.h) * (v.T.len / 2); // the deck's tail
  for (const o of vehicles) {
    if (!towable(o, v) || Math.abs(o.x - bx) > 10 || Math.abs(o.z - bz) > 10) continue;
    const a = angDiff(v.h, o.h), fwdIn = Math.abs(a) < 0.6, revIn = Math.abs(Math.abs(a) - Math.PI) < 0.6;
    if (!fwdIn && !revIn) continue; // (lined up nose or tail first, more or less)
    const ex = o.x + Math.sin(o.h) * (o.T.len / 2) * (fwdIn ? 1 : -1), ez = o.z + Math.cos(o.h) * (o.T.len / 2) * (fwdIn ? 1 : -1); // its end facing the deck
    if (Math.hypot(ex - bx, ez - bz) > 1.6) continue;
    { const own = o.owner || (othersCar(o) ? remoteOwner(o.id) : ''); if (own && !crews.allowed(own, 'car')) { ui.flashPrompt(crews.mate(own) ? "That's a crewmate's car" : "That's an ally's car"); return; } } // (crew settings)
    v.load = o; o.towedBy = v.id; o.towRev = revIn; o.tgt = null; o.localSim = false; o.mode = 'free'; o.vx = o.vz = o.speed = 0;
    o.stolenOnce = true; o.keep = true;
    v.speed = 0; v.vx = v.vz = 0;
    fx.soundCrunch?.(0.25, 0, o.x, o.z); ui.flashPrompt(`${o.T.name} ${v.ti === V.TOW ? 'hooked' : 'loaded'}`);
    carryLoad(v);
    towNotice(o, 0);
    return;
  }
}
function carryLoad(v) {
  if (v.ti === V.TOW) return hangLoad(v);
  const o = v.load, T = v.T, dz = -T.len / 2 + Math.max(o.T.len / 2 - 0.5, 1.9); // its back end at the deck's tail
  o.h = v.h + (o.towRev ? Math.PI : 0); o.x = v.x + Math.sin(v.h) * dz; o.z = v.z + Math.cos(v.h) * dz; o.y = v.y + DECK_Y;
  o.vx = v.vx; o.vz = v.vz; o.speed = 0; o.pitch = v.pitch || 0; o.roll = 0; o.air = 0; o.tgt = null;
  writeVeh(o);
}
// the tow truck (Dain 2026-12-14): the same back-up-and-hook, but the car hangs off the wheel-lift by one end and rolls
// behind on the other (front end hooked when it's lined up nose to the truck, else the back)
function hangLoad(v) {
  const o = v.load, back = v.T.len / 2 + o.T.len / 2 - 0.35, x = v.x - Math.sin(v.h) * back, z = v.z - Math.cos(v.h) * back;
  o.h = v.h + (o.towRev ? Math.PI : 0); o.x = x; o.z = z;
  o.y = W.groundHeight(x, z, v.y + 2) + 0.28;
  o.gp = (o.towRev ? 1 : -1) * Math.atan2(0.6, o.T.len); // (the hooked end up: three.js x-rotation, +z is the car's front)
  o.vx = v.vx; o.vz = v.vz; o.speed = 0; o.roll = 0; o.air = 0; o.tgt = null;
  writeVeh(o);
}
// a player's car towed by someone else: tell its owner (on hooking up, and where it was left)
function towNotice(o, left) {
  if (!net.online || STORY) return;
  const own = o.owner || (othersCar(o) ? remoteOwner(o.id) : '');
  if (!own || own === net.uid) return;
  sendEvent('towed', { to: own, n: o.T.name, by: me.name, left: left ? 1 : 0, x: Math.round(o.x), z: Math.round(o.z) });
}
const remoteOwner = (id) => { const tag = /^a([A-Za-z0-9]{1,28})_d/.exec(id)?.[1]; return tag ? Object.keys(net.players).find((u) => u.replace(/[^A-Za-z0-9]/g, '').slice(0, 28) === tag) || '' : ''; };
function gotTowed(e) {
  const by = String(e.by || 'Someone').slice(0, 24), n = String(e.n || 'car').slice(0, 30);
  if (e.left) { ui.addFeed(`🚚 ${by} dropped your ${n} off. It's marked on your map.`); waypoint = { x: +e.x || 0, z: +e.z || 0 }; gpsRoute = null; routeT = 0; return; }
  ui.announce('YOUR CAR WAS TOWED', `${by} hooked up your ${n}`, '#ff9f1a'); fx.soundLock?.(true);
  ui.addFeed(`🚚 ${by} is towing your ${n}`);
}
function dropLoad(v, quiet = false) {
  const o = v.load; v.load = null; if (!o) return;
  o.towedBy = null;
  if (!vehById.has(o.id) || o.exploded) return;
  const back = v.T.len / 2 + o.T.len / 2 + 0.8, x = v.x - Math.sin(v.h) * back, z = v.z - Math.cos(v.h) * back;
  o.x = x; o.z = z; o.y = W.groundHeight(x, z, v.y + 2); o.vx = o.vz = o.speed = 0;
  o.gp = 0;
  writeVeh(o, true);
  if (!quiet) { fx.soundThud?.(2); ui.flashPrompt(`${o.T.name} set down`); towNotice(o, 1); }
  setTimeout(() => { if (o.personal === undefined) o.keep = false; }, 120000);
}
function driveUpdate(dt, fwd, side) {
  const v = me.veh;
  const pre = { vx: v.vx, vz: v.vz, speed: v.speed };
  const shift = keys.has('ShiftLeft') || keys.has('ShiftRight');
  // gas and brake read separately so holding both does a burnout
  const ps = gamepad.sticks(), padOn = gamepad.active();
  const gas = keys.has('KeyW') || keys.has('ArrowUp') || (padOn && ps.rt > 0.08), brk = keys.has('KeyS') || keys.has('ArrowDown') || (padOn && ps.lt > 0.08);
  const gasK = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : ps.rt, brkK = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : ps.lt; // (a trigger: part throttle / part brake)
  v.preSp = Math.hypot(v.vx, v.vz); // (breakables.hitByCar: the speed going into a gas pump, before its box stops the car)
  const imp = stepVehicle(v, { throttle: gas ? cj.gas(v) * gasK : 0, brake: brk ? brkK : 0, steer: drunkSteer(dt, -side), handbrake: !v.T.heli && !v.T.plane && keys.has('Space'), nitro: shift && !v.T.heli && !v.T.plane, up: keys.has('Space'), down: shift }, dt);
  if (v.T.heli && heliCrash(v, imp)) return;
  if (v.fenced && (v.T.heli || v.T.plane) && !(performance.now() < (v.fenceNote || 0))) { v.fenceNote = performance.now() + 5000; ui.flashPrompt('Edge of the map: turn back'); } // (vehicles.js airFence)
  if (v.T.jet || v.T.tank) milDrive(v, dt);
  if (v.ti === V.ROLLBACK || v.ti === V.TOW) rollback(v);
  if (!cj.engine(v, dt, gas)) engineSound(v, v.burnout ? 1 : fwd, dt); // (hotwiring: cranking and sparks instead)
  // the suspension bottoming out (and the view jolting) on a landing; a boat slapping down off a wave
  if (v.landed > 3.5 && !v.T.heli && !v.T.plane && !v.T.boat) { fx.soundThud(v.landed); shake = Math.max(shake, Math.min(0.35, v.landed * 0.02)); }
  if (v.T.boat && v.slam > 0.3 && v.slamHeard !== v.slam) { v.slamHeard = v.slam; fx.soundSplash(Math.min(1, v.slam * 0.8), 0); shake = Math.max(shake, v.slam * 0.12); }
  fx.setRoll(v.T.heli || v.T.plane || v.T.boat || v.air > 0 || v.upset ? 0 : Math.abs(v.speed || 0), v.surf || 1, !v.T.bike && !v.T.convertible && !v.T.atv);
  // a wheelie held past the balance point: over the back, and you're off
  if (v.T.bike && v.looped && !v.T.ebike) { v.looped = false; v.wh = 0; v.whV = 0; ejectMe(); syncPhysics(me.x, me.z); if (!knockMe({ x: (v.vx || 0) * 0.5 - Math.sin(v.h) * 2, y: 3, z: (v.vz || 0) * 0.5 - Math.cos(v.h) * 2 }, 2.2)) me.vy = 3; return; }
  // police spike strip: tyres burst (bulletproof tyres shrug it off)
  if (!v.flat && !v.mods?.bp && !v.T.boat && !v.T.heli && !v.T.mil && police.spikesHit(v)) { v.flat = true; fx.sparks(v.x, v.y + 0.3, v.z, 14); fx.soundBoom(30); ui.flashPrompt('Tyres blown'); }
  if (!me.seat && chase.pitCheck(v, dt, wanted.stars, net.uid)) { fx.soundCrunch(1.2); fx.sparks(v.x, v.y + 0.5, v.z, 10); } // (a cruiser at the rear quarter spun us: chase.js)
  if (v.flat && Math.abs(v.speed) > 4 && Math.random() < dt * 8) fx.sparks(v.x - Math.sin(v.h) * v.T.len * 0.35, v.y + 0.1, v.z - Math.cos(v.h) * v.T.len * 0.35, 2);
  if (v.boosting) { fx.sparks(v.x - Math.sin(v.h) * v.T.len / 2, v.y + 0.4, v.z - Math.cos(v.h) * v.T.len / 2, 2, -Math.sin(v.h), -Math.cos(v.h)); if (!v.boostSnd) { fx.soundNitro(); v.boostSnd = true; } } else v.boostSnd = false;
  const wallHit = v.hit;
  if (wallHit) { crashFx(v, wallHit); if (imp > 6) damageZone(v, wallHit.cp[0], wallHit.cp[1], imp, wallHit.ly); }
  hitByCar(v); // mailboxes, hydrants, poles...
  const vImp = collideAround(v, false);
  const vHit = v.hit;
  let total = Math.max(imp, vImp);
  // how hard the crash was = the speed change it caused this frame (≈ closing speed × 1.15 off a wall)
  if (wallHit || vHit) total = Math.max(total, Math.hypot(v.vx - pre.vx, v.vz - pre.vz) - 0.6);
  if (v.T.plane && planeCrash(v, total)) return; // (military.js / planes.js: a crash is a fireball)
  if (v.T.tank && vHit && vHit.other) tankCrush(v, vHit.other, vHit.cp, dt);
  // loops: tyre screech by slip, metal scraping (with sparks streaming off the contact) by slide speed, turbo
  const land = v.air === 0 && v.sinkT === 0 && !v.T.boat && !v.T.heli;
  fx.setScreech(!land ? 0 : v.burnout ? 1 : clamp((v.slip - 3) / 8, 0, 1) * clamp((Math.abs(v.speed) - 3) / 6, 0, 1));
  const tc = v.touch, spd = Math.hypot(v.vx, v.vz);
  let scrape = 0, sp0 = null;
  if (v.upset && land && spd > 2) { scrape = Math.min(1, spd / 15); sp0 = [v.x, v.y + 0.2, v.z]; }
  else if (tc && performance.now() - tc.t < 150) { scrape = clamp((Math.abs(-v.vx * tc.nz + v.vz * tc.nx) - 1.5) / 12, 0, 1); sp0 = [tc.cp[0], v.y + 0.45, tc.cp[1]]; }
  fx.setScrape(scrape);
  if (scrape > 0.05 && Math.random() < 0.8) fx.scrapeSparks(sp0[0], sp0[1], sp0[2], v.vx, v.vz, 1 + Math.round(scrape * 4));
  fx.setTurbo(v.spool || 0, gas);
  if (v.rough && land && spd > 6) shake = Math.max(shake, Math.min(0.08, spd * 0.004)); // bumpy off-road
  if (land && spd > 30 && !v.T.plane) shake = Math.max(shake, Math.min(0.012, (spd - 30) * 0.0008)); // flat out: a faint buzz
  // through the windshield: big frontal hit with no time to brake
  const mainHit = imp >= vImp ? wallHit : vHit;
  if (mainHit && !me.dead) {
    const dv = Math.hypot(v.vx - pre.vx, v.vz - pre.vz);
    const frontal = mainHit.nx * Math.sin(v.h) + mainHit.nz * Math.cos(v.h) < -0.55;
    if (frontal && !v.T.boat && !v.T.heli && !v.T.plane && (v.T.ebike ? pre.speed > 5 && dv > 4 : v.T.bike ? pre.speed > 14 && dv > 8 : pre.speed > 25 && dv > 18)) {
      damageVehicle(v, (total - 7) * 3, mainHit, net.uid, true);
      launchMe(v, pre.vx * 0.7, 4 + pre.speed * 0.08, pre.vz * 0.7);
      return;
    }
  }
  if (v.landed > 14) total = Math.max(total, v.landed * 0.8);
  if (v.air === 0) v.lastAir = 0;
  // (skid marks, tyre smoke, dust and spray: vehfx.js vehicleFx, for every car drawn)
  if (total > 5) {
    // grows with the square of the hit: sedan into a wall at 8 m/s ≈ 1.5 HP, 13 m/s ≈ 10, 20 m/s ≈ 36, 27 m/s ≈ 77 (wrecked);
    // scrapes under 5 m/s are free (Dain 2026-12-09: small knocks did nearly as much as real crashes)
    damageVehicle(v, 0.16 * (total - 5) ** 2 * (1.3 / v.T.mass) ** 0.5, null, net.uid, true);
    if (total > 14) damageMe((total - 14) * (v.T.bike ? 4 : 2), 'a crash', '');
    if (me.dead) return;
    if (v.T.bike && total > (v.T.ebike ? 6 : 13)) { ejectMe(); syncPhysics(me.x, me.z); if (!knockMe({ x: pre.vx * 0.6, y: 4, z: pre.vz * 0.6 }, 2.2)) me.vy = 4; return; }
  }
  // a slow nudge (under 5 m/s): they stagger out of the way and let you know about it
  if (Math.abs(v.speed) > 1.2 && Math.abs(v.speed) <= 5) {
    const cs = circles(v), now = performance.now();
    for (const w of walkers) if (!w.dead && !w.ch.rag && w.mode !== 'net' && Math.abs(w.x - v.x) < 5 && Math.abs(w.z - v.z) < 5 && cs.some((c) => Math.hypot(c.x - w.x, c.z - w.z) < c.r + 0.4) && !(w.bumpAt > now - 1500)) {
      w.bumpAt = now; const sx = Math.sin(v.h) * Math.sign(v.speed), sz = Math.cos(v.h) * Math.sign(v.speed);
      combat.react(w.ch, w.h, sx, sz, 0.9, 0.6); combat.push(w, sx, sz, 1.1, 0.3); flinch(w);
      say(w, pickOne(['Hey! Watch it!', 'I\'m walking here!', 'Seriously?!', 'Learn to drive!'])); if (Math.random() < 0.5) provoke(w);
      if (Math.abs(v.speed) > 3.5 && Math.random() < 0.4) knock(w, { x: sx * 2, y: 0.8, z: sz * 2 }, false);
    }
  }
  // run people over
  if (Math.abs(v.speed) > 5) {
    const cs = circles(v);
    const hits = (x, z) => cs.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.45);
    // 0.9.00: the damage grows with the square of the speed (a 20 km/h knock bowls them over and they get up hurt and
    // angry, 50 km/h and up kills), and they go up and over the bonnet at speed instead of straight ahead
    const vs = Math.abs(v.speed), vl = Math.hypot(v.vx, v.vz) || 1;
    for (const w of walkers) if (!w.dead && Math.abs(w.x - v.x) < 5 && Math.abs(w.z - v.z) < 5 && hits(w.x, w.z) && !(w.carHitAt > performance.now() - 700)) {
      w.carHitAt = performance.now();
      carHit(v); // (RAG-02: the car is a solid shape to the ragdoll for a moment: up onto the bonnet, not through it)
      hurtWalker(w, vs * vs * 0.36 * (v.T.mass > 2.5 ? 1.5 : 1), v.vx / vl, v.vz / vl, { x: w.x, y: (w.y || 0) + (vs > 12 ? 0.6 : 1), z: w.z }, vs * 0.85 + 3);
      if (!w.dead) { w.limp = 40; if (w.mode !== 'net') { say(w, pickOne(['My leg!', 'You hit me!', 'Are you crazy?!', 'Owww!'])); } }
    }
    for (const u of police.cops.values()) if (u.kind === 2 && !u.dead && Math.abs(u.x - v.x) < 5 && Math.abs(u.z - v.z) < 5 && hits(u.x, u.z) && !u.ranOver) { u.ranOver = true; damageCopUnit(u, Math.abs(v.speed) * 5); setTimeout(() => { u.ranOver = false; }, 800); }
    const now = performance.now();
    for (const r of remotes.values()) {
      if (r.dead || r.veh || pvpOff(r.uid) || (r.hitCd || 0) > now || Math.abs(r.x - v.x) > 5 || Math.abs(r.z - v.z) > 5 || !hits(r.x, r.z)) continue;
      if (me.shield > 0) dropShield(); // (running someone down ends spawn protection, like a shot)
      // with the square of the speed like the townspeople (x0.38 on their side: ~84 at 72 km/h, a kill from ~80 km/h)
      sendEvent('hit', { to: r.uid, dmg: r1(Math.min(400, vs * vs * 0.55 * (v.T.mass > 2.5 ? 1.5 : 1))), by: me.name, ix: r1(v.vx * 0.8), iz: r1(v.vz * 0.8) });
      fx.blood(r.x, r.y + 1, r.z, Math.sin(v.h), Math.cos(v.h));
      r.hitCd = now + 1000;
    }
  }
  // in the river: it sinks (vehicles.js); once the cabin's under you're holding your breath, and when that runs out you
  // bail out (still under, a long way from air). E gets you out any time.
  if (v.sinkT > 0 && !v.T.boat && !v.T.plane) {
    if (W.WATER_Y - (v.y + v.T.hgt * 0.75) > 0 && swim.holdBreath(dt)) { leaveVehicle(); drownMe(9 * dt); return; }
  }
  me.x = v.x; me.z = v.z; me.y = Math.max(W.SWIM_Y, v.y); me.h = v.h; me.vx = v.vx; me.vz = v.vz; me.moveSpeed = 0;
  writeVeh(v);
  me.ch.g.visible = true;
  if (v.T.ebike) { animateCharacter(me.ch, dt, { ...ebikes.rideEbike(me.ch, v, dt, fwd > 0), weapon: WEAPONS[me.weapon].kind === 'gun' ? 'gun' : 'none' }); ebikes.afterRide(me.ch); }
  else if (v.T.bike) {
    riderPose(me.ch, v);
    if (v.T.tank && me.seat === 1) { aimRoofGun(v, dt); animateCharacter(me.ch, dt, { sit: true, weapon: 'none', ...seatAimFields(v) }); return; }
  animateCharacter(me.ch, dt, { sit: true, weapon: WEAPONS[me.weapon].kind === 'gun' ? 'gun' : 'none', ...seatAimFields(v) });
  } else { // at the wheel (pulling the door shut just after getting in)
    const p = seatPos(v, 0);
    me.ch.g.position.set(p.x, p.y, p.z); me.ch.g.rotation.set(0, v.h, 0);
    animateCharacter(me.ch, dt, myAct ? { act: myAct } : { drive: true, steer: v.steerVis || 0, brace: braceOf(v, dt), ...seatAimFields(v) });
  }
}

// a motorbike / scooter rider: leaning with the bike, tipped back with it in a wheelie (pivoting on the back wheel)
function riderPose(ch, v) {
  const p = v.wh || 0, piv = (p >= 0 ? -1 : 1) * v.T.len * 0.32, up = Math.abs(piv * Math.sin(p)), back = piv * (1 - Math.cos(p)) - 0.25;
  ch.g.position.set(v.x + Math.sin(v.h) * back, v.y + 0.2 + up + 0.25 * Math.sin(Math.max(0, p)), v.z + Math.cos(v.h) * back);
  ch.g.rotation.set(0, v.h, 0); ch.g.rotateZ(v.tilt || 0); if (p) ch.g.rotateX(-p);
}
let bigMapT = 0;
let snapRemotes = false; // back from a hidden tab: put everyone where they are now instead of sliding them there
// a shot from someone else (player, cop, gunman) that passes within 2.5 m of your head without hitting you: the whiz
// of a near miss (at most one every 80 ms)
let whizT = 0;
function nearMiss(a, b) {
  if (!playing || me.dead || interior.room) return;
  const now = performance.now(); if (now - whizT < 80) return;
  const px = me.veh ? me.veh.x : me.x, py = (me.veh ? me.veh.y : me.y) + 1.5, pz = me.veh ? me.veh.z : me.z;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l2 = dx * dx + dy * dy + dz * dz;
  if (l2 < 1) return;
  const k = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy + (pz - a.z) * dz) / l2));
  if (k <= 0.02 || k >= 0.98) return; // (it stopped short of us, or ended on us: a hit, not a miss)
  const qx = a.x + dx * k - px, qy = a.y + dy * k - py, qz = a.z + dz * k - pz, d2 = qx * qx + qy * qy + qz * qz;
  if (d2 > 6.25 || d2 < 0.12) return;
  whizT = now; fx.soundWhiz(px + qx, pz + qz);
}
const rmP = { x: 0, z: 0, h: 0, y: 0, vx: 0, vz: 0 };
// a remote's animation, every other frame (with both frames' time) while they're in the half-rate tier
function carNear(x, z, R) { let best = null, bd = R; for (const v of vehicles) { const d = Math.hypot(v.x - x, v.z - z); if (d < bd && Math.hypot(v.vx || 0, v.vz || 0) > 3) { bd = d; best = v; } } return best; }
function animR(r, dt, o) {
  if (r.half) { r.adt = (r.adt || 0) + dt; if ((r.aflip = !r.aflip)) return; dt = r.adt; }
  r.adt = 0; animateCharacter(r.ch, dt, o);
}
function updateRemotes(dt) {
  for (const [uid, p] of Object.entries(net.players)) {
    if (uid === net.uid || !p || !Array.isArray(p.s)) continue;
    const s = p.s;
    let r = remotes.get(uid);
    if (!r) {
      const ch = makeCharacter(Array.isArray(p.c) ? p.c : randomLook());
      const tag = nameTag(String(p.n || '?').slice(0, 16));
      ch.g.add(tag); scene.add(ch.g);
      r = { uid, name: String(p.n || '?'), ch, tag, x: s[0], y: s[1], z: s[2], h: s[3], seq: s[9], vx: 0, vz: 0 };
      remotes.set(uid, r);
      ui.addFeed(`${r.name} joined`);
    }
    if (p !== r.pRef) { // (a new record arrives up to 10 times a second: name and outfit are checked then, not every frame)
      const nm = String(p.n || '?').slice(0, 16);
      if (nm !== r.name) { r.ch.g.remove(r.tag); disposeTag(r.tag); r.tag = nameTag(nm); r.ch.g.add(r.tag); r.name = nm; r.tagB = ''; } // renamed in Settings
      const lk = JSON.stringify(p.c || null);
      if (r.lookKey === undefined) r.lookKey = lk;
      else if (r.lookKey !== lk && Array.isArray(p.c) && !r.ch.rag) { r.lookKey = lk; const pos = r.ch.g.position.clone(); scene.remove(r.ch.g); disposeCharacter(r.ch); r.ch = makeCharacter(p.c); r.ch.g.add(r.tag); r.ch.g.position.copy(pos); scene.add(r.ch.g); }
      if (r.lookKey === lk || !Array.isArray(p.c)) r.pRef = p; // (in a ragdoll: try again next frame)
    }
    const tb = bounty.amount(uid), ct = crews.tagOf(uid); // a contract on them: the price, in red, on their name tag; their crew's tag (crewmates in the crew colour, rivals at war in red)
    const fr = friends.isFriend(uid); // (a friend: a green name tag)
    const tk = `${tb}|${ct ? ct.k + ct.c + ct.mate + ct.ally + ct.rival : ''}${r.passive ? '|p' : ''}${fr ? '|f' : ''}`; // (passive mode: a dove, in blue: src/passive.js)
    if ((r.tagB || '0|') !== tk) { const vis = r.tag.visible; r.ch.g.remove(r.tag); disposeTag(r.tag); r.tag = nameTag((r.passive ? '\u{1F54A} ' : '') + (ct ? `[${ct.k}] ` : '') + (tb ? `${r.name} ${bounty.short(tb)}` : r.name), r.passive ? '#9ed8ff' : tb || ct?.rival ? '#ff4a3d' : (ct?.mate || ct?.ally) ? ct.c : fr ? '#7ee79a' : '#ffffff'); r.tag.visible = vis; r.ch.g.add(r.tag); r.tagB = tk; }
    // full-rate records carry their velocity (s[24], s[25]): carry them on from where they were when it was sent,
    // since a walker who keeps going straight doesn't send anything new (netsync.js)
    const age = s.length > 25 && p.sAt ? Math.min(NET_LEAD, (performance.now() - p.sAt) / 1000) : 0;
    let tx = s[0] + (age ? (+s[24] || 0) * age : 0), tz = s[2] + (age ? (+s[25] || 0) * age : 0);
    // far off (outside our cells) only the slow copy comes, every 8 s and without a velocity: work one out from the
    // last two copies and carry them on with it, so their blip keeps moving instead of sitting 4 s behind (Dain, 2026-12-14)
    if (s.length <= 25 && p.sAt) {
      if (p.sAt !== r.slowAt) {
        const gap = r.slowAt ? (p.sAt - r.slowAt) / 1000 : 0;
        if (r.slowS && gap > 0.5 && gap < 18 && !r.dead) { r.svx = (s[0] - r.slowS[0]) / gap; r.svz = (s[2] - r.slowS[1]) / gap; if (Math.hypot(r.svx, r.svz) > 90) r.svx = r.svz = 0; }
        else r.svx = r.svz = 0;
        r.slowAt = p.sAt; r.slowS = [s[0], s[2]];
      }
      const sa = Math.min(12.5, (performance.now() - p.sAt) / 1000); // (the slow copy comes every 12 s: bandwidth 2026-12-19)
      if (r.svx || r.svz) { tx += r.svx * sa; tz += r.svz * sa; }
    } else r.slowAt = 0;
    // the velocity the guess is moving at, carried forward each frame so the easing below only takes out the error:
    // easing towards a moving target left them speed x 0.1 s behind, a sprinter 0.7 m (review NET-11)
    let fvx = age && age < NET_LEAD ? +s[24] || 0 : 0, fvz = age && age < NET_LEAD ? +s[25] || 0 : 0;
    if (s.length <= 25 && p.sAt && (performance.now() - p.sAt) / 1000 < 12.5) { fvx = r.svx || 0; fvz = r.svz || 0; }
    // in a car: where the car is. Their own record doesn't follow the car any more (netsync.js playerDelta, review
    // NET-03), and blips, the police, shot checks and sounds all read r.x / r.z
    const cv = s[5] ? vehById.get(s[5]) || farVeh.get(s[5]) : null;
    let ty = s[1];
    if (cv && Number.isFinite(cv.x) && Number.isFinite(cv.z)) {
      if (vehById.has(s[5])) { tx = cv.x; tz = cv.z; fvx = cv.vx || 0; fvz = cv.vz || 0; if (Number.isFinite(cv.y)) ty = cv.y; }
      else { const P = vehPredict(cv, (net.now() - (cv.t || 0)) / 1000, rmP); tx = P.x; tz = P.z; fvx = fvz = 0; } // (a car too far off to be built: its record, carried on)
    }
    if (!Number.isFinite(tx) || !Number.isFinite(tz)) { tx = s[0]; tz = s[2]; r.svx = r.svz = 0; } // (never let a bad guess hide them)
    if (!Number.isFinite(fvx) || !Number.isFinite(fvz) || Math.hypot(fvx, fvz) > 120) fvx = fvz = 0;
    if (!Number.isFinite(ty)) ty = s[1] || 0;
    if (!Number.isFinite(r.x) || !Number.isFinite(r.z) || !Number.isFinite(r.y)) { r.x = tx; r.y = ty; r.z = tz; }
    const k = snapRemotes ? 1 : Math.min(1, dt * 10), ox = r.x, oz = r.z;
    if (snapRemotes || (tx - r.x) ** 2 + (tz - r.z) ** 2 > 400) { r.x = tx; r.z = tz; } // (teleported, respawned: jump)
    else { const kp = Math.min(1, dt * 6); r.x += fvx * dt; r.z += fvz * dt; r.x += (tx - r.x) * kp; r.z += (tz - r.z) * kp; }
    r.y += (ty - r.y) * k; r.h += angDiff(r.h, s[3]) * k;
    r.vx = snapRemotes ? 0 : (r.x - ox) / dt; r.vz = snapRemotes ? 0 : (r.z - oz) / dt;
    const wasDead = r.dead;
    r.speed = s[4]; r.veh = s[5] || ''; r.hp = s[6]; r.dead = s[6] <= 0;
    if (r.dead && wasDead === false && performance.now() - (r.myHitAt || -1e9) < 3000) { ui.hitMarker(true); fx.soundHitMark(true); } // our shot finished them: the kill marker
    r.stars = s[7] || 0; r.weapon = (s[8] | 0) & 63; if (r.weapon !== r.wLast) { r.wPrev = r.wLast; r.wPrevAt = performance.now(); r.wLast = r.weapon; } r.gm = Math.floor((s[8] || 0) / 64); // (s[8]: weapon + 64 x its gun store parts, src/gunmods.js)
    r.search = !!s[13]; r.lkx = s[14] ?? r.x; r.lkz = s[15] ?? r.z; r.down = !!s[16]; r.away = s[23] === 1; r.shield = !!((s[17] | 0) & 128); r.passive = !!((s[17] | 0) & 512); // (bit 128: spawn protection; 512: passive mode)
    if (s[9] !== r.seq) {
      r.seq = s[9]; r.lastShot = performance.now();
      const gv = (s[20] | 0) === 1 ? vehById.get(s[5]) : null;
      if (gv && gv.T.tank) { mil.mgHeard(gv); panicNear(r.x, r.z, 30); startle(r.x, r.z, 30); scareTraffic(r.x, r.z, 60); } else {
      fx.soundY(r.y); // (sound.js: a shot in a room under the street isn't heard up on it, nor one up there down in a room)
      const mz = !r.vehObj && !r.far && r.ch.g.visible && muzzleOf(r.ch), rw = WEAPONS[r.weapon], rl = gunmods.remoteLook(r.gm); // (from their gun as drawn)
      const a0 = mz ? { x: mz.x, y: mz.y, z: mz.z } : { x: r.x + Math.sin(r.h) * 0.6, y: r.y + 1.35, z: r.z + Math.cos(r.h) * 0.6 };
      if (rw?.flame) { const dx = s[10] - a0.x, dy = s[11] - a0.y, dz = s[12] - a0.z, l = Math.hypot(dx, dy, dz) || 1; for (let k = 0; k < 4; k++) fx.flameJet(a0, { x: dx / l, y: dy / l, z: dz / l }, 12, 3); fx.soundFlame(r.x, r.z); }
      else if (rw?.taser) { fx.taserWire(a0, { x: s[10], y: s[11], z: s[12] }); fx.soundTaser(r.x, r.z); }
      else if (rw?.launcher) fx.soundLauncher(r.x, r.z);
      else if (rw?.ray) { ray.bolt(a0, { x: s[10], y: s[11], z: s[12] }); ray.zap(r.x, r.z); }
      else { fx.tracer(a0, { x: s[10], y: s[11], z: s[12] }, rl.tracer); nearMiss(a0, { x: s[10], y: s[11], z: s[12] }); if (rl.sup) fx.soundShotSup(rw?.name === 'Sniper' ? 'sniper' : rw?.snd || 'pistol', r.x, r.z); else { fx.soundShot(rw?.name === 'Sniper' ? 'sniper' : rw?.snd || 'pistol', 0, r.x, r.z); r.loudAt = performance.now(); } }
      fx.soundY(null);
      if (!rl.sup || rw?.flame || rw?.launcher || rw?.ray) { panicNear(r.x, r.z, 30); startle(r.x, r.z, 30); scareTraffic(r.x, r.z, 60); }
      }
    }
    const vo = r.veh ? vehById.get(r.veh) : null;
    r.vehObj = vo;
    const skyBits = (s[17] | 0) & 96, inSky = skyBits && !vo && !r.dead && !s[16] && !r.ch.rag; // skydiving / under a canopy (src/parachute.js)
    if (!inSky && r.rig) sky.remoteEnd(r);
    const wk = WEAPONS[r.weapon]?.kind || 'none';
    // distance tiers (review NET-08 / NET-IDEA-3): past ~500 m from the camera (beyond any scope) a player is a speck,
    // so they aren't placed or animated, just kept for the map, the list and their shots; from 150 m they're animated
    // every other frame. (Spectating moves the camera to them.)
    const dC = Math.hypot(r.x - camera.position.x, r.z - camera.position.z);
    r.far = r.far ? dC > 480 : dC > 520; r.half = !r.far && dC > 150;
    if (r.far && !r.ch.rag) {
      r.ch.g.visible = false;
    } else if (vo) {
      const seat = s[20] | 0; // > 0: riding as a passenger, sat in that seat
      const ra = anim.remoteAct(s[21], s[22]);
      r.ch.g.visible = true;
      // (bit 256: aiming out of the vehicle, s[19] the aim's yaw from the nose, s[18] its pitch)
      const sa = (s[17] | 0) & 256 ? { seatAim: { yaw: +s[19] || 0, pitch: +s[18] || 0 }, weapon: 'gun', wmodel: WEAPONS[r.weapon]?.model ?? null } : {};
      if (seat === 1 && vo.T.tank) { if ((s[17] | 0) & 256) { vo.mgY = +s[19] || 0; vo.mgP = (+s[18] || 0) / 57; } const sp = seatPos(vo, 1); r.ch.g.position.set(sp.x, sp.y, sp.z); r.ch.g.rotation.set(0, vo.h, 0); animR(r, dt, { sit: true, weapon: 'none' }); } // (on the roof gun)
      else if (seat > 0) { const sp = seatPos(vo, seat); r.ch.g.position.set(sp.x, sp.y, sp.z); r.ch.g.rotation.set(0, vo.h, 0); animR(r, dt, { sit: true, weapon: wk, ...sa }); }
      else if (vo.T.ebike) { animR(r, dt, { ...ebikes.rideEbike(r.ch, vo, dt, !!vo.netPedal), weapon: wk }); ebikes.afterRide(r.ch); }
      else if (vo.T.bike) { riderPose(r.ch, vo); animR(r, dt, { sit: true, weapon: wk, ...sa }); }
      else { const sp = seatPos(vo, 0); r.ch.g.position.set(sp.x, sp.y, sp.z); r.ch.g.rotation.set(0, vo.h, 0); animR(r, dt, ra && ra.n === 'carShut' ? { act: ra } : { drive: true, steer: vo.steerVis || 0, brace: braceOf(vo, dt), ...sa }); }
    } else if (r.veh && farVeh.has(r.veh) && !r.dead) {
      r.ch.g.visible = false; // in a car too far off to be built (a speck at that range): don't stand them in the road
    } else if ((r.dead || s[16]) && !r.ch.rag) {
      r.ch.g.visible = true;
      // their computer simulates the real fall; a new game sends its launch (fall* codes, ragdoll.js fallPack), so this
      // screen starts the same stagger and the same fall from the same seed (an old game's: a guess from their speed)
      const fa = anim.remoteAct(s[21], s[22]), ff = fa && ragFall(fa.n, fa.k);
      if (ff) { if (ff.car) { const hv = carNear(r.x, r.z, 7); if (hv) carHit(hv); } ragdoll(r.ch, ff.vel, { dead: r.dead, getUp: 1e9, seed: ff.seed, stagger: ff.stagger }); }
      else ragdoll(r.ch, { x: r.vx * 0.6, y: 2, z: r.vz * 0.6 }, { dead: true });
    } else if (r.ch.rag) {
      if (r.dead && !r.ch.rag.dead) r.ch.rag.dead = true;
      if (!r.dead && !s[16]) { const fa = anim.remoteAct(s[21], s[22]); standUp(r.ch, fa?.n === 'getUpFront' ? true : fa?.n === 'getUpBack' ? false : undefined); } // they're back up: play the get-up (the one they're playing)
    } else {
      r.ch.g.visible = true;
      placeCharacter(r.ch, r.x, r.y, r.z, r.h);
      const sw = r.y < W.SWIM_Y + 0.4 && r.y > W.SWIM_Y - 60, // (deeper than any dive: they are in a room built under the street, not in the water)
        bits = s[17] | 0, wr = WEAPONS[r.weapon];
      if (wr?.spin && r.ch.held?.userData.barrels && performance.now() - (r.lastShot || 0) < 500) r.ch.held.userData.barrels.rotation.z += dt * 40; // (their minigun spinning)
      let ra = anim.remoteAct(s[21], s[22]);
      if (ra && (ra.n === 'getUpFront' || ra.n === 'getUpBack')) { if (r.ch.getUp > 0) r.ch.getUp = Math.min(r.ch.getUp, (1 - ra.k) * (r.ch.getUpDur || 1.25) + 0.1); ra = null; } // (the get-up runs on its own clock from standUp: the code only keeps it in step)
      anim.holdProps(r.ch, inSky ? null : ra);
      if (inSky) {
        const had = !!r.rig, q = sky.remote(r, bits, +s[18] || 0, +s[19] || 0);
        if (!had && r.rig) fx.soundChute(r.x, r.z);
        animR(r, dt, { ...q.pose, weapon: 'none', wmodel: null });
        sky.place(r.ch, r.rig, r.x, r.y, r.z, r.h, q.bank, q.k);
      } else if (bits & 24) animR(r, dt, bits & 8 ? { climb: +s[19] || 0 } : { vault: +s[19] || 0 });
      else if (ra && ra.n !== 'phone' && ra.n !== 'call' && !anim.isCombat(ra.n) && !anim.isState(ra.n)) animR(r, dt, { act: ra });
      else {
        const cv = ra && ra.n.startsWith('cover') ? ra : null; // in cover: k = how far they've popped out
        r.coverLow = !!cv && !cv.n.endsWith('High') && cv.k < 0.5;
        const pf = anim.poseFields(ra);
        animR(r, dt, { ...pf, ...combat.remoteFields(r, ra, dt), moveRel: wk === 'gun' && r.speed > 0.5 ? angDiff(r.h, Math.atan2(r.vx, r.vz)) : 0, speed: r.speed, aim: wk === 'gun' && !sw && (cv ? cv.k > 0.55 : !(bits & 2)), swim: pf.swim || sw, dead: r.dead, crouch: !!(bits & 1), cover: !!(bits & 2) && !cv, reload: bits & 4 ? (performance.now() / 1300) % 1 : 0, pitch: +s[18] || 0, carry: !!wr?.long && wk !== 'gun', weapon: sw ? 'none' : wk, wmodel: sw ? null : wr?.model ?? null, rifle: !!wr?.long, inferAir: !sw });
      }
    }
    if (r.ch.held) gunmods.dress(r.ch.held, r.ch.heldName, r.gm), gunmods.beams(r.ch.held, weather.night, null);
    if (r.shield && !r.dead && r.ch.g.visible && !r.far) r.ch.g.visible = performance.now() % 600 < 420; // spawn protected: they flicker
    r.hideRoom = inOtherRoom(r); // in a room under the street that isn't the one we're in: not drawn, not hittable
    if (r.hideRoom) r.ch.g.visible = false;
    r.tagT = (r.tagT || 0) - dt;
    if (r.tagT <= 0) { r.tagT = 0.3; const d = Math.hypot(r.x - camera.position.x, r.z - camera.position.z); r.tagOn = !r.dead && d < 40 && ((interior.room?.kind === 'casino' && !r.hideRoom) || W.lineOfSight(camera.position.x, camera.position.y, camera.position.z, r.x, r.y + 2.2, r.z)); } // (in a casino: the room is under the street, so the ground blocked every tag; Dain 2026-12-18)
    r.tag.visible = !!r.tagOn && !r.hideRoom;
  }
  for (const [uid, r] of remotes) if (!net.players[uid]) { sky.remoteEnd(r); scene.remove(r.ch.g); release(r.ch); disposeCharacter(r.ch); disposeTag(r.tag); remotes.delete(uid); ui.addFeed(`${r.name} left`); }
  snapRemotes = false;
}

let peakStars = 0, survive5 = 0, robberyPrompt = '', robberyBar = null;
function updateWantedLevel(dt) {
  peakStars = Math.max(peakStars, wanted.stars); if (wanted.stars) lstats.best('mx', wanted.stars);
  if (tickWanted(dt, me, net.uid) === 'lost') { lstats.add('es'); if (peakStars >= 4) goalDone('lose4'); if (peakStars >= 5) goalDone('lose5'); peakStars = 0; }
  if (wanted.stars === 0) peakStars = 0;
  updateRobbery(dt);
}
// Robbing, GTA V style: inside, point any gun (hip or aimed) roughly at the clerk or the bartender (never the casino).
// Hands go up at once and the bag fills; looking away only slows it, shots near the till speed it up, walking out drops it.
// Corner stores: the clerk hits the silent alarm partway through.
const ROB_SHOUTS = ['Fill the bag!', 'Empty the register!', 'Hands up! The cash, now!', "Don't try anything!", 'Move it, move it!'];
const CLERK_PLEAS = ['Okay, okay!', "Don't shoot!", 'Take it, take it!', 'Please!'];
// a room with someone to rob: corner stores and bars (robbable: Geneseo's walk-in gun and clothes shops too)
const robbable = (R) => !!R && !!R.clerk && !R.clerk.dead && !R.store?.noRob && ( // (noRob: story mode's Breeze Market, Gavin's vape shop)
  R.kind !== 'casino' && (R.kind === 'rob' || R.kind === 'bar' || !!R.store.robbable));
// E at the counter (or by the clerk) with a gun out: the hold-up starts, no aiming needed. Without a gun, E is the menu.
function startHoldUp() {
  if (!STORY) return rob.startHoldUp(); // (online: robbery.js)
  const R = interior.room;
  if (me.veh || !robbable(R) || WEAPONS[me.weapon].kind !== 'gun') return false;
  const c = R.clerk, st = R.store;
  if (!interior.nearCounter(me.x, me.z) && Math.hypot(c.x - me.x, c.z - me.z) > 4.5) return false;
  if (st.cooldown > 0) return false; // (the menu, or "won't serve you"; the prompt says when the till's full again)
  if (!R.eRob) { R.eRob = true; R.robShot = undefined; camYaw += angDiff(camYaw, Math.atan2(c.x - me.x, c.z - me.z)); }
  return true;
}
function updateRobbery(dt) {
  robberyPrompt = ''; robberyBar = null; me.robAim = false; me.robFace = null;
  const R = interior.room;
  if (!STORY) { // online: robbery.js (the hold-up, safe, cameras, cases) and robtargets.js (ATMs, the armored truck) set the prompt
    const o = playing ? rob.update(dt, R) : null, t = robt.prompt();
    if (o) { robberyPrompt = o.prompt; robberyBar = o.bar; me.robAim = o.aim; me.robFace = o.face; }
    if (!robberyPrompt && t) { robberyPrompt = t.prompt; robberyBar = t.bar; }
    return;
  }
  if (!robbable(R)) return;
  const st = R.store, w = WEAPONS[me.weapon], c = R.clerk, casino = R.kind === 'casino', who = casino ? 'cashier' : R.kind === 'bar' ? 'bartender' : 'clerk', till = casino ? 'cage' : 'till';
  // it takes a real aim at the clerk (right mouse): everyone walks round with a gun in hand, and a corner store is also
  // where you buy rounds at the counter, the casino and the bars places you go to play and drink. Nothing happens while a
  // table, a machine or a shop menu has you.
  const gun = w.kind === 'gun' && !me.dead && !minigames.isOpen() && !phone.isOpen() && !shopOpen, facing = Math.abs(angDiff(camYaw, Math.atan2(c.x - me.x, c.z - me.z))) < 0.6 && Math.hypot(c.x - me.x, c.z - me.z) < 16;
  // or E at the counter with a gun out (startHoldUp: no right mouse on a trackpad): the gun stays on them while you
  // keep it out and stay close
  const eRob = !!R.eRob && gun && Math.hypot(c.x - me.x, c.z - me.z) < 9;
  if (!eRob) R.eRob = false;
  const started = (st.progress || 0) > 0, pointing = gun && !(st.cooldown > 0) && ((facing && aiming) || eRob);
  me.robAim = pointing;
  if (eRob && !aiming) me.robFace = Math.atan2(c.x - me.x, c.z - me.z); // (your body turns to them, the camera stays free)
  R.held = pointing || (started && !(st.cooldown > 0));
  if (!R.held && (interior.nearExit(me.x, me.z) || canBuyAtCounter())) return; // let "E: Leave" / "E: Buy ammo" show
  if (st.cooldown > 0) { const s = Math.ceil(st.cooldown); robberyPrompt = `The ${till} is empty. Come back in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; return; }
  if (!R.held) return;
  if (!started) { say(me, ROB_SHOUTS[Math.floor(Math.random() * ROB_SHOUTS.length)]); say(c, CLERK_PLEAS[Math.floor(Math.random() * CLERK_PLEAS.length)]); }
  // a shot landing near the clerk or the till hurries them along
  if (R.robShot !== me.shotSeq) {
    if (R.robShot !== undefined && started && me.shot && Math.hypot(me.shot[0] - c.x, me.shot[2] - c.z) < 4) { st.progress += 0.08; say(c, CLERK_PLEAS[Math.floor(Math.random() * CLERK_PLEAS.length)]); }
    R.robShot = me.shotSeq;
  }
  st.progress = Math.max(st.progress || 0, 0.001) + (pointing ? 1 : gun ? 0.35 : 0) * dt / (casino ? 12 : 7);
  if (!st.alarm && (casino || st.progress > 0.35)) {
    st.alarm = true; st.alarmed = true;
    crime(casino ? 'casino' : 'robbery', st.x, me.outside ? me.outside.y : me.y, st.z);
    ui.help(casino ? 'Casino security called the police.' : 'The clerk hit the silent alarm. Police are on the way.', 4);
  }
  const bars = Math.round(Math.min(1, st.progress) * 10);
  robberyPrompt = `${st.progress < 0.5 ? `The ${who} is emptying the ${till}` : `The ${who} is filling your bag`}${pointing ? '' : `, keep your gun on the ${who}`}`; robberyBar = Math.min(1, st.progress);
  if (st.progress >= 1 && st.story) { // story mode (Eau Bro): the cologne goes in Flynn's duffle; the mission (story/) takes it from there
    st.progress = 0; st.cooldown = 99999; st.alarm = false; st.robbed = true; R.held = false; R.eRob = false;
    R.clerkAct = { at: performance.now(), seq: [['give', 0.7]] }; anim.play('take', 0.6, { lock: false, prop: 'moneybag' });
    ui.announce('BAG FULL', `${st.name} · cleaned out`, '#8fe38a'); fx.soundCash();
    return;
  }
  if (st.progress >= 1) {
    const take = casino ? 2500 + Math.floor(Math.random() * 2000) : 150 + Math.floor(Math.random() * 300);
    st.progress = 0; st.cooldown = casino ? 900 : 300; st.alarm = false; R.held = false; R.eRob = false;
    addCash(take, `robbed ${st.name}`);
    R.clerkAct = { at: performance.now(), seq: [['give', 0.7]] }; anim.play('take', 0.6, { lock: false, prop: 'moneybag' }); // the bag comes over the counter
    if (casino) { goalDone('casino'); market.event('casino'); } else { eco.robbed++; checkCountGoals(); }
    ui.announce(casino ? 'CASINO ROBBED' : 'STORE ROBBED', `${st.name} · +$${take.toLocaleString('en-US')}`, '#8fe38a');
    fx.soundCash();
  }
}

// Shops you walk (or drive) into with E. Returns true if a shop opened.
function storeAt(x, z, r) { const c = !me.veh && cartNear(x, z, 3.5); return c ? { kind: 'food', name: 'Hot dog cart', x: c.x, z: c.z } : storeNear(x, z, r); }
function enterRoom(st) {
  fadeEl.style.opacity = '1';
  setTimeout(() => {
    if (me.dead || respawning || me.busted) { fadeEl.style.opacity = '0'; return; } // (died or got busted on the doorstep: the body stays where it fell)
    me.outside = { x: st.x, z: st.z, y: W.groundHeight(st.x, st.z), h: st.face + Math.PI };
    const p = interior.enter(st, me.outside.y);
    if (me.swim) { me.swim = false; swim.reset(); } // (from the water's edge: the room floor is dry)
    me.x = p.x; me.y = p.y; me.z = p.z; me.vy = 0; me.h = 0; camYaw = 0;
    fadeEl.style.opacity = '0';
  }, 350);
}
function leaveRoom() {
  fadeEl.style.opacity = '1';
  setTimeout(() => {
    if (me.dead || respawning || me.busted) { fadeEl.style.opacity = '0'; return; } // (the respawn takes you out of the room)
    const st = interior.room && interior.room.store;
    // the casino brings you back to its door; a storefront (e.g. passing out inside) puts you on the sidewalk outside;
    // your own place (exact): the spot on the sidewalk property.doorOut picked, facing away from the door
    const o = me.outside || (st && (st.w || st.hall) ? { x: st.x, z: st.z, y: W.groundHeight(st.x, st.z), h: st.face + Math.PI } : { x: me.x, z: me.z, y: W.groundHeight(me.x, me.z), h: 0 });
    outOfRoom();
    const k = o.exact ? 0 : 1.2, x = o.x + Math.sin(o.h) * k, z = o.z + Math.cos(o.h) * k;
    me.x = x; me.z = z; me.y = W.groundHeight(x, z); me.vy = 0; me.vx = me.vz = 0; me.h = o.h; camYaw = o.h; camPitch = 0.12; camDist = null; me.move = null;
    fadeEl.style.opacity = '0';
  }, 350);
}
// out of whatever room you're in (casino, your place, a shop's hidden room), with everything it set: walking out drops a
// robbery; the room's lighting, sky, minimap, police cover and sound follow interior.room on the next frame
function outOfRoom() {
  myGuests.clear(); // (the guests I let in were for that visit)
  const R = interior.room;
  if (R?.store) { Object.assign(R.store, { alarmed: false, alarm: false, progress: 0 }); R.held = false; }
  if (me.sitAt) standUp_();
  interior.leave(); me.outside = null;
}
// drank past the limit: black out, come to outside the store or a few steps away, half sobered
function passOut() {
  drunk.lvl = 0.6; drunk.out = performance.now() + 2500;
  keys.clear(); mouseDown = false; aiming = false; me.lockOn = null; // frozen until you come to
  fadeEl.style.opacity = '1';
  ui.addFeed('You passed out');
  setTimeout(() => {
    if (interior.room && !me.dead) { leaveRoom(); return; }
    const a = Math.random() * Math.PI * 2, x = me.x + Math.sin(a) * 6, z = me.z + Math.cos(a) * 6;
    if (!me.dead && !me.veh && W.isLand(x, z) && !W.offMap(x, z)) { const p = W.standSpot(x, z); me.x = p.x; me.z = p.z; me.y = W.groundHeight(p.x, p.z); me.vy = 0; }
    fadeEl.style.opacity = '0';
    ui.flashPrompt('You woke up');
  }, 2500);
}
// E at an ATM (src/atm.js): turn to the machine, the bank comes up on its screen (closing it goes straight back to the game)
function useAtm() {
  if (me.dead || me.veh || me.swim || me.enter || interior.room) return false;
  const a = atmNear(me.x, me.z);
  if (!a) return false;
  me.h = a.h + Math.PI; fx.soundUi('click');
  phone.openWeb('bank', 'atm', 'atm');
  return true;
}
function useStore() {
  if (me.dead || me.enter) return false;
  if (me.sitAt) { standUp_(); return true; }
  if (interior.room?.own) { useHome(); return true; } // your own place (property.js)
  if (me.veh && !me.seat) { const pp = property.padNear(me.veh.x, me.veh.z); if (pp && pp.id !== padSkip && (!property.isHangar(pp) || me.veh.T.plane || me.veh.T.heli || me.veh.T.mil)) { storeCar(pp); return true; } } // pulled up at your garage
  if (!me.veh && !interior.room) { const pd = property.doorNear(me.x, me.z); if (pd) { atPropertyDoor(pd); return true; } }
  if (interior.room) {
    if (interior.nearExit(me.x, me.z)) { leaveRoom(); return true; }
    if (!STORY && rob.use()) return true; // a shout during a hold-up, the safe's dial, a smashed case, a dead clerk's till (robbery.js)
    if (startHoldUp()) return true; // a gun out at the counter: hold it up
    if (biz.useRoom(me, interior.room)) return true; // a business you own: the laptop (biz.js)
    if (useVenue(me)) return true; // bars and the casino: drinks, pool, darts, slots, blackjack, roulette
    const seat = seatNear(me); // a free bar stool or booth seat
    if (seat) { me.sitAt = seat; anim.play(seat.pose === 'coffee' ? 'stool' : 'sit', 6, { loop: true }); return true; }
    if (interior.nearCounter(me.x, me.z) && interior.room.clerk?.dead) { ui.flashPrompt('Nobody is serving'); return true; }
    if (interior.nearCounter(me.x, me.z) && interior.room.kind === 'guns') { gunStore = interior.room.store.name; openShop(gunStore, gunShopItems(), gunShopItems); return true; }
    if (canBuyAtCounter()) { const basic = () => [...story.counterItems(), ...gunShopItems(true), ...drinkItems()]; openShop(interior.room.store.name, basic(), basic); return true; }
    if (interior.nearCounter(me.x, me.z) && interior.room.kind === 'clothes') { openClothes(interior.room.store.name); return true; }
    if (interior.nearCounter(me.x, me.z) && interior.room.kind === 'furniture') { fur.storeMenu(interior.room.store.name); return true; } // (furniture.js)
    return true;
  }
  if (!STORY && !me.veh && (robt.use() || loot.use(me))) return true; // an ATM with a gun out, a dragged-off ATM, the armored truck's doors, a fence (robtargets.js, robloot.js)
  if (useDealer(me) || biz.useDoor(me) || crewbiz.useDoor(me)) return true; // a backstreet dealer's menu (dealers.js), a business door (biz.js)
  // a street bench (unless a car is right there: E is for the car then)
  const bench = !me.veh && !me.seat && benchNear(me.x, me.z);
  if (bench && !nearestVehicle(1.0)) { me.sitAt = { x: bench.x - Math.sin(bench.h) * 0.12, z: bench.z - Math.cos(bench.h) * 0.12, h: bench.h, bench: bench.ref }; me.y = bench.y; me.vy = 0; anim.play('sit', 6, { loop: true }); return true; }
  const st = storeAt(me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z, me.veh ? 7 : 3.2);
  if (!st) return false;
  // in a car on the ring: the first E opens the mod shop; once you've been in, E gets you out until you drive off the ring
  if (me.veh) return false; // (a car goes into a mod shop through its door: modshop.js)
  if (st.counter) { // a real business in a 1:1 town (Geneseo): served at its front door, nothing to walk into
    if (st.kind === 'guns') { gunStore = st.name; openShop(st.name, gunShopItems(), gunShopItems); }
    else if (st.kind === 'clothes') openClothes(st.name);
    else if (st.kind === 'bar') openShop(st.name, barMenu(st));
    else { const basic = () => [...gunShopItems(true), ...drinkItems()]; openShop(st.name, basic(), basic); }
    return true;
  }
  if (st.kind === 'barber' || st.kind === 'tattoo') { me.h = Math.atan2(st.x - me.x, st.z - me.z); const it = () => salonItems(st.kind, () => normLook(me.look).slice(), setLook); openShop(st.name, it(), it); return true; } // (src/activities/salon.js)
  if (st.kind === 'casino' || st.story || st.under) { enterRoom(st); return true; } // (story mode's Eau Bro too) other shops are buildings you walk into (interiors.js)
  if (st.kind === 'food') { if (me.hp >= 100) { ui.flashPrompt("You're not hungry"); return true; } if (!payCounter(8, 'Hot dog')) { ui.flashPrompt('A hot dog is $8'); return true; } me.hp = Math.min(100, me.hp + 30); fx.soundCash(); ui.flashPrompt('Hot dog: +30 health'); me.h = Math.atan2(st.x - me.x, st.z - me.z); anim.play('give', 0.55).then('eat', 1.8); return true; }
  if (st.kind === 'meds') { openShop('Hospital Pharmacy', [{ label: 'Full heal', sub: 'Restores full health', price: 60, ok: () => me.hp < 100, buy: () => { me.hp = 100; } }]); return true; }
  return false;
}
function standUp_() { me.sitAt = null; anim.stop(); }
// ---- property (property.js): your door, your rooms, your garage
let padSkip = null; // the garage spot you just drove out onto: E there gets you out, until you've driven off it
// part: 'home' or 'garage' (property.js builds one room at a time); atCar: having just parked, stand by that car
function enterHome(p, part, atCar = -1, instant = false, guest = false) {
  const go = () => {
    me.outside = { ...property.doorOut(p), exact: true }; // (leaving puts you on the sidewalk by the door, facing away from it)
    const at = property.enter(p, part, atCar, guest);
    if (me.swim) { me.swim = false; swim.reset(); }
    me.x = at.x; me.y = at.y; me.z = at.z; me.vy = 0; me.vx = me.vz = 0; me.h = at.h; camYaw = at.h; camPitch = 0.12; camDist = null; me.crouch = false;
    me.move = null; me.rag = null; cover.leave();
    if (!instant) fadeEl.style.opacity = '0';
  };
  if (instant) { go(); return; }
  keys.clear(); fadeEl.style.opacity = '1'; setTimeout(go, 350);
}
// Fast travel to a place you own (Dain 2026-12-10), from the phone's Dynasty Ate contact: a fade, the streets round the
// door load, and you're inside (the home, or the garage / hangar of a place without one). Not while wanted, dead,
// riding with someone or in a shop; a car you were driving stays where you left it.
let travelling = false;
async function travelHome(p, part) {
  if (!playing || travelling || !p || !property.isOwned(p.id)) return;
  if (me.dead) return;
  if (wanted.stars > 0) { ui.flashPrompt('Lose the cops first'); fx.soundUi?.('error'); return; }
  if (me.seat) { ui.flashPrompt("You can't while riding with someone"); return; }
  if (shopOpen) closeShop();
  travelling = true;
  try {
    await loading(true, p.town, 'fade');
    if (me.veh) ejectMe();
    if (me.ch.rag) release(me.ch);
    if (interior.room) outOfRoom();
    me.enter = null; me.move = null; me.rag = null;
    const o = property.doorOut(p);
    me.x = o.x; me.z = o.z; me.y = o.y; me.vy = 0;
    await preloadFade(o.x, o.z);
    manageParked(0, o.x, o.z, true);
    enterHome(p, part || (property.hasHome(p) ? 'home' : 'garage'), -1, true);
  } finally {
    travelling = false;
    setTimeout(() => loading(false), 300);
  }
}
// a small GTA V-style choice (the shop menu: arrows / mouse + Enter, Backspace / Esc to cancel); one option just happens
function choose(title, sub, opts) {
  opts = opts.filter(Boolean);
  if (opts.length === 1) { opts[0].go(); return; }
  openShop(title, opts.map((o) => ({ label: o.label, sub: o.sub || '', tag: '', act: () => { closeShop(); o.go(); } })), null, { sub, close: 'Cancel' });
}
const placeTitle = (p) => (p.tier === 'garage' ? 'Garage' : property.isHangar(p) ? 'Hangar' : property.homeWord(p) === 'house' ? 'House' : 'Apartment');
function atPropertyDoor(p) {
  const bells = inAt(p).map((r) => ({ label: `Ring ${r.name}`, sub: `${r.name} is home: ask them to let you in`, go: () => ringBell(p, r) }));
  if (!property.isOwned(p.id) && STORY && !bells.length) { ui.flashPrompt('For sale. You have to be 18 to buy property'); return; } // (Flynn is 17, Dain 2026-12-15)
  if (!property.isOwned(p.id)) { // a For Sale sign: the listing, buy it on the spot with cash (and the bell of anyone who's home)
    openShop(`Dynasty Ate · ${property.fullName(p)}`, [...bells.map((b) => ({ label: b.label, sub: b.sub, tag: '', act: () => { closeShop(); b.go(); } })),
      { label: `Buy ${property.title(p)}`, sub: `${property.TIERS[p.tier].label} · ${p.addr}, ${p.town} · ${property.isHangar(p) ? `room for ${p.slots} aircraft` : `garage for ${p.slots} cars`}`, price: p.price, buy: () => { property.buy(p, () => true); closeShop(); } }],
      null, { map: { sel: p.id, items: property.list.filter((q) => q.id === p.id || property.listed(q) && Math.hypot(q.x - p.x, q.z - p.z) < 2500).map((q) => ({ id: q.id, x: q.x, z: q.z, name: property.title(q), sub: `${q.unit ? q.unit + ' · ' : ''}${q.addr}, ${q.town}`, price: q.price, owned: property.isOwned(q.id), icon: property.isHangar(q) ? 'hangar' : q.tier === 'garage' ? 'garage' : 'house' })) } });
    return;
  }
  if (wanted.stars > 0) { ui.flashPrompt('Lose the cops first'); return; }
  const w = property.homeWord(p);
  choose(placeTitle(p), property.fullName(p), [
    property.hasHome(p) && { label: `Enter ${w}`, go: () => walkIn(p, 'home') },
    property.hasGarage(p) && { label: 'Enter garage', sub: `${garage.carsAt(p.id).length} of ${p.slots} cars`, go: () => walkIn(p, 'garage') },
    ...bells,
  ]);
}
// ---- doorbells (Dain 2026-12-08): at a door, any player who's inside a place there right now can be rung (several people
// can own the same apartment, GTA style). They get "Let them in?"; yes, and you walk into their place (the same room, built
// the same way under the door on your screen, so you see each other in there). A visitor can only leave.
// (Who's home: a player deep under the street, by this door. Their own game checks it's really this place.)
const RING_WAIT = 30000;
let ringing = null; // { p, uid, name, at }: my ring, waiting
const rings = []; // rings at the place I'm in: { from, name, p, at }
let hostOf = null; // { uid, name, p, gone }: whose place I'm a guest in (they leave, I leave)
// Rooms are built under their doors, so two players with the same apartment, garage or hangar (or one inside and one
// on the street above) are at the same spot 400 m down, each in their own copy: they'd see each other floating in
// the rock (drawn swimming). A player that deep is only shown to someone in the same room: a public one (the casino)
// when we're both down there, a place of ours only between its owner and the guest they let in.
const myGuests = new Set(); // who I let into the place I'm in (cleared when I leave it)
function inOtherRoom(r) {
  if (r.dead && !r.ch.rag) return false;
  const gy = W.groundHeight(r.x, r.z);
  if (!(r.y < gy - 200)) return false; // (not under the street)
  const R = interior.room;
  if (!R || !(me.y < gy - 200) || Math.hypot(r.x - me.x, r.z - me.z) > 80) return true; // we're up top, or in another room
  if (!R.own) return false; // a public room, the same one
  return !((R.guest && hostOf?.uid === r.uid) || (!R.guest && myGuests.has(r.uid)));
}
function inAt(p) {
  if (!net.online || !p) return []; // (garages and hangars too: Dain 2026-12-14, "people can't ring into other people's garages")
  const gy = W.groundHeight(p.x, p.z), out = [];
  for (const r of remotes.values()) if (!r.away && !r.dead && r.y < gy - 200 && Math.hypot(r.x - p.x, r.z - p.z) < 25) out.push(r);
  return out;
}
function ringBell(p, r) {
  if (wanted.stars > 0) { ui.flashPrompt('Lose the cops first'); return; }
  ringing = { p, uid: r.uid, name: r.name, at: performance.now() };
  sendEvent('ring', { to: r.uid, p: p.id, n: me.name });
  fx.soundDoorbell(); me.h = p.h; ui.flashPrompt(`You rang ${r.name}`);
}
function gotRing(e) {
  const R = interior.room, p = R?.prop;
  if (!playing || me.dead || !p || p.id !== e.p || R.guest || !property.isOwned(p.id)) { sendEvent('ringAns', { to: e.from, p: e.p, ok: 0, n: me.name, gone: 1 }); return; }
  const name = remotes.get(e.from)?.name || cleanName(e.n) || 'Someone';
  for (let i = rings.length - 1; i >= 0; i--) if (rings[i].from === e.from) rings.splice(i, 1);
  rings.push({ from: e.from, name, p, at: performance.now() });
  fx.soundDoorbell(); ui.addFeed(`${name} is at your door`);
}
// (sz: the garage's bays, sized for the biggest car in it: the guest builds the same room)
function answerRing(r, ok) { sendEvent('ringAns', { to: r.from, p: r.p.id, ok: ok ? 1 : 0, n: me.name, pt: interior.room?.part === 'garage' ? 'garage' : 'home', sz: interior.room?.big || '' }); if (ok) { myGuests.add(r.from); ui.flashPrompt(`You let ${r.name} in`); } }
function ringAnswered(e) {
  if (!ringing || ringing.uid !== e.from || ringing.p.id !== e.p) return;
  const p = ringing.p, who = ringing.name; ringing = null;
  if (!e.ok) { ui.flashPrompt(e.gone ? 'Nobody answered' : `${who} didn't let you in`); return; }
  if (me.dead || me.veh || interior.room || wanted.stars > 0 || Math.hypot(p.x - me.x, p.z - me.z) > 8) { ui.flashPrompt(`${who} opened the door, but you'd gone`); return; }
  ui.flashPrompt(`${who} let you in`); hostOf = { uid: ringing?.uid ?? e.from, name: who, p, gone: 0 };
  me.crouch = false; me.move = null; cover.leave(); anim.stop(); myAct = null;
  const part = e.pt === 'garage' && property.hasGarage(p) ? 'garage' : property.hasHome(p) ? 'home' : 'garage'; // (the room they're in)
  property.setGuestBig(e.sz);
  if (!propcut.walkIn(p, part, me, true)) enterHome(p, part, -1, false, true);
}
// a few times a second: rings time out; one waiting at the door comes up as a choice when you're free to answer
// Mostly Mutual (Dain 2026-12-09): a player's insured car we destroyed (we're who it burned for): our game bills us its
// deductible at once (paytx.js), and their claim is free
function checkDeductibles() {
  for (const v of vehicles) if (v.exploded && v.owner && v.owner !== net.uid && v.burnBy === net.uid) pay.selfCharge(v.owner, nameOf(v.owner), claimFee(v.ti), v.T.name, `${v.id}:${Math.round(v.burnAt || 0)}`);
}
function checkRings() {
  const t = performance.now();
  // a guest: once the owner has left their place (or the game), out you go too (a couple of seconds' grace for their
  // position to arrive; going through to their garage keeps them under the same door)
  if (hostOf) {
    const R = interior.room;
    if (!R?.guest || R.prop !== hostOf.p) { if (!propcut.active()) hostOf = null; }
    else {
      const r = remotes.get(hostOf.uid), gy = W.groundHeight(hostOf.p.x, hostOf.p.z);
      const home = r && !r.dead && r.y < gy - 200 && Math.hypot(r.x - hostOf.p.x, r.z - hostOf.p.z) < 25;
      hostOf.gone = home ? 0 : hostOf.gone || t;
      if (hostOf.gone && t - hostOf.gone > 2500 && !me.dead && !shopOpen && !propcut.active()) { ui.flashPrompt(`${hostOf.name} left, so you headed out too`); hostOf = null; leaveHome(); }
    }
  }
  if (ringing && t - ringing.at > RING_WAIT + 5000) { ringing = null; ui.flashPrompt('Nobody answered'); }
  for (let i = rings.length - 1; i >= 0; i--) if (t - rings[i].at > RING_WAIT || interior.room?.prop !== rings[i].p) rings.splice(i, 1);
  if (!rings.length || !playing || paused || shopOpen || me.dead || me.enter || phone.isOpen() || propcut.active() || modshop.active()) return;
  const r = rings.shift();
  choose('Doorbell', `${r.name} is at the door`, [{ label: 'Let them in', go: () => answerRing(r, true) }, { label: "Don't answer", go: () => answerRing(r, false) }]);
}
// in at your front door: the walk-in cut-scene (propcut.js), or just the fade
function walkIn(p, part) {
  if (me.dead || me.veh || interior.room) return;
  me.crouch = false; me.move = null; cover.leave(); anim.stop(); myAct = null;
  if (!propcut.walkIn(p, part, me)) enterHome(p, part);
}
// out of your place on foot: fade, then out of the front door onto the sidewalk (propcut.js), or just the fade
function leaveHome() {
  const p = interior.room?.prop;
  if (!p) { leaveRoom(); return; }
  keys.clear(); fadeEl.style.opacity = '1';
  setTimeout(() => {
    if (interior.room?.prop !== p) { fadeEl.style.opacity = '0'; return; }
    outOfRoom(); me.move = null; camPitch = 0.12; camDist = null;
    if (!me.dead && propcut.walkOut(p)) return;
    const o = property.doorOut(p);
    me.x = o.x; me.z = o.z; me.y = o.y; me.vy = me.vx = me.vz = 0; me.h = o.h; camYaw = o.h;
    fadeEl.style.opacity = '0';
  }, 350);
}
// the door inside: out to the street, or through to the place's other room
function atHomeExit() {
  const R = interior.room, p = R.prop, w = property.homeWord(p);
  if (R.guest) { leaveHome(); return; } // a visitor: just out
  const custom = { label: 'Customize', sub: 'Furniture and decor: scroll an option to see it here', go: () => fur.openCustomize(p, R.part) };
  if (R.part === 'garage') choose('Garage', property.fullName(p), [{ label: 'Leave on foot', go: leaveHome }, property.hasHome(p) && { label: `Go to ${w}`, go: () => enterHome(p, 'home') }, custom]);
  else choose(placeTitle(p), property.fullName(p), [{ label: 'Leave', go: leaveHome }, property.hasGarage(p) && { label: 'Go to garage', sub: `${garage.carsAt(p.id).length} of ${p.slots} cars`, go: () => enterHome(p, 'garage') }, custom]);
}
// Video games on the TV in your own place (Dain 2026-12-15: apartments, houses and garage lounges with a TV): the game
// plays on that TV's screen (story/screens.js, the same one Flynn plays), you sit back with the controller (anim 'game'),
// and the camera holds over your shoulder on the screen. Its keys are its own while it's up; Esc quits.
let tvGame = null;
function playTvGame(s) {
  if (tvGame || tvGameUp()) return;
  const scr = s.screen, P = new THREE.Vector3(), N = new THREE.Vector3();
  scr.getWorldPosition(P); scr.getWorldDirection(N); N.y = 0; N.normalize();
  // stand a bit back from the screen, facing it; the camera behind your head, looking at the screen
  const d = Math.max(1.5, Math.min(2.2, Math.hypot(me.x - P.x, me.z - P.z)));
  me.x = P.x + N.x * d; me.z = P.z + N.z * d; me.h = Math.atan2(P.x - me.x, P.z - me.z); camYaw = me.h;
  if (me.weapon) selectWeapon(0);
  const was = scr.material; scr.material = new THREE.MeshBasicMaterial({ map: gameTex(), toneMapped: false });
  const pad = { lean: 0, react: null, rt: 0 }; me.ch.game = pad; anim.play('game', 1, { loop: true });
  const back = d + 1.05; // (over the right shoulder, high and well to the side: the head stays off the screen)
  camHold([P.x + N.x * back - N.z * 1.0, P.y + 0.85, P.z + N.z * back + N.x * 1.0], [P.x - N.z * 0.15, P.y - 0.05, P.z + N.x * 0.15]);
  const tick = setInterval(() => { pad.rt = Math.max(0, pad.rt - 0.05); if (pad.rt <= 0) pad.react = null; }, 50);
  tvGame = { s };
  roodhouse(180, { world: true, steer: (x) => { pad.lean += (x - pad.lean) * 0.25; }, react: (r) => { pad.react = r; pad.rt = r === 'fail' ? 1.4 : 0.8; } })
    .then((cash) => { if (cash > 0) ui.addFeed(`James Roodhouse Town 5: $${cash.toLocaleString('en-US')} (fake money)`); })
    .finally(() => {
      clearInterval(tick); camHold(null); me.ch.game = null; anim.stop('game');
      scr.material.dispose(); scr.material = was;
      tvGame = null;
    });
}
function useHome() {
  const s = property.insideNear(me.x, me.z), p = interior.room.prop;
  if (!s) return;
  if (s.kind === 'exit') atHomeExit();
  else if (s.kind === 'bed') sleepHome();
  else if (s.kind === 'wardrobe') clothesMenu(openShop, 'Wardrobe', () => clothingItems().filter((i) => ![4, 5, 16, 17].includes(i.slot)).map((i) => ({ ...i, price: 0 }))); // (no barber or tattoos at home)
  else if (s.kind === 'tv') {
    const on = s.screen.material.color?.getHex?.() !== 0x0a0a0c;
    choose('TV', property.fullName(p), [
      { label: 'Play James Roodhouse Town 5', sub: 'Roodhouse Games, 2026. WASD / arrows drive, grab the cash, dodge the cop. Esc quits', go: () => playTvGame(s) },
      { label: on ? 'Turn it off' : 'Watch TV', go: () => ui.flashPrompt(property.toggleTv(s) ? 'TV on' : 'TV off') },
    ]);
  }
  else if (s.kind === 'car') {
    const hangarMod = property.isHangar(p) && s.c.v.T.mil; // (your jet or tank: a hangar's crew does its mods, no upgrade needed)
    if (!property.hasModShop(p) && !hangarMod) { driveOut(p, s.slot); return; }
    choose(s.c.v.T.name, property.fullName(p), [{ label: 'Drive it out', go: () => driveOut(p, s.slot) }, { label: 'Customize', sub: hangarMod ? 'Hangar crew: paint, engine and armor' : 'Your mod shop: paint, wheels, performance and more', go: () => customizeHere(p, s) }]);
  } else if (s.kind === 'gunbench') useGunbench(s);
  else if (s.kind === 'modbench') {
    if (property.hasModShop(p)) { ui.flashPrompt('Walk up to a car and press E to customize it'); return; }
    openShop('Garage upgrade', [{ label: 'Mod shop', sub: 'Customize your cars right here in your garage: everything the drive-in shops do', price: property.MODSHOP_PRICE,
      buy: () => { property.buyModShop(p, () => true); closeShop(); enterHome(p, 'garage'); } }], null, { sub: property.fullName(p), close: 'Cancel' });
  }
}
// the mod menu on a car standing in your garage; what you buy goes straight onto the stored car
function customizeHere(p, s) {
  const v = s.c.v;
  const R = interior.room;
  // the other cars in the garage step out of the picture while you work on this one (the camera swings round it)
  const hid = (R?.parked || []).map((c) => c.v).filter((o) => o && o !== v);
  for (const o of hid) o.mesh.visible = false; // (garage cars are only looks, outside the vehicles loop: nothing else shows them)
  bodyShop(v, { name: `${property.fullName(p)} · Mod shop`, bounds: R?.half ? { x: R.x, z: R.z, hx: R.half[0], hz: R.half[1], top: R.y + (R.ceil || 3.4) } : null, closed: () => { garage.setMods(s.slot, v.mods); for (const o of hid) if (o.mesh) o.mesh.visible = true; } });
}
// the help box at a door (Dain 2026-12-08: he didn't know E opens them; only these spots get one): your door or a For
// Sale sign on foot, your garage spot at the wheel, the door inside your place. Also puts you back in the room if you
// somehow end up outside its walls.
function propertyHint() {
  if (!playing || me.dead || paused || shopOpen || me.enter || me.sitAt || phone.isOpen() || propcut.active() || modshop.active()) return '';
  if (STORY) { const sh = story.hint(me); if (sh) return sh; } // (Flynn's TV: James Roodhouse Town 5)
  else { const hh = heist.hint() || cheist.hint() || scoutHint() || cscoutHint() || rob.hint() || robt.hint() || loot.hint(me); if (hh) return hh; } // (the bank heist and its scouting setup; robberies: a safe, a case, an ATM, a fence)
  const R = interior.room;
  if (R?.own) {
    const s = property.insideNear(me.x, me.z);
    if (s?.kind === 'lost') { me.x = R.entry.x; me.z = R.entry.z; me.y = R.y; me.vy = 0; return ''; }
    if (s?.kind === 'gunbench' && !shopOpen) return 'Press <kbd>E</kbd> to use the gunsmith bench'; // (Phase 10, GUN-01)
    return s?.kind === 'exit' ? 'Press <kbd>E</kbd> to leave' : s?.kind === 'tv' && !tvGame ? 'Press <kbd>E</kbd> to use the TV' : ''; // (the TV: Dain 2026-12-15, video games on it)
  }
  if (!STORY) { const ah = act.hint() || careers.hint(); if (ah) return ah; } // (an activity's start spot, a career depot: src/activities, src/careers.js)
  if (R) return biz.doorHint(me, R);
  if (!me.seat) { const oh = offerHint(me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z, me.veh); if (oh) return oh; } // a street event waiting to be started
  if (me.veh) { const pp = !me.seat && property.padNear(me.veh.x, me.veh.z); return pp && pp.id !== padSkip && property.storableAt(pp, me.veh) && landed(me.veh) ? `Press <kbd>E</kbd> to park in your ${property.isHangar(pp) ? 'hangar' : 'garage'}` : ''; }
  const pd = !me.swim && property.doorNear(me.x, me.z);
  if (!pd && !me.swim) return biz.doorHint(me, null) || crewbiz.doorHint(me);
  return !pd ? '' : property.isOwned(pd.id) ? 'Press <kbd>E</kbd> to enter' : inAt(pd).length ? 'Press <kbd>E</kbd> to ring the doorbell' : 'Press <kbd>E</kbd> to see the listing';
}
// sleep: health back and the game saved. The clock is shared online, so only alone (offline) do you sleep till morning
function sleepHome() {
  keys.clear(); fadeEl.style.opacity = '1';
  setTimeout(() => {
    me.hp = 100; resetDrunk();
    let msg = 'You had a nap';
    if (!net.online && adm.clockFrozen === null) {
      adm.clockOff += msToHour(net.now() + adm.clockOff, 8); msg = 'You slept until morning';
    }
    saveNow();
    fadeEl.style.opacity = '0'; ui.flashPrompt(`${msg} · health restored, game saved`);
  }, 1600);
}
// drive in: the car goes into this place's garage (yours from now on, with its mods) and you're inside next to it
const landed = (v) => !(v.T.plane || v.T.heli) || v.y - W.groundHeight(v.x, v.z) < 2.5; // (an aircraft over a hangar's apron spot: on the ground)
function storeCar(p) {
  const v = me.veh, hg = property.isHangar(p), word = hg ? 'hangar' : 'garage';
  if (!property.storableAt(p, v)) { ui.flashPrompt(v.T.police || v.T.siren ? `The ${word} won't take that` : hg ? (v.T.mil ? 'Only military hardware you own goes in your hangar' : 'The hangar is for aircraft') : "That won't fit in a garage"); return; }
  if (!landed(v)) { ui.flashPrompt('Land first'); return; }
  if (wanted.stars > 0) { ui.flashPrompt('Lose the cops first'); return; }
  if (Math.hypot(v.vx || 0, v.vz || 0) > 4) { ui.flashPrompt('Slow down'); return; }
  const kept = garage.cars().filter((c) => c.where === p.id && !c.dead); // (a car of yours that's out still has its bay here)
  if (!kept.some((c) => c.i === v.personal) && kept.length >= p.slots) { ui.flashPrompt(`This ${word} is full (${p.slots} ${hg ? 'aircraft' : 'cars'})`); return; }
  const go = (part) => {
    if (me.veh === v && propcut.driveIn(p, part, v)) return; // the door goes up and in it drives (propcut.js parked() below)
    keys.clear(); fadeEl.style.opacity = '1';
    setTimeout(() => {
      if (me.veh !== v) { fadeEl.style.opacity = '0'; return; }
      const slot = garage.storeCar(v, p.id);
      if (slot < 0) { fadeEl.style.opacity = '0'; ui.flashPrompt('You own as many cars as you can keep'); return; }
      enterHome(p, part, part === 'garage' ? slot : -1, true); // (garage.storeCar took the car off the street)
      fadeEl.style.opacity = '0';
      ui.flashPrompt(`${v.T.name} stored in your ${word}`);
    }, 350);
  };
  choose(hg ? 'Hangar' : 'Garage', property.fullName(p), [{ label: 'Enter garage', go: () => go('garage') }, property.hasHome(p) && { label: `Enter ${property.homeWord(p)}`, sub: 'The car stays in the garage', go: () => go('home') }]);
}
// walk up to a car in your garage: E drives it out onto the street by the garage spot
function driveOut(p, slot) {
  fadeEl.style.opacity = '1';
  setTimeout(() => {
    const at = property.outSpot(p);
    if (!garage.carsAt(p.id).some((q) => q.i === slot)) { fadeEl.style.opacity = '0'; return; }
    outOfRoom();
    const v = garage.spawnAt(slot, { x: at.x, z: at.z, h: at.h, y: W.groundHeight(at.x, at.z) });
    if (!v) { fadeEl.style.opacity = '0'; return; }
    v.h = at.h; padSkip = p.id;
    me.x = v.x; me.z = v.z; me.y = v.y; me.vy = 0; camYaw = v.h;
    me.enter = { v, phase: 'walk', t: 0, seat: 0 }; v.unlocked = true; finishEnter(v);
    if (me.veh === v && propcut.driveOut(p, v)) return; // out through the garage door (propcut.js fades back in)
    fadeEl.style.opacity = '0';
  }, 350);
}
// a purchase at a counter: you hand over the cash, the clerk hands you the goods
function counterSale() {
  if (me.veh) return;
  anim.play('give', 0.55).then('take', 0.55);
  const R = interior.room;
  if (R?.clerk) R.clerkAct = { at: performance.now(), seq: [['take', 0.55], ['give', 0.55]] };
}
// corner stores and gas stations sell basic rounds at the counter while you aren't robbing them
const BASIC_AMMO = ['Pistol', 'SMG', 'Shotgun', 'Heavy Pistol', 'Revolver', 'Micro SMG', 'Sawed-Off'];
function canBuyAtCounter() {
  const R = interior.room;
  return !!R && R.kind === 'rob' && !!R.clerk && !R.clerk.dead && interior.nearCounter(me.x, me.z) && !aiming && !(R.store.progress > 0) && !R.store.alarmed;
}
// Everyone owns every weapon, so the shop sells ammo packs and discounted full loadouts (Arnett Arms only, with armor).
function gunShopItems(basic = false) {
  // 0.9.00: weapons are bought (each comes with a full mag and a box of ammo), then ammo for the ones you own.
  // A corner store sells only the everyday ammo (BASIC_AMMO) for guns you have.
  const items = [], guns = [];
  WEAPONS.forEach((w, i) => {
    const own = me.owned.has(i);
    if (!own) {
      if (basic || !w.price) return;
      guns.push({ pic: w.model, picName: w.name, label: w.name, sub: w.melee ? 'Melee weapon' : `Comes with ${w.grenade ? w.ammoPack + ' ' + w.name.toLowerCase() + 's' : 'a full mag and ' + w.ammoPack + ' ' + (w.flame ? 'fuel' : 'rounds')}`, price: w.price, weapon: true,
        ok: () => !me.owned.has(i), buy: () => { me.owned.add(i); if (!w.melee) { const a = ammoOf(i); a.mag = w.grenade ? 1 : w.mag; a.res += w.grenade ? w.ammoPack - 1 : w.ammoPack; } selectWeapon(i); markDirty(); } });
      return;
    }
    if (w.melee || w.inf || (basic && !BASIC_AMMO.includes(w.name))) return;
    const a = ammoOf(i), unit = w.grenade ? (w.sticky ? 'bombs' : w.name.toLowerCase() + 's') : w.flame ? 'fuel' : w.launcher ? 'grenades' : 'rounds', have = UNLIMITED_AMMO ? 'unlimited' : w.grenade ? a.mag + a.res : a.res;
    items.push({ pic: w.model, picName: w.name, label: w.grenade ? `${w.name}s` : `${w.name} ${w.flame ? 'fuel' : 'ammo'}`, sub: `+${w.ammoPack} ${unit} · you have ${have}`, price: w.ammoPrice, buy: () => { a.res += w.ammoPack; refreshWeaponHud(); markDirty(); } });
    if (basic) return;
    const price = Math.round((w.ammoPrice * 2.5) / 10) * 10;
    items.push({ pic: w.model, picName: w.name, label: `${w.grenade ? w.name : w.name + " " + (w.flame ? "fuel" : "ammo")} crate`, sub: `+${w.ammoPack * 3} ${unit} (save $${(w.ammoPrice * 3 - price).toLocaleString('en-US')})`, price, buy: () => { a.res += w.ammoPack * 3; refreshWeaponHud(); markDirty(); } });
  });
  if (!basic) items.push({ label: 'Body armor', sub: 'Full armor', price: 250, ok: () => me.armor < 100, buy: () => { me.armor = 100; markDirty(); } });
  if (!basic && !STORY) items.push({ label: 'Parachute', sub: me.hasChute ? 'You have one packed' : 'For BASE jumps and bailing out: one jump', price: 500, ok: () => !me.hasChute, buy: () => { me.hasChute = true; act.chuteBought(true); } }); // (kept in this browser until it's pulled: src/activities)
  const ws = !basic && gunStore && gunModGuns().length ? [{ label: 'Customize your guns', sub: 'Suppressors, sights and scopes, grips, mags, lights and lasers, tracers, paint', tag: '›', act: () => workshopMenu(gunStore) }] : []; // (at a gun store's counter; the site has its own workshop)
  return [...ws, ...guns, ...items]; // (the guns first, then ammo for the ones you have)
}
// ---------- gun store mods (src/gunmods.js): the workshop at the counter and on the Arnett Arms site ----------
let gunStore = null; // the gun store whose counter you're at (the workshop row)
let gmPreview = null; // { i, c }: a part shown on the gun in your hands while its row is picked in the workshop
const gmCode = (i) => (gmPreview && gmPreview.i === i ? gmPreview.c : gunmods.code(i));
function setGunMods(a, a2) {
  gunmods.setData(a, WEAPONS.length, a2); gunmods.applyStats(WEAPONS);
  WEAPONS.forEach((w, i) => { const am = me.ammo[i]; if (am && !w.melee && !w.grenade && am.mag > w.mag) { am.res += am.mag - w.mag; am.mag = w.mag; } }); // (a smaller mag fitted: the spare rounds go back in the box)
}
function gunModsChanged(i) { setGunMods(gunmods.data(), gunmods.data2()); gunbench.preview(i, gunmods.code(i)); if (i === me.weapon) { me.reloadT = 0; refreshWeaponHud(); } markDirty(); }
const laserRay = (o, d) => raycast(o, d, 60).t; // (your laser stops on what it hits)
// once a frame: the scope view (4x / 8x and the built-in scopes) and the red dot / holo crosshair
function gunView(w, gun) {
  const on = aiming && gun && !me.dead && !me.veh && !me.swim;
  gunmods.scopeView(on ? combat.aimBlend() : 0, w.scope ? (w.mod?.zoom >= 8 || (w.base?.scope && w.name === 'Sniper' && !(w.mod?.zoom >= 4)) ? '8' : '4') : '', w.mod?.scopeFx || '');
  gunmods.crosshairKind(on && w.mod?.sight === 1 ? 'dot' : on && w.mod?.sight === 2 ? 'holo' : '');
}
// what the workshop offers on gun i: [{ k, name, opts: [{ j, n, d, price, state: fitted | owned | buy }] }]
function gunModCats(i) {
  const w = WEAPONS[i], f = gunmods.fits(w.model); if (!f) return [];
  return gunmods.SHOP_ORDER.map((k) => gunmods.CAT[k]).filter((C) => f[C.k]).map((C) => ({ k: C.k, name: C.name, opts: [0, ...f[C.k]].map((j) => ({ j, n: C.opts[j].n, d: C.opts[j].d || '', price: gunmods.price(w, C.k, j),
    state: gunmods.part(gunmods.code(i), C.k) === j ? 'fitted' : gunmods.owned(i, C.k, j) ? 'owned' : 'buy' })) }));
}
const gunModGuns = () => WEAPONS.map((w, i) => ({ i, w })).filter(({ i, w }) => me.owned.has(i) && gunmods.fits(w.model)).map(({ i, w }) => ({ i, name: w.name, pic: w.model, desc: gunmods.describe(w.model, gunmods.code(i)) }));
// fit a part (buying it first if needed: the price is taken by the caller); returns false if it can't go on
function gunModTake(i, k, j) {
  if (!me.owned.has(i) || !gunmods.canFit(WEAPONS[i].model, k, j)) return false;
  if (gunmods.owned(i, k, j)) gunmods.fit(i, k, j); else gunmods.buy(i, k, j);
  gunModsChanged(i); return true;
}
gunbench.initGunbench({ scene, weapons: WEAPONS, weaponModel, dress: (m, model, c) => gunmods.dress(m, model, c) });
// E at the gunsmith bench in your garage: the gun mod menu, with the gun turning on the bench in front of the camera
function useGunbench(s) {
  if (!gunModGuns().length) { ui.flashPrompt('No gun you own takes parts'); return; }
  gunbench.open(s, interior.room.y);
  const i = gunmods.fits(WEAPONS[me.weapon].model) && me.owned.has(me.weapon) ? me.weapon : gunModGuns()[0].i;
  gunbench.preview(i, gunmods.code(i));
  workshopMenu('Gunsmith bench');
}
const gunModsApi = { guns: gunModGuns, cats: gunModCats, take: gunModTake, owned: (i, k, j) => gunmods.owned(i, k, j) };
function workshopMenu(store) {
  const back = { label: 'Back', sub: 'Guns and ammo', tag: '‹', act: () => openShop(store, gunShopItems(), gunShopItems) };
  const rows = gunModGuns().map((g) => ({ ...(gunbench.on() ? {} : { pic: g.pic, picName: g.name }), label: g.name, sub: g.desc, tag: '›', act: () => { selectWeapon(g.i); gunModMenu(store, g.i); }, peek: () => gunbench.preview(g.i, gunmods.code(g.i)) }));
  openShop(store, gunbench.on() ? rows : [...rows, back], null, { sub: 'Customize · pick a gun', close: 'Leave', onClose: () => { gmPreview = null; } });
}
function gunModMenu(store, i) {
  const w = WEAPONS[i];
  const rows = () => [...gunModCats(i).map((c) => ({ ...(gunbench.on() ? {} : { pic: w.model, picName: w.name }), label: c.name, sub: c.opts.find((o) => o.state === 'fitted')?.n || '', tag: '›', act: () => gunModCat(store, i, c.k) })),
    { label: 'Back', sub: 'Your guns', tag: '‹', act: () => workshopMenu(store) }];
  gmPreview = null; gunbench.preview(i, gunmods.code(i));
  openShop(store, rows(), rows, { sub: `Customize · ${w.name}`, close: 'Leave', onClose: () => { gmPreview = null; } });
}
function gunModCat(store, i, k) {
  const w = WEAPONS[i];
  const rows = () => [...(gunModCats(i).find((c) => c.k === k)?.opts || []).map((o) => {
    const peek = () => { gmPreview = { i, c: gunmods.withPart(gunmods.code(i), k, o.j) }; gunbench.preview(i, gmPreview.c); if (me.ch.held && me.weapon === i) gunmods.dress(me.ch.held, me.ch.heldName, gmCode(i)); };
    if (o.state === 'fitted') return { label: o.n, sub: o.d, tag: 'Fitted', act: () => {}, peek };
    if (o.state === 'owned') return { label: o.n, sub: o.d, tag: 'Owned · fit it', act: () => { gunModTake(i, k, o.j); fx.soundCash(); }, peek };
    return { label: o.n, sub: o.d, price: o.price, ok: () => me.owned.has(i), buy: () => gunModTake(i, k, o.j), peek };
  }), { label: 'Back', sub: w.name, tag: '‹', act: () => gunModMenu(store, i) }];
  openShop(store, rows(), rows, { sub: `${w.name} · ${gunmods.CAT[k].name}`, close: 'Leave', onClose: () => { gmPreview = null; } });
}
// Arnett Auto: the mod shop and personal cars live in garage.js, the looks and horns in carmods.js (v.mods)
function bodyShop(v, o) { shopOpen = true; paused = true; keys.clear(); mouseDown = false; document.exitPointerLock?.(); garage.openModShop(v, o); }
// in a mod shop's drive in / out (modshop.js moves the car): the driver sits at the wheel
function shopSeat(v, dt) {
  me.x = v.x; me.z = v.z; me.y = v.y; me.h = v.h; me.vx = me.vz = 0; me.moveSpeed = 0; me.ch.g.visible = true;
  if (v.T.bike) { riderPose(me.ch, v); animateCharacter(me.ch, dt, { sit: true }); }
  else { const p = seatPos(v, 0); me.ch.g.position.set(p.x, p.y, p.z); me.ch.g.rotation.set(0, v.h, 0); animateCharacter(me.ch, dt, { drive: true, steer: 0 }); }
  writeVeh(v);
}
// fixed in place (same mesh: plate, rims, neon stay); repair() straightens panels, refits lost parts, glass and lamps, applyMods puts the tint back
function repairCar(v) { v.hp = v.T.hp; v.burnAt = 0; v.burnBy = ''; fx.stopFire(v.fire); v.fire = null; v.flat = false; repair(v); applyMods(v); writeVeh(v, true); }
pay.initPay({ send: sendEvent, uid: () => net.uid, players: () => net.players, online: () => net.online, text: (f, m) => phone.text(f, m), sound: () => fx.soundCash(), save: () => saveNow(), name: () => me.name, ready: () => profileReady, friends: () => friends.list() });
if (!STORY) {
  initFaults();
  trade.initTrade({ name: () => me.name, ready: () => profileReady, busy: () => me.dead || !playing,
    others: () => [...remotes.values()].filter((r) => !r.dead && Math.abs((r.y || 0) - me.y) < 6).map((r) => ({ uid: r.uid, name: r.name, d: Math.hypot((r.vehObj ? r.vehObj.x : r.x) - (me.veh ? me.veh.x : me.x), (r.vehObj ? r.vehObj.z : r.z) - (me.veh ? me.veh.z : me.z)) })),
    text: (f, m, r) => phone.text(f, m, r), flash: (t) => ui.flashPrompt(t), open: () => phone.openWeb('trade', null, 'phone'), sound: () => fx.soundCash(), save: () => saveNow() });
}
initCarMkt({ name: () => me.name, ready: () => profileReady, text: (f, m) => phone.text(f, m), sound: () => fx.soundCash(), save: () => saveNow() });
initCoins({ name: () => me.name, ready: () => profileReady, sound: () => fx.soundCash(), save: () => saveNow() });
market.watchShorts({ addBank, name: () => me.name, text: (f, m) => phone.text(f, m), save: () => saveNow() }); // short positions' margin calls; trades credited to you in the news
initPayouts({ db: roomDb, uid: () => net.uid, ready: () => profileReady, save: () => saveNow() });
// poker: a seat left behind when the game closed mid-table, or one the dealer cleared, comes back as chips (src/poker.js)
initPoker({ name: () => me.name });
let pokerChk = 0;
setInterval(() => { if (net.online && profileReady && playing && !STORY && (pokerChk++ % 12 === 0)) recoverPoker().then((n) => { if (n) { ui.addFeed(`+$${n.toLocaleString('en-US')} in chips from the poker table`); saveNow(); } }).catch(() => {}); }, 45000);
bounty.initBounty({ rulesP2: probeP2, noContract: (uid) => (crews.allowed(uid, 'contract') ? '' : crews.mate(uid) ? 'Your crew doesn\'t allow contracts on crewmates' : 'Your crew doesn\'t allow contracts on allies'), rules: probeRules, alive: () => playing && !me.dead, hiding: () => !!interior.room?.own || underMap() || passive.isOn(), db: roomDb, uid: () => net.uid, players: () => net.players, online: () => net.online, now: () => net.now(), myName: () => me.name, feed: (t) => ui.addFeed(t), text: (f, m) => phone.text(f, m), kill: (text) => sendEvent('kill', { text }), sound: () => fx.soundCash(), save: () => saveNow(),
  alert: (total, added) => { ui.announce('CONTRACT ON YOU', `${added < total ? `+$${added.toLocaleString('en-US')}: ` : ''}$${total.toLocaleString('en-US')} on your head. Stay alive ${bounty.SURVIVE / 60000} minutes and it's yours`, '#ff3b30'); fx.soundLock(true); },
  pos: () => ({ x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }), posOf: (uid) => { const r = remotes.get(uid); return r && !r.dead ? { x: r.x, z: r.z } : null; } });
// a car that came out of another player's garage (deliverCar: its id is 'a' + their uid + '_d...'), even before its record says whose
const myIdTag = () => `a${(net.uid || 'me').replace(/[^A-Za-z0-9]/g, '').slice(0, 28)}_`;
const othersCar = (v) => !!v && typeof v.id === 'string' && /^a[A-Za-z0-9]{1,28}_d/.test(v.id) && !v.id.startsWith(myIdTag()) && v.personal === undefined;
garage.initGarage({ othersCar, spawn: (ti, c, label) => deliverCar(ti, label, c), remove: (v) => { removeVehicle(v.id); resetVehicle(v); }, vehicles: () => vehicles, myVeh: () => (me.seat ? null : me.veh), repair: repairCar, writeVeh: (v) => writeVeh(v, true), close: closeShop, saved: () => markDirty(),
  // who wrecked a personal car: another player (they pay the deductible), else null (you, the police, townspeople)
  destroyer: (v) => { const u = v.burnBy || ''; return u && u !== net.uid && u !== 'police' && net.players[u] ? { uid: u, name: nameOf(u) } : null; }, // (burnBy: the same player whose own game bills them, checkDeductibles)
  // a bought plane at the airport, a boat at a marina, a car in a property garage: an exact spot
  spawnAt: (ti, c, sp) => { const f = sp.y === undefined || sp.y > W.groundHeight(sp.x, sp.z) - 20 ? freeSpot(vehicles, sp.x, sp.z, sp.h || 0, ti, { reach: 20, y: sp.y ?? W.groundHeight(sp.x, sp.z) }) : null; if (f && (f.x !== sp.x || f.z !== sp.z)) sp = { ...sp, x: f.x, z: f.z }; /* (outside: never inside another car; a room under the street keeps its spot) */ const v = makeVehicle(newId('d'), ti, c, sp); if (sp.y !== undefined) v.y = sp.y; v.stolenOnce = true; v.keep = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); writeVeh(v, true); return v; },
  forget: (id) => { removeVehicle(id); farVeh.delete(id); pendingVeh.delete(id); const o = vehById.get(id); if (o && o !== me.veh) resetVehicle(o); }, // an old personal car, near or far
  scrap: (v) => { if (me.veh === v) ejectMe(); if (v.id[0] === 'k') takenSpots.add(v.id); removeVehicle(v.id); resetVehicle(v); }, // sold or put away: gone from the street
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
  player: () => ({ x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }) });
initThumbs(renderer, scene); initFurnThumbs(renderer, scene); initWeaponThumbs(renderer, scene);
ebikes.initEbikes({ scene, vehicles: () => vehicles, add: (v) => { scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); }, remove: (v) => { removeVehicle(v.id); resetVehicle(v); }, make: makeVehicle, newId, myVeh: () => (me.seat ? null : me.veh), writeVeh });
// ---- clothing store: Tim's Threads (outfits, a barber, tattoos and masks)
const COLS = [['White', 0], ['Black', 1], ['Grey', 2], ['Navy', 4], ['Blue', 5], ['Red', 7], ['Maroon', 8], ['Green', 9], ['Olive', 10], ['Khaki', 11], ['Brown', 12], ['Gold', 14], ['Orange', 15], ['Pink', 16], ['Purple', 17], ['Teal', 18]];
const HAIR_COLS = [['Black', 0], ['Dark brown', 1], ['Brown', 3], ['Auburn', 4], ['Blonde', 6], ['Grey', 7], ['Pink', 10], ['Blue', 11]];
const NAMES = { tee: 'T-shirt', tank: 'Tank top', polo: 'Polo', shirt_s: 'Short-sleeve shirt', shirt_l: 'Dress shirt & tie', hoodie: 'Hoodie', zip: 'Zip jacket', suit: 'Suit jacket', sweater: 'Sweater', flannel: 'Flannel', track: 'Track jacket', blouse: 'Blouse', varsity: 'Varsity jacket', coat: 'Winter coat', hivis: 'Hi-vis vest',
  jeans: 'Jeans', slacks: 'Slacks', shorts: 'Shorts', cargo: 'Cargo pants', sweats: 'Sweatpants', skirt: 'Skirt', sneaker: 'Sneakers', dress: 'Dress shoes', boot: 'Boots',
  short: 'Short', crew: 'Crew cut', buzz: 'Buzz cut', curly: 'Curly', afro: 'Afro', mohawk: 'Mohawk', balding: 'Bald patch', long: 'Long', bob: 'Bob', shoulder: 'Shoulder length', pony: 'Ponytail', bun: 'Bun', dreads: 'Dreadlocks',
  cap: 'Baseball cap', beanie: 'Beanie', hard: 'Hard hat', full: 'Full beard', goatee: 'Goatee', mustache: 'Mustache', shades: 'Sunglasses', clear: 'Glasses', ski: 'Ski mask', tim: 'Tim Arnett mask',
  puffer: 'Puffer jacket', denim: 'Denim jacket', jersey: 'Sports jersey', scrubs: 'Scrubs', chore: 'Work jacket', graphic: 'Quad Cities tee', camo: 'Camo hunting jacket', cardigan: 'Cardigan', torn: 'Torn T-shirt', leggings: 'Leggings',
  trucker: 'Seed cap', cowboy: 'Cowboy hat', bucket: 'Bucket hat', sidepart: 'Side part', slick: 'Slicked back', fade: 'Skin fade', pixie: 'Pixie cut', wavy: 'Long waves', braids: 'Braids', manbun: 'Man bun', flattop: 'Flat top', spiky: 'Spiky', cornrows: 'Cornrows', pompadour: 'Pompadour', mullet: 'Mullet', chinstrap: 'Chin strap', boxed: 'Short beard' };
// Flynn's clothes in story mode: his own look until he buys something (a clothes store), then that, kept with the story save
function storyLook() { try { const l = JSON.parse(localStorage.getItem('tat-story-look') || 'null'); if (Array.isArray(l) && l.length >= 19) return normLook(l); } catch { /* private mode */ } return FLYNN_LOOK.slice(); }
function setLook(look) {
  me.look = look;
  if (STORY) try { localStorage.setItem('tat-story-look', JSON.stringify(look)); } catch { /* private mode */ }
  const g = me.ch.g, pos = g.position.clone(), rot = g.rotation.y;
  scene.remove(g); me.ch = makeCharacter(look); scene.add(me.ch.g); me.ch.g.position.copy(pos); me.ch.g.rotation.y = rot;
  netSetLook(look); markDirty();
}
const openClothes = (title) => clothesMenu(openShop, title, clothingItems, { cash: true }); // by category (src/clothesmenu.js)
function clothingItems() {
  const L = () => normLook(me.look).slice();
  const items = [], put = (label, price, k, v, sub) => items.push({ label, sub, price, slot: k[0], buy: () => { const l = L(); for (let i = 0; i < k.length; i++) l[k[i]] = v[i]; setLook(l); } });
  for (const n of ['tee', 'tank', 'polo', 'shirt_s', 'shirt_l', 'hoodie', 'zip', 'suit', 'sweater', 'flannel', 'track', 'blouse', 'varsity', 'coat', 'hivis', 'puffer', 'denim', 'jersey', 'scrubs', 'chore', 'graphic', 'camo', 'cardigan', 'torn']) put(`Top: ${NAMES[n]}`, 40, [6], [TOPS.indexOf(n)]);
  for (const [n, c] of COLS) put(`Top colour: ${n}`, 10, [7], [c]);
  for (const [n, c] of COLS) put(`Second colour: ${n}`, 10, [8], [c], 'Stripes, collars, the shirt under a jacket');
  for (const n of ['jeans', 'slacks', 'shorts', 'cargo', 'sweats', 'skirt', 'leggings', 'scrubs']) put(`Bottoms: ${NAMES[n]}`, 40, [9], [BOTTOMS.indexOf(n)]);
  for (const [n, c] of [['Denim', 4], ['Light denim', 19], ['Black', 1], ['Grey', 2], ['Khaki', 11], ['Brown', 13], ['Olive', 10], ['White', 0]]) put(`Bottoms colour: ${n}`, 10, [10], [c]);
  for (const n of ['sneaker', 'dress', 'boot']) put(`Shoes: ${NAMES[n]}`, 30, [11], [SHOES.indexOf(n)]);
  for (const [n, c] of [['White', 0], ['Black', 1], ['Brown', 12], ['Red', 7], ['Blue', 5]]) put(`Shoe colour: ${n}`, 10, [12], [c]);
  for (const n of ['cap', 'beanie', 'hard', 'trucker', 'cowboy', 'bucket']) put(`Hat: ${NAMES[n]}`, 25, [13], [HATS.indexOf(n)]);
  for (const [n, c] of COLS.slice(0, 8)) put(`Hat colour: ${n}`, 5, [14], [c]);
  put('No hat', 0, [13], [0]);
  for (const n of ['shades', 'clear']) put(NAMES[n], 20, [15], [GLASSES.indexOf(n)]);
  put('No glasses', 0, [15], [0]);
  for (const n of ['short', 'crew', 'buzz', 'curly', 'afro', 'mohawk', 'long', 'bob', 'shoulder', 'pony', 'bun', 'dreads', 'balding', 'sidepart', 'slick', 'fade', 'pixie', 'wavy', 'braids', 'manbun', 'flattop', 'spiky', 'cornrows', 'pompadour', 'mullet']) put(`Barber: ${NAMES[n]}`, 25, [4], [HAIRS.indexOf(n)]);
  put('Barber: Shave it all off', 15, [4], [0]);
  for (const [n, c] of HAIR_COLS) put(`Hair dye: ${n}`, 15, [5], [c]);
  for (const n of ['full', 'goatee', 'mustache', 'chinstrap', 'boxed']) put(`Barber: ${NAMES[n]}`, 15, [16], [BEARDS.indexOf(n)]);
  put('Barber: Clean shave', 10, [16], [0]);
  put('Tattoo: Arm sleeves', 120, [17], [1], 'Shows with short sleeves');
  put('Laser tattoo removal', 60, [17], [0]);
  put('Mask: Ski mask', 60, [18], [MASKS.indexOf('ski')], 'Covers your face');
  put('Mask: Tim Arnett', 80, [18], [MASKS.indexOf('tim')]);
  put('Take off the mask', 0, [18], [0]);
  return items;
}
// ---- phone: call a mechanic to drop a car off near you
// the mechanic only brings your own cars (garage.js): free, to the street nearest you, with the GPS on it
function callMechanic() {
  if (!playing || me.dead || interior.room) return;
  if (STORY) { // (Flynn's Escape: his only car; Dain 2026-12-15)
    const E = story.escapeCar(), c = E.vehicle();
    if (story.busy()) { ui.flashPrompt('Mechanic: not now'); return; }
    if (c && me.veh === c) { ui.flashPrompt("You're already in your Escape"); return; }
    openShop('Phone: mechanic, your car', [{ label: 'Your Escape', sub: 'dropped at the nearest street', price: 0, buy: () => {
      closeShop(); const sp = E.parkNear(me.x, me.z, true);
      waypoint = { x: sp.x, z: sp.z }; gpsRoute = null; routeT = 0;
      ui.addFeed('Your Escape is parked nearby (follow the GPS)');
    } }]);
    return;
  }
  const list = garage.cars();
  if (!list.length) { ui.flashPrompt("Mechanic: you don't own a car yet. Buy one online at Tim's Discount Wheels"); return; }
  openShop('Phone: mechanic, your cars', list.map((c) => ({
    label: c.name,
    sub: (c.place = c.place.replace(' · call for delivery', ''), c.dead) ? 'Destroyed · claim it on Mostly Mutual first' : c.driving ? "You're driving it" : c.kind !== 'road' || c.hangar ? `${c.place} · they'll set the GPS` : `${c.place} · dropped at the nearest street`,
    price: 0,
    buy: () => {
      if (c.dead) { ui.flashPrompt(`Your ${c.name} was destroyed: claim it on Mostly Mutual`); return; }
      if (c.driving) { ui.flashPrompt(`You're already in your ${c.name}`); return; }
      closeShop(); garage.deliver(c.i);
    },
  })));
}
let deliverN = 0;
// ---------- the wheel's Wardrobe: mask, hat and glasses off and back on (Dain, 2026-12-17) ----------
// What's taken off is remembered (look slot -> value) so it goes back on as it was; kept in the browser.
const WARD = [{ id: 'mask', slot: 18, label: 'Mask', icon: 'mask' }, { id: 'hat', slot: 13, label: 'Hat', icon: 'hat' }, { id: 'glasses', slot: 15, label: 'Glasses', icon: 'glasses' }];
const stowKey = () => (STORY ? 'tat-story-stowed' : 'tat-stowed');
function stowed() { try { const o = JSON.parse(localStorage.getItem(stowKey()) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
function wardrobeItems() {
  const L = normLook(me.look), st = stowed();
  return WARD.map((w) => ({ id: w.id, label: w.label, icon: w.icon, on: L[w.slot] > 0, have: L[w.slot] > 0 || st[w.slot] > 0 }));
}
function wearToggle(id) {
  const w = WARD.find((o) => o.id === id); if (!w || !playing || me.dead) return false;
  if (me.veh || me.swim || me.ch?.rag) { ui.flashPrompt(me.veh ? 'Get out of the vehicle first' : "Can't do that now"); return false; }
  const L = normLook(me.look).slice(), st = stowed();
  if (L[w.slot] > 0) { st[w.slot] = L[w.slot]; L[w.slot] = 0; }
  else if (st[w.slot] > 0) { L[w.slot] = st[w.slot]; delete st[w.slot]; }
  else return false;
  try { localStorage.setItem(stowKey(), JSON.stringify(st)); } catch { /* private mode */ }
  setLook(L);
  return true;
}
let killArm = 0; // the wheel's K (kill yourself): armed by the first press
// phone taxi: fade to black, stream the streets at the waypoint, step out on the sidewalk there
async function taxiTo(x, z) {
  await loading(true, '', 'fade');
  try { await taxiMove(x, z); } finally { setTimeout(() => loading(false), 300); } // (the black screen always lifts)
}
async function taxiMove(x, z) {
  if (inBase(x, z)) ({ x, z } = outsideSpot(x, z)); // (no cabs onto Rock Island Arsenal: dropped outside the nearest gate)
  let sp = W.sidewalkSpot({ x, z, r: 60 });
  if (inBase(sp.x, sp.z)) { const o = outsideSpot(sp.x, sp.z); sp = { x: o.x, z: o.z, h: sp.h }; }
  await preloadFade(sp.x, sp.z);
  manageParked(0, sp.x, sp.z, true);
  outOfRoom(); // (called from inside your place: you leave it)
  const q = W.standSpot(sp.x, sp.z); // (never inside an OSM building's walls)
  me.x = q.x; me.z = q.z; me.h = sp.h; me.y = W.groundHeight(q.x, q.z); me.vy = 0; camYaw = sp.h;
  waypoint = null; gpsRoute = null;
}
function deliverCar(ti, label, color = [0xc62828, 0x1565c0, 0x111214, 0xf2f2f0, 0xe0a526][Math.floor(Math.random() * 5)]) {
  const o = (interior.room && me.outside) || me; // (in the casino: the street by its door, not under it)
  const sp = W.roadSpot(o.x, o.z, 25, 60) || { x: o.x + 6, z: o.z, h: 0 };
  const free = freeSpot(vehicles, sp.x, sp.z, sp.h || 0, ti, { reach: 40, y: W.groundHeight(sp.x, sp.z) }); if (free) { sp.x = free.x; sp.z = free.z; } // (never inside a parked car)
  const v = makeVehicle(newId('d'), ti, color, sp);
  v.stolenOnce = true; v.keep = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v);
  writeVeh(v, true); // everyone sees it from the start (before 2026-12-07 nobody else did until you drove it)
  waypoint = { x: sp.x, z: sp.z }; gpsRoute = null; routeT = 0;
  ui.addFeed(`Your ${label} is parked nearby (follow the GPS)`);
  setTimeout(() => { if (v.personal === undefined) v.keep = false; }, 120000); // personal cars (garage.js) stay put
  return v;
}
// ---------- ~ console / admin commands (admin.js) ----------
async function teleport(x, z, exact) {
  if (!playing || me.dead) return;
  await loading(true, '', 'fade');
  let sp = { x, z };
  if (!exact) { await Promise.race([W.ensureRoads(x - 500, z - 500, x + 500, z + 500), new Promise((r) => setTimeout(r, 8000))]); sp = W.sidewalkSpot({ x, z, r: 60 }) || sp; } // a place name: the nearest sidewalk
  await preloadFade(sp.x, sp.z);
  manageParked(0, sp.x, sp.z, true);
  const y = W.isLand(sp.x, sp.z) ? W.groundHeight(sp.x, sp.z) : W.SWIM_Y, v = !me.seat && me.veh;
  if (v) { v.x = sp.x; v.z = sp.z; v.y = y; v.vx = v.vz = v.speed = 0; writeVeh(v, true); me.x = v.x; me.z = v.z; }
  else {
    if (me.veh) ejectMe();
    if (me.ch.rag) release(me.ch);
    outOfRoom(); me.rag = null; me.move = null; me.enter = null;
    if (me.swim) { me.swim = false; swim.reset(); } // (out of the water; landing in it starts a swim again on its own)
    me.x = sp.x; me.z = sp.z; me.y = y; me.vy = 0;
  }
  setTimeout(() => loading(false), 300);
}
// Admin goto (Dain 2026-12-17: "if there is an open seat in their car i just hop in the passenger, and if they are in a
// building i go into the building too"): a free seat in the car they're in (driven by a player), else the room under the
// street they're in (a shop / the casino by its door, a player's place as a guest: an adm 'guest' event lets their game
// show us), else ''. The caller falls back to standing next to them.
async function joinPlayer(uid) {
  const r = remotes.get(uid);
  if (!r || !playing || me.dead || r.away) return '';
  const v = r.vehObj;
  if (v && !v.exploded && v.driver && v.driver !== net.uid && net.players[v.driver]) {
    const seat = freeSeat(v);
    if (seat) {
      if (me.veh) ejectMe();
      await teleport(v.x + 3, v.z + 3, true);
      if (v.exploded || !driverPlayer(v)) return '';
      const s2 = freeSeat(v); if (!s2) return '';
      me.enter = null; me.exitStep = null; me.rag = null; me.move = null;
      me.veh = v; me.seat = s2; me.ch.g.visible = true; camYaw = v.h; camDist = null;
      if (v.T.plane || v.T.heli) me.hasChute = true;
      ui.flashPrompt(`Riding with ${nameOf(v.driver)}`);
      return 'seat';
    }
  }
  if (!(r.y < W.groundHeight(r.x, r.z) - 200)) return ''; // up top: just go stand by them
  const p = property.doorNear(r.x, r.z, 30);
  if (p) {
    if (me.veh) ejectMe();
    if (interior.room) outOfRoom();
    await teleport(p.x, p.z, true);
    sendEvent('adm', { op: 'guest', to: uid });
    hostOf = { uid, name: r.name, p, gone: 0 };
    property.setGuestBig('');
    enterHome(p, property.hasHome(p) ? 'home' : 'garage', -1, false, true);
    return 'place';
  }
  let st = null, bd = 60;
  for (const s of stores) { const d = Math.hypot(s.x - r.x, s.z - r.z); if (d < bd) { bd = d; st = s; } }
  if (st && (st.kind === 'casino' || st.hall)) {
    if (me.veh) ejectMe();
    if (interior.room) outOfRoom();
    await teleport(st.x, st.z, true);
    enterRoom(st);
    return 'room';
  }
  return '';
}
function spawnCar(ti) {
  const d = 3 + TYPES[ti].len / 2; let x = me.x + Math.sin(camYaw) * d, z = me.z + Math.cos(camYaw) * d;
  const f = freeSpot(vehicles, x, z, camYaw, ti, { reach: 20 }); if (f) { x = f.x; z = f.z; }
  const v = makeVehicle(newId('d'), ti, [0xc62828, 0x1565c0, 0x111214, 0xf2f2f0, 0xe0a526][Math.floor(Math.random() * 5)], { x, z, h: camYaw });
  v.stolenOnce = true; v.keep = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v);
  writeVeh(v, true); // (shared at once, like a delivered car)
  setTimeout(() => { if (v.personal === undefined) v.keep = false; }, 120000);
}
function explodeTarget() {
  const { o, d } = aimRay(), hit = raycast(o, d, 200);
  let v = hit.kind === 'veh' ? hit.ref : null, bd = 40;
  if (!v) for (const c of vehicles) { const dd = Math.hypot(c.x - me.x, c.z - me.z); if (c !== me.veh && !c.exploded && dd < bd) { bd = dd; v = c; } }
  if (!v) return '';
  explodeVehicle(v); return v.T.name;
}
const nearMe = (o, r) => Math.hypot(o.x - me.x, o.z - me.z) < r;
const kickNote = () => {
  let k = null; try { k = JSON.parse(localStorage.getItem('tat-kick') || 'null'); } catch { /* private mode */ }
  const left = k ? Math.ceil((k.until - Date.now()) / 1000) : 0;
  return left > 0 ? `Kicked by an admin${k.reason ? ': ' + String(k.reason).slice(0, 80) : ''}. You can rejoin in ${left} s.` : '';
};
initAdmin({
  me, WEAPONS, eco, wanted, resetWanted, police, refreshWeaponHud, teleport, spawnCar, repairCar, explodeTarget,
  playing: () => playing, waypoint: () => waypoint, vehicles: () => vehicles,
  joinPlayer: (uid) => joinPlayer(uid), addGuest: (uid) => { const R = interior.room; if (R?.own && !R.guest) myGuests.add(uid); },
  killMe: () => { me.lastBy = ''; me.lastByUid = ''; die(); },
  killPeds: (r) => { let n = 0; for (const w of walkers) if (!w.dead && nearMe(w, r)) { hurtWalker(w, 999, 0, 0, null, 3, true); n++; } return n; },
  clearCops: () => { police.clearAll(); resetWanted(); }, // shortcut: on a non-host the host's cops sync back in
  perf: () => perfStats.stats(), featTimes,
  drawOwners: () => perfStats.drawOwners(scene),
  netInfo: () => ({ group: [...net.group], host: hostUid(), isHost, amb: amb.stats(), cops: police.cops.size, cells: listening().length }),
  // the ghosts command: each presence record next to what our screen does with that player
  ghosts: () => presence().filter((p) => p.uid !== net.uid).map((p) => { const r = remotes.get(p.uid); return { ...p, drawn: !!(r && r.ch?.g?.visible && !r.hideRoom), room: !!r?.hideRoom, made: !!r, dist: r ? Math.round(Math.hypot(r.x - me.x, r.z - me.z)) : null }; }),
  clearTraffic: (r) => { let n = 0; for (const v of [...vehicles]) if (v.mode === 'traffic' && v !== me.veh && nearMe(v, r)) { v.mode = 'free'; resetVehicle(v); n++; } return n; },
  clearChatLog: () => { ui.el.chatLog.innerHTML = ''; mmChat.innerHTML = ''; },
  // shortcut: the block lives in this browser's localStorage, so a modified client or cleared storage gets around it
  kick: (reason) => { noFine = true; try { localStorage.setItem('tat-kick', JSON.stringify({ until: Date.now() + 120000, reason })); } catch { /* private mode */ } saveNow(); location.reload(); },
  closed: () => { if (playing && !paused && !shopOpen) lockMouse(); },
});
let shopOpen = false;
// opt (a choice menu, not a shop): { sub: the line under the title in place of "Items" and the cash, close: the last row's label }
let shopGen = 0, shopOnClose = null, shopBack = null; // (a row that opens another list: the old one mustn't redraw over it; onClose: on the way out)
// shop rows can carry player-made text (names, listings): escape it, keeping only the garage's colour swatches (review SEC-12)
function shopText(t) {
  return String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
    .replace(/&lt;i class=&quot;sw&quot; style=&quot;background:#([0-9a-f]{6})&quot;&gt;&lt;\/i&gt;/g, '<i class="sw" style="background:#$1"></i>');
}
function openShop(title, items, rebuild, opt = {}) { // rebuild: () => items, re-run after each purchase so counts stay current
  shopOpen = true; paused = true; keys.clear(); mouseDown = false;
  const gen = ++shopGen; shopOnClose = opt.onClose || null; shopBack = opt.back || null;
  document.exitPointerLock?.();
  const el = document.getElementById('shop'), list = document.getElementById('shopItems');
  document.getElementById('shopTitle').textContent = title;
  document.querySelector('#shop .shopSub span').textContent = opt.sub || 'Items'; document.getElementById('shopCash').hidden = !!opt.sub && !opt.cash;
  document.getElementById('shopClose').textContent = opt.close || 'Leave';
  const render = () => {
    list.innerHTML = '';
    for (const it of items) {
      const li = document.createElement('li'), b = document.createElement('button');
      // it.act: a row that does its own thing (use from the stash, a business's laptop): no price taken, `tag` in the price spot
      const broke = !it.act && it.tag === undefined && !canPayCounter(it.price); // (cash, then the bank card: review UIX-08)
      b.innerHTML = `<span>${shopText(it.label)}<small>${shopText(it.sub)}${broke ? ` · not enough money (need $${(it.price - eco.cash - Math.max(0, eco.bank)).toLocaleString('en-US')} more)` : ''}</small></span><span class="price">${it.tag ?? '$' + (it.price?.toLocaleString('en-US') ?? it.price)}</span>`;
      b.disabled = broke || (it.ok && !it.ok()) || (it.tag !== undefined && !it.act);
      b.addEventListener('click', () => {
        if (it.act) { it.act(); ui.setCash(eco.cash); if (shopOpen && gen === shopGen) { if (rebuild) items = rebuild(); render(); } return; }
        if (payCounter(it.price, String(it.label ?? '').replace(/<[^>]*>/g, '') || title)) { it.buy(); fx.soundCash(); counterSale(); ui.setCash(eco.cash); if (rebuild) items = rebuild(); render(); }
      });
      b.addEventListener('mouseenter', () => { if (!b.disabled) b.focus({ preventScroll: true }); }); // (one row lit: the mouse's or the keys')
      if (it.peek) b.addEventListener('focus', it.peek); // (a row with a preview: Customize, furniture.js)
      b.addEventListener('focus', () => shopPic(it)); // (a row with a picture: the gun at Arnett Arms)
      li.append(b); list.append(li);
    }
  };
  shopPic(null);
  shopMapShow(opt.map);
  render();
  el.hidden = false;
  ui.el.pause.hidden = true;
  list.querySelector('button:not(:disabled)')?.focus({ focusVisible: true }); // (the first row picked: Enter takes it)
}
// the map beside a For Sale menu (Dain 2026-12-15, GTA V style): where the place is, the other listings round it
// (opt.map = { items, sel }: listmap.js pins)
let shopMapNow = null;
function shopMapShow(m) {
  const box = document.getElementById('shopMap'); if (!box) return;
  shopMapNow?.destroy(); shopMapNow = null; box.innerHTML = '';
  box.hidden = !m;
  if (!m) return;
  shopMapNow = listingMap({ items: m.items, sel: m.sel, zoom: 0.16, still: true });
  box.append(shopMapNow.el);
}
// the picture beside the shop list: the gun on the row you're on (it.pic: its model in weapons.glb)
function shopPic(it) {
  const box = document.getElementById('shopPic'); if (!box) return;
  const want = it?.pic || ''; box.dataset.k = want;
  if (!want) { box.hidden = true; return; }
  const show = (url) => { if (box.dataset.k !== want || !url) return; box.querySelector('img').src = url; box.querySelector('b').textContent = it.picName || ''; box.hidden = false; };
  const url = weaponThumb(want, show); if (url) show(url); else box.hidden = true;
}
// the shop / choice menus by keyboard, GTA V style: up / down picks a row, Enter takes it
function shopKey(e) {
  const up = e.key === 'ArrowUp' || (e.code === 'KeyW' && !e.repeat), down = e.key === 'ArrowDown' || (e.code === 'KeyS' && !e.repeat); // (W / S held from walking up to the door: no scrolling)
  if (!up && !down && e.key !== 'Enter') return false;
  const shop = document.getElementById('shop'), rows = [...shop.querySelectorAll('#shopItems button:not(:disabled)'), document.getElementById('shopClose')];
  const i = rows.indexOf(document.activeElement);
  e.preventDefault();
  if (e.key === 'Enter') { if (!e.repeat) (rows[i] || rows[0]).click(); return true; }
  const n = i < 0 ? (down ? 0 : rows.length - 1) : (i + (down ? 1 : -1) + rows.length) % rows.length;
  rows[n].focus(); rows[n].scrollIntoView({ block: 'nearest' }); fx.soundUi('click');
  return true;
}
function closeShop() { if (gunbench.on()) { gunbench.close(); me.ch.g.visible = true; } shopBack = null; shopOpen = false; paused = false; gunStore = null; document.getElementById('shop').hidden = true; shopMapShow(null); lockMouse(); const f = shopOnClose; shopOnClose = null; f?.(); }
// K: the drug stash (drugs.js) on the weapon wheel; K again closes it
function openStash() {
  if (shopOpen || paused || phone.isOpen()) return;
  if (wheelOpen && wheel.mode === 'stash') closeWheel(false);
  else if (wheelOpen) wheel.setMode('stash');
  else openWheel(true);
}
function takeDrug(i) {
  const m = drugs.use(i, me); if (!m) return false;
  drugDirty = true; ui.flashPrompt(m); if (!me.veh) anim.play('eat', 1.2);
  return true;
}
document.getElementById('shopClose').addEventListener('click', closeShop);

let deathSpin = 0, camLag = null, camDist = null, baseFov = 70;
// V cycles the vehicle camera: 0 chase, 1 far chase, 2 hood / first person (remembered in the browser)
let vcam = 0, hoodHid = false;
try { vcam = +localStorage.getItem('tat-vcam') || 0; } catch { /* private window */ }
// GTA-style arrival: a high overhead shot, a few hard cuts down toward you, then a swoop into the chase cam
let spawnCam = null;
// real frame times (frame()): the game clock caps a frame at 1/20 s, so on frames that crawl while the town is still being
// built a 3 s spawn swoop took half a minute hanging overhead (Dain, 2026-12-13). The swoop runs on real time, and the
// loading pictures wait for a run of quick frames (calmFrames) before they lift.
let frameRaw = 0, calmFrames = 0;
function settled(max = 15000) {
  const t0 = performance.now();
  return new Promise((r) => { const tick = () => (calmFrames >= 10 || performance.now() - t0 > max ? r() : setTimeout(tick, 100)); tick(); });
}
const SPAWN_STEPS = [420, 170, 60], SPAWN_HOLD = 0.7, SPAWN_SWOOP = 1.2;
// GTA-style camera pulses: hold at heights[i] (slowly pushing in) for `hold` s, then a quick eased move to the next
function pulseHeight(t, heights, hold, move) {
  const n = heights.length, step = Math.min(n - 1, Math.floor(t / hold)), k = Math.min(1, (t - step * hold) / hold);
  const at = (s, kk) => heights[s] * (1 - 0.15 * kk);
  if (step === 0 || t - step * hold >= move) return at(step, k);
  const e = 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, (t - step * hold) / move))) / 2; // ease in-out (sine)
  return at(step - 1, 1) + (at(step, k) - at(step - 1, 1)) * e;
}
const startSpawnCam = () => { spawnCam = { t: 0, step: -1 }; };
const _from = new THREE.Vector3(), _to = new THREE.Vector3(), _look = new THREE.Vector3();
function spawnCamera(dt, tx, ty, tz, lx, ly, lz) {
  const S = spawnCam; S.t += Math.min(0.25, Math.max(dt, frameRaw)); // (real time: see frameRaw)
  const step = Math.floor(S.t / SPAWN_HOLD);
  if (step !== S.step && step <= SPAWN_STEPS.length) { S.step = step; fx.soundWhoosh(); }
  if (step < SPAWN_STEPS.length) {
    const h = pulseHeight(S.t, SPAWN_STEPS, SPAWN_HOLD, 0.28); // a slow push in during each shot, a quick eased drop to the next
    camera.position.set(tx, ty + h, tz + h * 0.12); // a hair off vertical so lookAt keeps north up
    camera.lookAt(tx, ty, tz);
    return;
  }
  if (!S.hud) { S.hud = true; ui.el.hud.classList.remove('mmHold'); setTimeout(() => ui.el.hud.classList.remove('mmReveal'), 1200); } // the HUD fades in
  // swoop from just overhead (where the last drop ended) into wherever the chase cam already is this frame
  const k = Math.min(1, (S.t - SPAWN_STEPS.length * SPAWN_HOLD) / SPAWN_SWOOP), e = k * k * (3 - 2 * k), h0 = SPAWN_STEPS[SPAWN_STEPS.length - 1] * 0.85;
  _to.copy(camera.position);
  _from.set(tx, ty + h0, tz + h0 * 0.12);
  camera.position.lerpVectors(_from, _to, e);
  _look.set(tx, ty, tz).lerp(_to.set(lx, ly, lz), e);
  camera.lookAt(_look);
  if (k >= 1) spawnCam = null;
}
function updateCamera(dt) {
  const spec = adm.spectate && remotes.get(adm.spectate);
  if (spec) { // admin spectate: a chase cam on them, the mouse still turns it
    const cp = Math.cos(camPitch), d = spec.vehObj ? 9 : 5, ty = spec.y + (spec.vehObj ? 2 : 1.6);
    camera.position.set(spec.x - Math.sin(camYaw) * cp * d, ty + Math.sin(camPitch) * d, spec.z - Math.cos(camYaw) * cp * d);
    camera.lookAt(spec.x, ty, spec.z); followSun(spec.x, spec.y, spec.z); return;
  } else if (adm.spectate && !net.players[adm.spectate]) { adm.spectate = null; ui.addFeed('Spectate ended: they left'); }
  if (snap.camera(camera, dt, camYaw, camPitch)) { followSun(me.x, me.y, me.z); return; } // (Instasnap: from the eyes, or a selfie)
  if (gunbench.cam(camera, dt)) { me.ch.g.visible = false; followSun(me.x, me.y, me.z); return; } // the gunsmith bench: the camera on the gun
  if (garage.shopCam(camera, dt) || modshop.cam(camera) || propcut.cam(camera) || story.cam(camera)) { followSun(me.veh ? me.veh.x : me.x, me.y, me.veh ? me.veh.z : me.z); return; } // Arnett Auto orbit
  const spd = me.veh ? Math.abs(me.veh.speed) : 0;
  const aimZoom = aiming && !me.dead && WEAPONS[me.weapon].kind === 'gun';
  if (me.veh && !aimZoom && !(me.veh.T.tank && me.seat === 1) && camPitch < -0.5) camPitch += (-0.5 - camPitch) * Math.min(1, dt * 4); // (done aiming up from a seat: back to the driving range)
  // aiming from a vehicle (a drive-by, or a passenger leaning out): the camera comes in over the shooter's shoulder at
  // their seat instead of the chase cam behind the car, and stops swinging back behind the nose (not the jet or tank:
  // their own sights; not planes)
  // the tank's roof gunner always looks over the gun's shoulder, close and steady (Dain 2026-12-19: "aim for passengers
  // in tanks ... its pretty bad": it used to be the driver's springy chase cam 14 m behind the turret)
  const gunner = !!me.veh && me.veh.T.tank && me.seat === 1 && !me.dead;
  const vAim = gunner || (!!me.veh && aimZoom && !me.veh.T.plane && !((me.veh.T.jet || me.veh.T.tank) && !me.seat));
  // aiming eases in and out (combat.js aimBlend): zoom, shoulder offset and field of view all follow one smooth blend
  const ab = me.dead ? 0 : combat.aimBlend();
  baseFov += (70 + clamp(spd - 15, 0, 30) * 0.45 + (me.veh && me.veh.boosting ? 8 : 0) - baseFov) * Math.min(1, dt * 3);
  const aFov = combat.aimFov(WEAPONS[me.weapon]), fov = baseFov + (aFov - baseFov) * ab + combat.fovPunch() * Math.min(1, aFov / 45);
  // soft lock-on: eases onto your target (quickly at first, then sticky) while you hold aim; pulling away breaks it
  if (aimZoom && me.lockOn) {
    const lp = lockPos(me.lockOn);
    me.lockT = (me.lockT || 0) + dt;
    if (!lp) me.lockOn = null;
    else {
      const c = camera.position, dx = lp.x - c.x, dz = lp.z - c.z, k = Math.min(1, dt * combat.lockRate(me.lockT)), hd = Math.hypot(dx, dz);
      const o = me.lockOff || (me.lockOff = { y: 0, p: 0 }), lim = Math.max(0.03, Math.atan2(0.6, hd)); // the nudge stays on their body
      o.y = clamp(o.y, -lim * 0.5, lim * 0.5); o.p = clamp(o.p, -lim, lim * 0.8);
      camYaw += angDiff(camYaw, Math.atan2(dx, dz) + o.y) * k;
      camPitch += (-Math.atan2(lp.y - c.y, hd) + o.p - camPitch) * k;
    }
  }
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (me.dead) { deathSpin += dt; camYaw += dt * 0.35; camPitch += (1.0 - camPitch) * Math.min(1, dt * 1.2); }
  // the chase cam trails the car a little (springy), so turns and speed read clearly
  let tx = me.veh ? me.veh.x : me.x, tz = me.veh ? me.veh.z : me.z;
  const vab = gunner ? 1 : vAim ? ab : 0, vSeat = vab > 0.01 ? seatPos(me.veh, me.seat || 0) : null; // (eases with the aim blend)
  if (vSeat) { tx += (vSeat.x - tx) * vab; tz += (vSeat.z - tz) * vab; }
  const diving = me.swim && swim.under() && !me.veh;
  const ty = me.veh ? (vSeat ? me.veh.y + 1.7 + ((me.veh.T.bike ? vSeat.y + 1.45 : Math.max(vSeat.y + 1.25, me.veh.y + me.veh.T.hgt + 0.45)) - me.veh.y - 1.7) * vab : me.veh.y + 1.7) : diving ? me.y + swim.BODY + 0.35 : me.swim ? W.WATER_Y + 0.25 : me.y + 1.6 + 0.08 * ab;
  let ty_ = ty;
  if (me.veh && !me.veh.T.heli) {
    if (!camLag || Math.hypot(camLag.x - tx, camLag.z - tz) > 20 || Math.abs(camLag.y - ty) > 12) camLag = { x: tx, z: tz, y: ty };
    const k = 1 - Math.exp(-dt * 9);
    camLag.x += (tx - camLag.x) * k; camLag.z += (tz - camLag.z) * k;
    // up and down it follows softer, so kerbs, bumps and landings don't jolt the view (a big drop it catches up with)
    const ky = 1 - Math.exp(-dt * (Math.abs(ty - camLag.y) > 2.5 ? 9 : 4.5));
    camLag.y += (ty - camLag.y) * ky;
    if (vab < 0.99) { tx = camLag.x + (tx - camLag.x) * vab; tz = camLag.z + (tz - camLag.z) * vab; ty_ = camLag.y + (ty - camLag.y) * vab; } // (aiming: right at the seat, no lag)
  } else camLag = null;
  // hold C to look behind you while driving
  if (me.veh && keys.has('KeyC')) camYaw = me.veh.h + Math.PI + (me.lookBack ? 0 : 0) , me.lookBack = true;
  else if (me.lookBack) { me.lookBack = false; if (me.veh) camYaw = me.veh.h; }
  const hood = me.veh && vcam === 2 && !me.dead && !spawnCam;
  if (me.veh && !me.veh.T.tank && !me.lookBack && !vAim && performance.now() - lastMouse > (hood ? 600 : 1200) && Math.abs(me.veh.speed) > 3) {
    // the chase cam settles in behind the nose (as it always did)
    const v = me.veh, aim = v.speed > 0 ? v.h : v.h + Math.PI;
    camYaw += angDiff(camYaw, aim) * Math.min(1, dt * (hood ? 6 : 1.6 + Math.min(2.4, Math.abs(v.speed) * 0.08)));
  }
  if (hood) { // hood / first person: at the driver's eyes, the mouse looks around
    const v = me.veh, T = v.T, f = T.bike ? 0.05 : T.heli || T.plane ? T.len * 0.25 : T.len * 0.16, sx = T.bike ? 0 : -T.wid * 0.12;
    const hx = v.x + Math.sin(v.h) * f + Math.cos(v.h) * sx, hz = v.z + Math.cos(v.h) * f - Math.sin(v.h) * sx;
    const hy = v.y + (T.bike ? 1.5 : T.heli ? 1.9 : Math.min(T.hgt * 0.88, 2.8));
    camera.position.set(hx, hy, hz);
    const lp = camPitch - 0.18 + (v.pitch || 0), lc = Math.cos(lp);
    camera.lookAt(hx + Math.sin(camYaw) * lc * 20, hy - Math.sin(lp) * 20, hz + Math.cos(camYaw) * lc * 20);
    if (T.bike || T.heli || T.plane || T.boat) camera.rotateZ(-(v.tilt || 0) * (T.plane ? 0 : 0.8)); // lean with the bike / bank with the heli
    if (!hoodHid) { me.ch.g.visible = false; hoodHid = true; }
    followSun(v.x, v.y, v.z);
    if (shake > 0) { combat.traumaAtLeast(Math.sqrt(shake * 0.7)); shake = 0; }
    const so = combat.shakeOffset(); if (so) { camera.translateX(so.x * 0.5); camera.translateY(so.y * 0.5); camera.rotateZ(so.roll); }
    return;
  }
  if (hoodHid) { hoodHid = false; me.ch.g.visible = true; }
  const dist = me.veh ? (vcam === 1 ? 1.45 : 1) * (me.veh.T.heli ? 16 + Math.max(0, me.veh.T.len - 9) * 0.9 : me.veh.T.plane ? 9 + me.veh.T.len + Math.min(6, spd * 0.06) : 4.6 + me.veh.T.len + (me.veh.trailer ? 10 : 0) + Math.min(4.5, spd * 0.1)) : me.dead ? 5 + deathSpin * 4 : me.sky ? (me.sky.mode === 'chute' ? 9 : 6) : 4.2 - 1.9 * ab;
  const cp = Math.cos(camPitch), dx = Math.sin(camYaw) * cp, dy = -Math.sin(camPitch), dz = Math.cos(camYaw) * cp;
  let sh = me.veh ? 0.75 * vab : 0.55 + 0.3 * ab;
  if (sh) sh = Math.max(0, Math.min(sh, W.rayBuildings(tx, ty_, tz, -Math.cos(camYaw), 0, Math.sin(camYaw), sh + 0.35) - 0.35)); // (the shoulder never past a wall at your side)
  const ax = tx - Math.cos(camYaw) * sh, az = tz + Math.sin(camYaw) * sh;
  let back = W.rayBuildings(ax, ty_, az, -dx, -dy, -dz, dist);
  if (!me.veh) back = Math.min(back, camReach(ax, ty_, az, -dx, -dy, -dz, Math.min(dist, back - 0.3)) + 0.3); // a model's floors, ceilings and roofs (modelfloors.js): indoors it stays in the room
  // a story room (the safehouse, GBC's taproom): never behind its outer walls (standing at the back door, the camera
  // sat outside the room looking at the back of the wall and the sky)
  const sr = interior.room;
  if (sr && sr.story && sr.half) {
    const hx = sr.half[0] - 0.35, hz = sr.half[1] - 0.35, ox = ax - sr.x, oz = az - sr.z;
    if (dx > 1e-4) back = Math.min(back, Math.max(0, (ox + hx) / dx)); else if (dx < -1e-4) back = Math.min(back, Math.max(0, (ox - hx) / dx));
    if (dz > 1e-4) back = Math.min(back, Math.max(0, (oz + hz) / dz)); else if (dz < -1e-4) back = Math.min(back, Math.max(0, (oz - hz) / dz));
    back += 0.4; // (taken off again below)
  }
  // other cars between you and the camera push it in too (looking out from inside a car is a black box)
  if (me.veh) for (const v of [...vehicles, ...[...police.cops.values()].map((u) => u.v)]) if (v && v !== me.veh && !v.exploded && Math.abs(v.x - ax) < dist + 6 && Math.abs(v.z - az) < dist + 6) back = Math.min(back, vehRay({ x: ax, y: ty_, z: az }, { x: -dx, y: -dy, z: -dz }, v));
  // in a car never pull in past your own bumper; snap in fast, ease back out so walls don't make it flicker
  // (on foot it may come right in to your shoulder: in a hallway or a small room, rather than behind the wall)
  const minD = (me.veh && !me.veh.T.heli ? me.veh.T.len * 0.5 + 1.2 : me.veh ? 0.8 : 0.35) * (1 - vab) + 0.8 * vab;
  const vDist = vab ? dist + ((me.veh.T.bike ? 2.2 : 2.4 + me.veh.T.wid * 0.35) - dist) * vab : dist; // (aiming: close over the shoulder)
  const want = Math.max(minD, Math.min(vDist, back - (me.veh ? 0.3 : 0.4)));
  camDist = camDist === null || want < camDist ? want : camDist + (want - camDist) * Math.min(1, dt * 4);
  const d = camDist;
  const camX = ax - dx * d, camZ = az - dz * d;
  const floorY = interior.room ? interior.room.y + 0.35 : W.isLand(camX, camZ, ty_) ? W.groundHeight(camX, camZ, ty_) + 0.35 : diving ? W.terrainHeight(camX, camZ) + 0.3 : W.WATER_Y + (me.swim ? 1.2 : 0.2); // (swimming: well over the surface, or the water plane at a grazing angle washes the screen out)
  const capY = !me.veh ? Math.min(camCap(ax, ty_, az, camX, camZ), interior.room?.ceil ? interior.room.y + interior.room.ceil : Infinity) : Infinity; // indoors: under the ceiling (modelfloors.js; your own place's rooms: room.ceil)
  camera.position.set(camX, Math.max(floorY, Math.min(capY, diving ? Math.min(W.WATER_Y - 0.12, ty_ - dy * d) : ty_ - dy * d)), camZ); // diving: the camera stays under with you
  if (!me.veh && !interior.room) camOutOfCars(camera.position); // (on foot by a car: never inside it, where its roof and doors vanish)
  // recoil kicks the view (not the camera's orbit) up and a little sideways, then springs back
  const lp_ = camPitch - combat.recoilPitch(), ly_ = camYaw + combat.recoilYaw(), lc = Math.cos(lp_);
  camera.lookAt(ax + Math.sin(ly_) * lc * 20, ty_ - Math.sin(lp_) * 20, az + Math.cos(ly_) * lc * 20);
  swayCamera(camera); drugs.swayCamera(camera);
  if (spawnCam) spawnCamera(dt, tx, ty_, tz, ax + dx * 20, ty_ + dy * 20, az + dz * 20);
  followSun(tx, ty_, tz);
  // shake: older code sets `shake`, it becomes combat.js trauma, which shakes smoothly (no per-frame random jumps)
  if (shake > 0) { combat.traumaAtLeast(Math.sqrt(shake * 0.7)); shake = 0; }
  const so = combat.shakeOffset();
  if (so) { camera.translateX(so.x); camera.translateY(so.y); camera.rotateZ(so.roll); }
}

function policePlayers() {
  // (h / len / wid: the car's heading and size when in one, for boxing a stopped car in: police.js assignBoxes)
  const mv = me.veh, arr = [{ uid: net.uid, x: me.x, y: me.y, z: me.z, vx: me.vx, vz: me.vz, speed: Math.hypot(me.vx, me.vz), stars: wanted.stars, alive: !me.dead, inVeh: !!mv, down: !!me.ch.rag, search: wanted.search, lkx: wanted.lk.x, lkz: wanted.lk.z, h: mv ? mv.h : me.h, len: mv?.T.len, wid: mv?.T.wid }];
  for (const r of remotes.values()) if (net.group.has(r.uid)) { const rv = r.veh ? vehById.get(r.veh) : null; arr.push({ uid: r.uid, x: r.x, y: r.y, z: r.z, vx: r.vx, vz: r.vz, speed: Math.hypot(r.vx, r.vz), stars: r.stars, alive: !r.dead, inVeh: !!r.veh, down: !!r.down, search: r.search, lkx: r.lkx, lkz: r.lkz, h: rv ? rv.h : r.h, len: rv?.T.len, wid: rv?.T.wid }); }
  return arr;
}
// What townspeople see: is the player armed, and who (if anyone) is the gun pointed at?
let threatState = null, threatT = 0, aimCopT = 0;
function updateThreat(dt) {
  threatT -= dt;
  if (threatT > 0) return;
  threatT = 0.15;
  const w = WEAPONS[me.weapon];
  if (!playing || me.dead || me.veh || paused) { threatState = null; return; }
  const armed = w.kind === 'gun' || w.kind === 'bat' || w.name === 'Knife';
  let aimAt = null;
  if (aiming && w.kind === 'gun') {
    if (me.lockOn && me.lockOn.ref && walkers.includes(me.lockOn.ref)) aimAt = me.lockOn.ref;
    else {
      let best = 0.14;
      for (const p of walkers) {
        if (p.dead || p.ch.rag) continue;
        const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz);
        if (d > 40) continue;
        const off = Math.abs(angDiff(camYaw, Math.atan2(dx, dz)));
        if (off < best && W.lineOfSight(me.x, me.y + 1.5, me.z, p.x, (p.y || 0) + 1.4, p.z)) { best = off; aimAt = p; }
      }
    }
    // pointing a gun at a cop is a crime all by itself
    const cop = me.lockOn && me.lockOn.ref && police.cops.has(me.lockOn.ref.id) ? me.lockOn.ref : null;
    aimCopT = cop ? aimCopT + 0.15 : 0;
    if (aimCopT > 1 && wanted.stars === 0) { report('aimcop', me.x, me.z); aimCopT = -5; }
  }
  threatState = armed ? { x: me.x, z: me.z, armed: w.kind === 'gun', aimAt, aiming: aiming && w.kind === 'gun' } : null;
}
// where the camera is and which way it looks (so people and cars appear out of sight)
const camDir = new THREE.Vector3();
// the camera inside a car's body sees through it (its faces point outward): lift it over the roof instead
function camOutOfCars(p) {
  for (const v of vehicles) {
    const dx = p.x - v.x, dz = p.z - v.z;
    if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
    const s = Math.sin(v.h), c = Math.cos(v.h), top = (v.y || 0) + v.T.hgt + 0.3;
    if (Math.abs(dx * s + dz * c) < v.T.len / 2 + 0.3 && Math.abs(dx * c - dz * s) < v.T.wid / 2 + 0.3 && p.y < top && p.y > (v.y || 0) - 0.5) p.y = top;
  }
}
function camView() { camera.getWorldDirection(camDir); const l = Math.hypot(camDir.x, camDir.z) || 1; return { x: camera.position.x, z: camera.position.z, fx: camDir.x / l, fz: camDir.z / l }; }
cover.initCover({
  vehicles: () => { const L = vehicles.slice(); for (const u of police.cops.values()) if (u.kind < 2 && u.v) L.push(u.v); return L; },
  myVeh: () => me.veh,
  sound: (kind) => fx.footstep(kind === 'veh' ? 'metal' : 'concrete', 1.6),
});
swim.initSwim({
  splash: (x, z, size, big) => { fx.waterSplash(x, z, size); fx.soundSplash(big ? size : size * 0.5, distCam(x, z)); },
  stroke: (x, z, size) => { fx.waterSplash(x, z, size * 0.45); fx.soundStroke(size); },
  bubbles: (x, y, z, n) => { fx.bubbles(x, y, z, n); if (n > 1 && Math.random() < 0.5) fx.soundBubble(); },
  gasp: () => fx.soundGasp(),
});
setNpcContext({
  focus: () => (playing ? { x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z } : menuFocus),
  quality: () => activeQuality,
  threat: () => threatState,
  dodging: () => brawl.dodging(), // (a punch at us misses mid-dodge: people/brawl.js)
  target: () => (playing && !me.dead ? { x: me.veh ? me.veh.x : me.x, y: me.veh ? me.veh.y : me.y, z: me.veh ? me.veh.z : me.z, dead: me.dead, inVeh: !!me.veh } : null),
  // someone in our group who provoked one of the people we simulate (ambnet.js): they go after that player
  targetOf: (uid) => { if (uid === net.uid) return playing && !me.dead ? { x: me.veh ? me.veh.x : me.x, y: me.veh ? me.veh.y : me.y, z: me.veh ? me.veh.z : me.z, dead: me.dead, inVeh: !!me.veh } : null; const r = remotes.get(uid); return r && !r.dead ? { uid, x: r.x, y: r.y, z: r.z, dead: false, inVeh: !!r.veh } : null; },
  foci: () => amb.foci(),
  spawnOn: () => !amb.mirroring() && !skyOnly,
  netShot: (w) => { const from = { x: w.x + Math.sin(w.h) * 0.5, y: (w.y || 0) + 1.4, z: w.z + Math.cos(w.h) * 0.5 }; fx.tracer(from, { x: from.x + Math.sin(w.h) * 25, y: from.y, z: from.z + Math.cos(w.h) * 25 }); fx.muzzleFlash(from); fx.soundShot('pistol', 0, w.x, w.z); },
  // blow (a punch or swing landing on its contact frame, npc.js brawl): { n, down, fx, fz }: you flinch away from it, and an
  // uppercut or a bat smash can put you down
  hitPlayer: (dmg, by, w, blow) => {
    if (w && w.foeUid && w.foeUid !== net.uid) { sendEvent('hit', { to: w.foeUid, dmg: r1(dmg), by, np: 1, ...(w.hostile === 'gun' ? { sx: r1(w.x), sy: r1((w.y || 0) + 1.4), sz: r1(w.z) } : {}) }); return; }
    if (w && w.hostile === 'gun' && coverSaves(w.x, (w.y || 0) + 1.4, w.z)) return;
    if (blow) { fx.soundHit(); combat.hitPause(0.03); combat.addTrauma(blow.down ? 0.3 : 0.12); }
    damageMe(blow ? dmg : shotThroughVeh(dmg, ''), by, '', blow ? (blow.down && Math.random() < 0.6 ? { x: blow.fx * 6, y: 2, z: blow.fz * 6 } : { x: blow.fx, y: 0, z: blow.fz }) : null, w ? { x: w.x, z: w.z } : null);
  },
  swish: (x, z, heavy) => { if (Math.hypot(x - me.x, z - me.z) < 20) fx.soundSwish(heavy); },
  vehicles: () => movingVehicles,
  allVehicles: () => vehicles,
  player: () => (playing ? { x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z, dead: me.dead, inVeh: !!me.veh, speed: me.moveSpeed || 0, vehSpeed: me.veh ? Math.abs(me.veh.speed) : 0, fancy: me.veh && (me.veh.T.limo || me.veh.T.name === 'Sports car' || me.veh.T.muscle), stars: wanted.stars, armed: WEAPONS[me.weapon].kind !== 'none' || WEAPONS[me.weapon].name === 'Knife', mask: MASKS[normLook(me.look)[18]], top: TOPS[normLook(me.look)[6]] } : null),
  driveOff: (v) => { if (v.mode !== 'parked' || me.enter?.v === v) return false; const ok = joinTraffic(v, true); if (ok) { v.crew = null; writeVeh(v, true); } return ok; },
  hurtNpc: (w, dmg, dx, dz, force) => hurtWalker(w, dmg, dx, dz, null, force, true),
  dropCash: (x, z, n) => dropCash(x, z, n),
  callIn: (x, z) => report('assault', x, z),
  shove: (w) => { if (!me.veh && !me.dead) { me.vx += Math.sin(w.h) * 3; me.vz += Math.cos(w.h) * 3; me.x += Math.sin(w.h) * 0.4; me.z += Math.cos(w.h) * 0.4; me.ch.hitT = 0.7; me.ch.hitX = 0; me.ch.hitZ = -1; } },
  shot: (w, to) => { w.shots = (w.shots || 0) + 1; const from = { x: w.x + Math.sin(w.h) * 0.5, y: (w.y || 0) + 1.4, z: w.z + Math.cos(w.h) * 0.5 }; fx.tracer(from, to); nearMiss(from, to); fx.muzzleFlash(from); fx.soundShot('pistol', 0, w.x, w.z); },
});
initTraffic(scene, {
  newId,
  vehicles: () => allCars,
  add: (v) => { scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); },
  remove: (v) => resetVehicle(v),
  honk: (v) => fx.soundHorn(0, v.x, v.z, !!(v.T.truck || v.T.bus), fx.hornPitch(v)),
});
amb.initAmb({
  playing: () => playing, isHost: () => isHost, hostUid: () => hostUid(), remotes: () => remotes.values(),
  focus: () => ({ x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }), cam: () => camView(),
  vehById, myVeh: () => me.veh, typeCount: V_COUNT,
  add: (v) => { scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); }, remove: (v) => resetVehicle(v),
});
mil.initMilitary({
  raycast, applyHit, bulletMarks, spawnNade, sendEvent, distCam, directHit,
  boom: (x, y, z) => boom(x, y, z, me.name, net.uid, 1.5),
  report: (type, x, z) => report(type, x, z),
  shake: (s) => { shake = Math.max(shake, s); },
  panic: (x, z) => { panicNear(x, z, 50); startle(x, z, 70); scareTraffic(x, z, 90); },
  vehicles: () => vehicles, cops: () => police.cops.values(), hasVeh: (id) => vehById.has(id), vehById: (id) => vehById.get(id), copById: (id) => police.cops.get(id),
  writeVeh: (v) => writeVeh(v, true), myVeh: () => me.veh, mySeat: () => me.seat || 0,
});
cj.initCarjack({
  me: () => me, uid: () => net.uid, netNow: () => net.now(), isHost: () => isHost, vehicles, anim,
  aiming: () => aiming, camYaw: () => camYaw, weapon: () => (playing ? WEAPONS[me.weapon] : null),
  report: (type, x, z) => report(type, x, z), writeVeh: (v, f) => writeVeh(v, f), distCam,
  freeTraffic: (v, noFlee) => freeTraffic(v, noFlee), emptyCar: (v) => emptyCar(v), doorSpot: (v, seat) => doorSpot(v, seat), newId,
  addVehicle: (v) => { scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); },
  callCops: (w) => callCops(w, 1, w.x, w.z), shake: (k) => { shake = Math.max(shake, k); },
  takeBack: (v) => takeBack(v),
});
initEmergency(scene, {
  newId,
  vehicles: () => vehicles,
  add: (v) => { scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); },
  remove: (v) => resetVehicle(v),
  revive: (w) => { if (revive(w)) ui.addFeed('Paramedics revived someone'); },
  extinguish: (v) => { v.burnAt = 0; v.burnBy = ''; fx.stopFire(v.fire); v.fire = null; v.hp = Math.max(v.hp, -v.T.hp * 0.3); writeVeh(v, true); },
});
interior.initInteriors(scene);
initAtms(scene);
market.setClock(() => net.now()); // BargeX prices: the same for everyone at the same (server) time
// what you do moves everyone's market: added up here and sent every 8 s (gunfire alone would be a write a shot)
const mktOut = new Map();
market.setPusher((tk, d, kind) => { const o = mktOut.get(tk); if (o) { o.d += d; o.kind = kind; } else mktOut.set(tk, { d, kind }); });
setInterval(() => {
  if (!net.online) { mktOut.clear(); return; }
  bumpMarket([...mktOut].map(([tk, o]) => [tk, (cur) => market.bumped(cur, o.d, net.now(), o.kind, me.name)]));
  mktOut.clear();
}, 8000);
setInterval(() => { if (playing && !document.hidden) tickInterest(net.now()); }, 5000); // bank interest, once a game day (economy.js)
property.initProperty(scene, {
  saved: () => markDirty(), feed: (t) => ui.addFeed(t), announce: (t, sub) => ui.announce(t, sub, '#8fe38a'), refund: (n, why) => addBank(n, why), sound: (k) => (k === 'goal' ? fx.soundGoal() : fx.soundCash()),
  night: () => weather.night > 0.5, waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
});
fur.initFurniture({ pay: (n, why) => payFromBank(n, why), saved: () => markDirty(), flash: (t) => ui.flashPrompt(t), sound: (k) => (k === 'cash' ? fx.soundCash() : fx.soundUi?.(k)),
  rebuild: () => property.rebuild(), room: () => interior.room, openShop, closeShop, hideMe: (on) => { me.ch.g.visible = !on; } });
fur.setPlaces(() => property.owned());
// the drive-in mod shops (modshop.js): the door, the drive in and out, the workshop round the mod menu
modshop.initModshop(scene, { open: (v, o) => bodyShop(v, o), lock: () => { keys.clear(); mouseDown = false; aiming = false; me.lockOn = null; }, fade: (on) => { fadeEl.style.opacity = on ? '1' : '0'; },
  seat: (v, dt) => shopSeat(v, dt), camYaw: (h) => { camYaw = h; }, outside: (o) => { me.outside = o; }, myCar: () => (me.seat ? null : me.veh),
  place: (x, y, z, h) => { me.x = x; me.y = y; me.z = z; me.h = h; me.vy = me.vx = me.vz = 0; camYaw = h; me.ch.g.position.set(x, y, z); }, uid: () => net.uid,
  clear: (x, z, h, T, ign) => clearAmbient(x, z, h, T, ign) });
// Unoccupied townspeople's cars (our own traffic, parked cars) in a box are taken away, for a car about to appear there
// behind a fade (the mod shop drive-out). Players' cars and other players' traffic are left alone.
function clearAmbient(x, z, h, T, ign) {
  for (const v of [...vehicles]) {
    if (v === ign || v === me.veh || v.driver || v.keep || v.personal !== undefined || v.amb || v.netRec && v.mode !== 'traffic') continue;
    if (v.mode !== 'traffic' && !(v.mode === 'parked' && !v.stolenOnce)) continue;
    if (!spotClear([v], x, z, h, T, { margin: 0.6 })) resetVehicle(v);
  }
}
// your house and garage doors' cut-scenes (propcut.js)
propcut.initPropcut(scene, { lock: () => { keys.clear(); mouseDown = false; aiming = false; me.lockOn = null; }, fade: (on) => { fadeEl.style.opacity = on ? '1' : '0'; },
  pose: (x, y, z, h, speed, dt) => { me.x = x; me.y = y; me.z = z; me.h = h; me.vy = 0; me.vx = me.vz = 0; me.moveSpeed = speed; me.netPose = 0; me.netK = 0; myAct = null; me.ch.g.visible = true; me.ch.g.position.set(x, y, z); me.ch.g.rotation.set(0, h, 0); animateCharacter(me.ch, dt, { speed, weapon: 'none', wmodel: null }); },
  seat: (v, dt) => shopSeat(v, dt), myCar: () => (me.seat ? null : me.veh),
  place: (x, y, z, h) => { me.x = x; me.y = y; me.z = z; me.h = h; me.vy = me.vx = me.vz = 0; camYaw = h; me.ch.g.position.set(x, y, z); },
  done: (h) => { camYaw = h; camPitch = 0.12; camDist = null; me.moveSpeed = 0; },
  inside: (p, part, guest) => enterHome(p, part, -1, true, guest),
  parked: (v, p, part) => {
    if (me.veh !== v) return false;
    const slot = garage.storeCar(v, p.id);
    if (slot < 0) { ui.flashPrompt('You own as many cars as you can keep'); return false; }
    enterHome(p, part, part === 'garage' ? slot : -1, true); // (garage.storeCar took the car off the street)
    ui.flashPrompt(`${v.T.name} stored in your garage`);
    return true;
  } });
initDealers({ scene, openShop, me: () => me, cam: () => camView(), dropCash, feed: (t) => ui.addFeed(t), prompt: (t) => ui.flashPrompt(t), sound: (k) => (k === 'cash' ? fx.soundCash() : fx.soundClick()),
  report: (type, x, z) => report(type, x, z), crime: (type, x, y, z) => { crime(type, x, y, z); phone.log('wanted', x, z); }, callCops: (w, x, z) => callCops(w, 1, x, z),
  addCash: (n, why) => addCash(n, why), anim: (n) => { anim.play(n, 0.55); counterSale(); }, dirty: () => { drugDirty = true; } });
biz.initBiz({ scene, me: () => me, openShop, closeShop, enterRoom: (st) => enterRoom(st), leaveRoom: () => leaveRoom(), feed: (t) => ui.addFeed(t), prompt: (t) => ui.flashPrompt(t),
  announce: (t, sub, col) => ui.announce(t, sub, col), sound: (k) => (k === 'cash' ? fx.soundCash() : fx.soundClick()), waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; } });
// robberies, online (Phase 10): store hold-ups (robbery.js), ATMs / the armored truck / the jewellery store and pawn shop
// (robtargets.js), hot goods and the fences (robloot.js)
if (!STORY) {
  const others = () => [...remotes].filter(([u]) => net.players[u]).map(([uid, r]) => ({ uid, name: r.name, x: r.x, y: r.y, z: r.z, dead: !!r.dead }));
  rob.initRobbery({ me: () => me, uid: () => net.uid, srvNow: () => net.now(), shareCd: (k, secs) => { if (!STORY) shareRobCd(k, secs); }, room: () => interior.room, aiming: () => aiming, camYaw: () => camYaw, turnTo: (a) => { camYaw += angDiff(camYaw, a); },
    gunOut: () => WEAPONS[me.weapon].kind === 'gun' && !me.dead && !minigames.isOpen() && !phone.isOpen() && !shopOpen, canBuy: () => canBuyAtCounter(),
    nearExit: () => interior.nearExit(me.x, me.z), nearCounter: () => interior.nearCounter(me.x, me.z), held: (k) => keys.has(k) && !paused && !shopOpen,
    masked: () => !!me.look?.[18], others, send: (t, d) => sendEvent(t, d), addCash: (n, why) => addCash(n, why), feed: (t) => ui.addFeed(t),
    announce: (t, sub, col) => ui.announce(t, sub, col), help: (t, s) => ui.help(t, s), flash: (t) => ui.flashPrompt(t), playAnim: (n, s, o) => anim.play(n, s, o),
    counted: () => { eco.robbed++; checkCountGoals(); }, crime: (k, x, y, z) => crime(k, x, y, z),
    hurt: (n, x, z) => { hurtKind = 'gun'; damageMe(n, 'the clerk', 'npc', null, { x, z }); }, weaponModel: (n) => WEAPONS.find((w) => w.name === n)?.model ?? null });
  robt.initTargets({ scene, me: () => me, inRoom: () => !!interior.room, stars: () => wanted.stars, gunOut: () => WEAPONS[me.weapon].kind === 'gun' && !me.dead && !shopOpen,
    held: (k) => keys.has(k) && !paused && !shopOpen, threat: () => threatState, vehicles: () => vehicles, dropCash: (x, z, n) => dropCash(x, z, n), addCash: (n, why) => addCash(n, why),
    crime: (k, x, y, z) => crime(k, x, y, z), announce: (t, sub, col) => ui.announce(t, sub, col), help: (t, s) => ui.help(t, s), flash: (t) => ui.flashPrompt(t),
    joinTraffic: (v) => joinTraffic(v), freeTraffic: (v) => freeTraffic(v, true),
    makeCar: (ti, color, sp) => { const f = freeSpot(vehicles, sp.x, sp.z, sp.h, ti, { reach: 30 }); if (!f) return null; const v = makeVehicle(newId('e'), ti, color, { ...sp, x: f.x, z: f.z }); v.keep = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); return v; },
    removeVeh: (v) => { removeVehicle(v.id); resetVehicle(v); } });
  loot.initLoot({ me: () => me, stars: () => wanted.stars, openShop, closeShop, addCash: (n, why) => addCash(n, why), sound: (k) => (k === 'cash' ? fx.soundCash() : fx.soundClick()),
    feed: (t) => ui.addFeed(t), waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; } });
}
phone.addContact({ name: 'Rook', color: '#37474f', menu: (push, note, render) => biz.phoneMenu(push, note, render) }); // your business associate
initVenues({ openShop, closeShop, clothingItems, openClothes, face: (h) => { me.h = h; camYaw = h; camPitch = 0.12; me.vx = me.vz = 0; me.move = null; } }); // (face: turned to the table or machine you sit down at)
passive.initPassive({ // passive mode (src/passive.js): the phone's Passive app switches it
  online: () => net.online && playing && !STORY, dead: () => me.dead, stars: () => wanted.stars, inCombat: () => inCombat(),
  heist: () => heist.busy() || cheist.busy(), contract: () => !!bounty.amount(net.uid),
  feed: (t) => ui.addFeed(t), announce: (t, sub) => ui.announce(t, sub, '#6ec6ff'),
});
phone.initPhone({
  passive: passive, // (the Passive app)
  players: () => (net.online ? Object.entries(net.players).filter(([u]) => u !== net.uid).map(([uid, p]) => ({ uid, name: String(p?.n || 'Player') })) : null), // (for texting: online only)
  sendDm: (to, m) => sendDm(to, m),
  player: () => ({ x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z, dead: me.dead, inVeh: !!me.veh, inRoom: !!interior.room, inHall: !!interior.room?.hall, speed: me.veh ? Math.abs(me.veh.speed || 0) : 0 }),
  waypoint: () => waypoint,
  mechanic: () => callMechanic(),
  taxi: (x, z) => taxiTo(x, z),
  inBase: (x, z) => inBase(x, z),
  deliver: (ti, label) => deliverCar(ti, label),
  ammoItems: () => gunShopItems(),
  gunMods: () => gunModsApi, // (the Arnett Arms site's workshop)
  heal: () => { me.hp = 100; },
  name: () => me.name,
  release: () => { keys.clear(); mouseDown = false; aiming = false; me.lockOn = null; }, // the full-screen browser took over the keys
  busy: () => paused || shopOpen || !loader.hidden || !!document.querySelector('body > .mg'), // pause / shop / loading / minigame: phone goes away
  travel: (p, part) => travelHome(p, part), // fast travel to a place you own
  map: () => { if (!playing || me.dead) return; document.exitPointerLock?.(); openPause('map'); }, // the phone's Map app
  openMap: () => { if (!playing) return; phone.shut(); document.exitPointerLock?.(); openPause('map'); }, // (the notification centre's tow / drop-off lines)
});
function imenuPlayers() { // everyone else online, nearest first (the I menu's Players and Friends)
  return Object.entries(net.players).filter(([u]) => u !== net.uid).map(([uid, p]) => {
    const r = remotes.get(uid), ct = crews.tagOf(uid), x = r ? (r.vehObj ? r.vehObj.x : r.x) : null, z = r ? (r.vehObj ? r.vehObj.z : r.z) : null;
    return { uid, name: String(p?.n || 'Player'), tag: ct?.k || '', x, z, dist: x != null ? Math.hypot(x - me.x, z - me.z) : null };
  }).sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9) || a.name.localeCompare(b.name));
}
// the interaction menu (I, src/imenu.js): everything it can do, through these
imenu.initImenu({
  me: () => me, name: () => me.name, online: () => net.online && !STORY,
  sound: (k) => fx.soundUi?.(k === 'open' ? 'open' : 'click'),
  relock: () => { if (playing && !paused && !shopOpen && !phone.unlocked()) lockMouse(); },
  flash: (t) => ui.flashPrompt(t),
  cash: () => eco.cash,
  weapon: () => { const w = WEAPONS[me.weapon], a = ammoOf(me.weapon); return w && !w.melee ? { name: w.name, ammo: w.inf ? '∞' : w.grenade ? `× ${a.mag + a.res}` : `${a.mag} / ${UNLIMITED_AMMO ? '∞' : a.res}` } : null; },
  openStash: () => openStash(),
  wardrobe: () => wardrobeItems(), wear: (id) => wearToggle(id),
  liveCar: () => { const id = garage.liveId(); return (id && vehById.get(id)) || null; },
  carBlip: () => garage.blips().find((b) => b.type === 'car') || null,
  toggleLock: (v) => { v.ownLock = !v.ownLock; fx.soundLatch?.(0, 1); ui.flashPrompt(v.ownLock ? 'Car locked' : 'Car unlocked'); if (net.online) writeVeh(v, true); },
  passengers: () => { const v = me.veh, out = []; if (!v || !net.online) return out; for (const [uid, p] of Object.entries(net.players)) if (uid !== net.uid && p && Array.isArray(p.s) && p.s[5] === v.id && p.s[20] > 0) out.push({ uid, name: String(p.n || 'Player') }); return out; },
  kick: (uid, name) => { if (!me.veh || me.seat) return; sendEvent('vkick', { to: uid, id: me.veh.id }); ui.flashPrompt(`${name} was told to get out`); },
  getOut: () => toggleVehicle(),
  callMechanic: () => callMechanic(),
  passive,
  crew: STORY ? null : {
    name: () => crews.mine()?.n || '',
    chatCrew: () => crewChat && canCrewChat(), setChatCrew: (on) => setChatMode(on),
    mates: () => [...remotes.values()].filter((r) => !r.dead && crews.tagOf(r.uid)?.mate).map((r) => { const x = r.vehObj ? r.vehObj.x : r.x, z = r.vehObj ? r.vehObj.z : r.z; return { name: r.name, x, z, dist: Math.hypot(x - me.x, z - me.z) }; }),
  },
  openWeb: (id) => phone.openWeb(id, null, 'phone'),
  places: () => [...property.blips().map((b) => ({ ...b, kind: b.type === 'propgarage' ? 'Garage' : b.type === 'prophangar' ? 'Hangar' : 'Home' })),
    ...biz.bizBlips(false, me.x, me.z).filter((b) => b.type === 'biz').map((b) => ({ ...b, kind: 'Business' })),
    ...(STORY ? [] : crewbiz.blips(false).filter((b) => b.type === 'cbiz').map((b) => ({ ...b, name: b.name || 'Crew business', kind: 'Crew business' })))],
  distTo: (x, z) => Math.hypot(x - (me.veh ? me.veh.x : me.x), z - (me.veh ? me.veh.z : me.z)),
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
  hasWaypoint: () => !!waypoint, clearWaypoint: () => { waypoint = null; gpsRoute = null; },
  players: () => imenuPlayers(),
  text: (uid, name) => phone.textPlayer(uid, name),
  // a player report goes to the admins' reports list (console: reports), with who and why
  report: (uid, name, why) => sendReport({ n: String(me.name || 'Player').slice(0, 40), m: `Player report: ${String(name).slice(0, 24)} (${uid}) · ${why}`.slice(0, 1000), v: String(UPDATES[0]?.v || '').slice(0, 12), w: String(W.areaAt(me.x, me.z)[0] || 'Quad Cities').slice(0, 40), x: Math.round(me.x), z: Math.round(me.z) }),
});
initFriendsMenu({ players: () => imenuPlayers(), waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; }, flash: (t) => ui.flashPrompt(t), text: (uid, name) => phone.textPlayer(uid, name), openWeb: (id) => phone.openWeb(id, null, 'phone') }); // I > Friends (src/friendsmenu.js)
// (the name on a text is whatever its sender wrote: for someone who's online, the name everyone sees them under is used)
ui.setFeedHook((t) => { t = String(t); if (/\$\d/.test(t)) noteWhy(t.replace(/\s*\(?[+-]?\$[\d,]+\)?/g, ' ').replace(/\s+/g, ' ').trim()); }); // feed lines with a dollar amount name what cash changes were for (others, like "X joined", never: review ECO-15)
crews.initCrews({ // crews, turf and wars (src/crews.js; nothing in story mode). (Passive players don't count in a zone: they can't be fought.)
  name: () => me.name, pos: () => ({ x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }), playing: () => playing && net.online, dead: () => me.dead || passive.isOn(), inside: () => !!interior.room,
  others: () => [...remotes.values()].map((r) => ({ uid: r.uid, x: r.vehObj ? r.vehObj.x : r.x, z: r.vehObj ? r.vehObj.z : r.z, dead: !!r.dead || !!r.passive })),
  feed: (t) => ui.addFeed(t), announce: (t, sub, col) => ui.announce(t, sub, col), text: (f, m) => phone.text(f, m), sound: () => fx.soundCash(), save: () => saveNow(),
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
});
luck.initLuck({ on: () => profileReady && net.online && !STORY, guest: () => account().guest }); // (src/luck.js)
ladder.initLadder({ ready: () => profileReady && playing && net.online, announce: (t, sub, col) => ui.announce(t, sub, col), sound: () => fx.soundGoal() }); // the goals ladder (src/ladder.js)
initGuide({ ready: () => profileReady && playing && net.online && !idleOff, busy: () => paused || shopOpen || inCombat() || heist.busy() || cheist.busy() || modshop.active() || !!snap.cameraOn() || egg.busy(), pos: () => ({ x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }), dead: () => !!me.dead, stars: () => wanted.stars,
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; }, feed: (t) => ui.addFeed(t), drivingStreetCar: () => !!me.veh && !me.seat && garage.street(me.veh) }); // (src/guide.js)
crewbiz.initCrewBiz({ // crew businesses (src/crewbiz.js; nothing in story mode)
  scene,
  name: () => me.name, pos: () => ({ x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }), playing: () => playing && net.online, dead: () => me.dead, inside: () => !!interior.room,
  others: () => [...remotes.values()].map((r) => ({ uid: r.uid, x: r.vehObj ? r.vehObj.x : r.x, z: r.vehObj ? r.vehObj.z : r.z, dead: !!r.dead })),
  feed: (t) => ui.addFeed(t), announce: (t, sub, col) => ui.announce(t, sub, col), text: (f, m) => phone.text(f, m), sound: () => fx.soundCash(), save: () => saveNow(),
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; }, crime: (type, x, z) => crime(type, x, 0, z),
  bank: () => eco.bank, payBank: (n, why) => payFromBank(n, why), enterRoom: (o) => enterRoom(biz.crewRoomStore(o)),
});
beats.initBeats({ uid: () => net.uid, name: () => me.name, ready: () => profileReady && !STORY, addBank: (n, why) => addBank(n, why), save: () => saveNow() }); // Spudify pay-outs (src/beats.js)
book.initBook({ ready: () => profileReady, bank: () => eco.bank, pay: (n, why) => { if (eco.bank < n) return false; addBank(-n, why); return true; }, addBank: (n, why) => addBank(n, why), save: () => saveNow(), feed: (t) => ui.addFeed(t) }); // the sportsbook (src/book.js)
snap.initSnap({ // Instasnap (src/snap.js; online only)
  me: () => me, name: () => me.name, playing: () => playing && net.online && !STORY,
  closePhone: () => phone.shut(), setCam: (y, p) => { camYaw = y; camPitch = p; }, face: (h) => { me.h = h; },
  hud: (on) => ui.el.hud.classList.toggle('snapOff', !on), phoneProp: (on) => setProp(me.ch, 'phone', on),
  release: () => { keys.clear(); mouseDown = false; aiming = false; padAim = false; }, sound: () => fx.soundClick(), feed: (t) => ui.addFeed(t),
  reopen: () => phone.openWeb('instasnap', null, 'phone'), openApp: (w) => phone.openWeb('instasnap', w === 'me' ? { u: net.uid, n: 'You' } : null, 'phone'),
});
const heistCtx = { // crew heists: the bank (src/heist.js) and the casino (src/cheist.js); nothing in story mode
  scene, me: () => me, name: () => me.name, playing: () => playing && net.online && !STORY, dead: () => me.dead, busted: () => !!me.busted, key: (c) => keys.has(c) && !typing && !paused && !phone.isOpen(),
  others: () => [...remotes.values()].map((r) => ({ uid: r.uid, x: r.vehObj ? r.vehObj.x : r.x, y: r.y || 0, z: r.vehObj ? r.vehObj.z : r.z, dead: !!r.dead })),
  vehicles: () => vehicles, feed: (t) => ui.addFeed(t), announce: (t, sub, col) => ui.announce(t, sub, col), text: (f, m) => phone.text(f, m), sound: () => fx.soundCash(), sfx: () => fx.soundClick(), save: () => saveNow(),
  place: (x, y, z, h) => { if (me.ch.rag) release(me.ch); me.x = x; me.y = y; me.z = z; me.h = h; me.vy = me.vx = me.vz = 0; me.moveSpeed = 0; me.crouch = false; me.ch.g.position.set(x, y, z); },
  fade: (on) => { fadeEl.style.opacity = on ? '1' : '0'; }, camBehind: (h) => { camYaw = h; camPitch = 0.12; camDist = null; },
  crime: (type, x, y, z) => crime(type, x, y, z), holdStars: (n) => holdStars(n), holdLevel: () => wanted.hold || 0, stars: () => wanted.stars,
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
  clearWaypoint: (x, z) => { if (waypoint && Math.hypot(waypoint.x - x, waypoint.z - z) < 1) { waypoint = null; gpsRoute = null; } },
  carry: (on) => setProp(me.ch, 'duffelBack', on), remoteBag: (uid, on) => { const r = remotes.get(uid); if (r?.ch) setProp(r.ch, 'duffelBack', on); },
  shots: () => me.shotSeq, swing: () => { me.swing = 1; }, busyJob: () => biz.busy(),
  startJob: (k, done) => biz.startHeistJob(k, done, () => ui.addFeed("The setup couldn't start here. Try again in a moment"), k[0] === 'c' && k !== 'car' ? { x: 5874, z: 17 } : undefined), // (the casino's setups load the streets round the casino)
  armed: () => !me.veh && WEAPONS[me.weapon]?.kind === 'gun', boom: (x, y, z) => boom(x, y, z, me.name, net.uid),
};
heist.initHeist({ ...heistCtx, otherJob: () => cheist.running() });
cheist.initCheist({ ...heistCtx, otherJob: () => heist.running() });
ui.setTurfSource(() => crews.turfMap(), () => net.online && !STORY && crews.online());
initDms({ name: () => me.name, got: (uid, name, msg) => { const n = net.players[uid]?.n || name; if (playing) phone.playerText(uid, n, msg); pmsg.add(uid, n, msg, false); if (playing && phone.viewing(uid)) pmsg.read(uid); } }); // texts from other players (src/dms.js); kept in src/pmsg.js for the menu's Messages tab
// Uncle Dale's alien easter egg (src/daleegg.js): his site's visitor counter, the landing site, the aliens, the raygun
const RAYGUN = WEAPONS.findIndex((w) => w.name === 'Raygun');
egg.initDale({ scene, raygunMesh: () => weaponModel('raygun'), announce: (t, sub, col) => ui.announce(t, sub, col),
  player: () => ({ x: me.veh ? me.veh.x : me.x, y: me.y, z: me.veh ? me.veh.z : me.z, dead: me.dead || respawning, veh: me.veh, vehSpeed: me.veh ? me.veh.speed || 0 : 0 }),
  online: () => playing && !STORY && !interior.room, busyUi: () => paused || shopOpen || phone.isOpen() || !!me.enter || adm.fly,
  hurt: (n, from) => { if (!me.dead) damageMe(n, 'an alien', 'alien', null, from || null); },
  hasRaygun: () => me.owned.has(RAYGUN), giveRaygun: () => { me.owned.add(RAYGUN); selectWeapon(RAYGUN); markDirty(); saveNow(); },
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
  place: (x, y, z, h) => { if (me.ch.rag) release(me.ch); me.x = x; me.y = y; me.z = z; me.h = h; me.vy = me.vx = me.vz = 0; me.moveSpeed = 0; camYaw = h; me.ch.g.position.set(x, y, z); },
  lock: () => { keys.clear(); mouseDown = false; aiming = false; me.lockOn = null; } });
initEvents({
  newId,
  vehicles: () => vehicles,
  add: (v) => { scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); },
  reward: (amount, text, title = 'GOOD SAMARITAN') => { addCash(amount); ui.announce(title, `${text} · +$${amount.toLocaleString('en-US')}`, '#7cf29a'); ui.addFeed(`${text} (+$${amount.toLocaleString('en-US')})`); fx.soundGoal(); fx.soundCash(); },
  alarm: (v) => { v.alarmUntil = performance.now() / 1000 + 4.5; let n = 0; const iv = setInterval(() => { fx.soundHorn(0, v.x, v.z, false, fx.hornPitch(v)); if (++n > 6) clearInterval(iv); }, 600); },
  // street events (src/events/*.js): the scene for markers/props, you, your aim, car removal, the fire crew's extinguish
  scene, me: () => me, threat: () => threatState, remove: (v) => resetVehicle(v), feed: (t) => ui.addFeed(t), now: () => net.now(), dropLoad: (v) => dropLoad(v, true), // (a tow shift's car let down at the yard: events/careers.js)
  collide: (v) => collideAround(v, true), // street racers crash into traffic, free cars and you like any car
  // business jobs (events/biz.js): the GPS to what you're after; clearing only takes the waypoint the job set
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
  clearWaypoint: (x, z) => { if (waypoint && Math.hypot(waypoint.x - x, waypoint.z - z) < 1) { waypoint = null; gpsRoute = null; } },
  uid: () => net.uid, cargoOn, cargoOff,
  remote: (u) => remotes.get(u) || null, getWaypoint: () => waypoint, // (co-op jobs and player races: jobnet.js, races.js)
  // bank heist setups (events/heist.js): the bank's props while scouting, a held key, a gun out, the stars, a photo flash
  heistNeed: () => heist.need(), key: (c) => keys.has(c) && !typing && !paused && !phone.isOpen(), armed: () => !me.veh && !!me.weapon && WEAPONS[me.weapon]?.kind !== 'none',
  stars: () => wanted.stars, flash: () => { fadeEl.style.transition = 'none'; fadeEl.style.background = '#fff'; fadeEl.style.opacity = '0.55'; requestAnimationFrame(() => { fadeEl.style.transition = 'opacity .35s'; fadeEl.style.opacity = '0'; setTimeout(() => { fadeEl.style.background = '#000'; }, 400); }); },
  extinguish: (v) => { v.burnAt = 0; v.burnBy = ''; fx.stopFire(v.fire); v.fire = null; v.hp = Math.max(v.hp, -v.T.hp * 0.3); writeVeh(v, true); },
});
// story mode's missions and cut-scenes (src/story/index.js; nothing runs outside story mode)
story.initStory({ scene, me: () => me, stars: () => wanted.stars, key: (c) => keys.has(c), lock: () => { keys.clear(); mouseDown = false; aiming = false; me.lockOn = null; },
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
  clearWaypoint: (x, z) => { if (waypoint && Math.hypot(waypoint.x - x, waypoint.z - z) < 1) { waypoint = null; gpsRoute = null; } },
  announce: (t, sub, col) => ui.announce(t, sub, col), feed: (t) => ui.addFeed(t), sound: (k) => (k === 'pass' ? fx.soundCash() : fx.soundClick()),
  place: (x, y, z, h) => { if (me.ch.rag) release(me.ch); // (still down from a blast or a hit: the body used to stay where it fell and get up there, out of every shot)
    me.x = x; me.y = y; me.z = z; me.h = h; me.vy = me.vx = me.vz = 0; me.moveSpeed = 0; me.ch.g.position.set(x, y, z); },
  camBehind: (h) => { camYaw = h; camPitch = 0.12; camDist = null; },
  addStore: (st) => { if (!stores.includes(st)) stores.push(st); }, removeStore: (st) => { const i = stores.indexOf(st); if (i >= 0) stores.splice(i, 1); },
  enterRoom: (st) => enterRoom(st), leaveRoom: () => leaveRoom(), room: () => interior.room, nearExit: () => interior.nearExit(me.x, me.z),
  clearWanted: () => { police.clearAll(); resetWanted(); }, teleport: async (x, z, h) => { await teleport(x, z, true); if (me.veh) me.veh.h = h; else me.h = h; camYaw = h; },
  addCash: (n, why) => addCash(n, why), paused: () => paused || shopOpen, fade: (on) => { fadeEl.style.opacity = on ? '1' : '0'; },
  exitCar: () => { if (me.veh) { leaveVehicle(); me.exitStep = null; } }, crunch: (v) => { fx.soundCrunch(1, 0.9, v.x, v.z); combat.addTrauma(0.6); damageVehicle(v, 18); }, phone: (on) => setProp(me.ch, 'phone', on), act: (n, dur) => anim.play(n, dur, { lock: false }), call: (on) => { if (on) anim.play('call', 3600, { loop: true, lock: false }); else anim.stop('call'); }, fill: (x, y, z, i, c) => interior.setFill(x, y, z, i, c), carry: (name, on) => setProp(me.ch, name, on), holster: () => { if (me.weapon) selectWeapon(0); }, gamePad: (st) => { if (st) { me.ch.game = st; if (!anim.playing('game')) anim.play('game', 1, { loop: true }); } else { me.ch.game = null; anim.stop('game'); } }, throwAt: (h) => { camYaw = h; me.h = h; me.swing = 1; },
  eject: () => { if (me.veh) ejectMe(); me.enter = null; me.exitStep = null; }, // (a checkpoint restart: out at once)
  seat: (v) => { // a mission checkpoint: straight in at the wheel (no walk up, no door, no hotwire)
    if (me.veh && me.veh !== v) ejectMe();
    me.enter = null; me.exitStep = null; me.rag = null; me.move = null;
    me.veh = v; me.seat = 0; v.driver = net.uid; v.mode = 'free'; v.localSim = false; v.tgt = null; v.unlocked = true; v.stolenOnce = true; v.doorOpen = 0; v.needsHotwire = false;
    v.speed = 0; v.vx = v.vz = 0; me.x = v.x; me.z = v.z; me.ch.g.visible = true; camYaw = v.h; camPitch = 0.12; camDist = null;
    writeVeh(v, true);
  }, callCops: () => crime('tipoff', me.veh ? me.veh.x : me.x, me.y, me.veh ? me.veh.z : me.z),
  // cut-scene set pieces (Mission 4's flashback, Mission 5): gunfire that only looks and sounds real, a dent, Flynn out of
  // the frame, and the colour grade of a memory
  shotFx: (from, to, kind = 'rifle') => { fx.tracer(from, to); nearMiss(from, to); fx.muzzleFlash(from); fx.soundShot(kind, 0, from.x, from.z); },
  hurtCar: (v, n) => damageVehicle(v, n),
  // a swing that lands on a car (Tae's job, the bat): a dent where it hit, the side glass if it's at window height
  bash: (v, x, y, z, n = 14) => { damageVehicle(v, n, { cp: [x, z], imp: 9 }); cj.bulletHit(v, { x, y, z }); fx.soundCrunch(0.7, 0.8, x, z); fx.sparks(x, y, z, 4); combat.addTrauma(0.22); },
  weaponName: () => WEAPONS[me.weapon]?.name, hideMe: (on) => { me.ch.g.visible = !on; me.hidden = !!on; },
  grade: (css) => { renderer.domElement.style.filter = css || ''; },
  // Mission 5: riding shotgun in a car the mission drives, a manhunt's stars, Tim's guns, the blast and its aftermath
  ride: (v, seat = 1) => {
    if (me.veh && me.veh !== v) ejectMe();
    me.enter = null; me.exitStep = null; me.rag = null; me.move = null; me.ch.rag = null;
    v.storyRide = true; me.veh = v; me.seat = seat; v.speed = 0; me.ch.g.visible = true; camYaw = v.h; camPitch = 0.12; camDist = null;
  },
  holdStars: (n) => holdStars(n),
  giveGun: (name, ammo = 200) => { const i = WEAPONS.findIndex((w) => w.name === name); if (i < 0) return; me.owned.add(i); const a = ammoOf(i); a.mag = WEAPONS[i].mag || 1; a.res = Math.max(a.res, ammo); selectWeapon(i); },
  boom: (x, y, z, size = 1) => boom(x, y, z, 'an explosion', '', size), explodeCar: (v, size = 1) => { if (!v.exploded) explodeVehicle(v, size); },
  knock: (vx, vy, vz, getUp = 2.2) => knockMe({ x: vx, y: vy, z: vz }, getUp), hurtMe: (n, from) => { if (!me.dead) damageMe(n, 'WaterTwerks', 'npc', null, from || null); },
  hp: () => me.hp, heal: () => { me.hp = 100; },
  modelState: (id, st) => setModelState(id, st),
  fxBoom: (x, y, z, size = 1) => { fx.explosion(x, y, z, size); const dc = distCam(x, z); fx.soundBoom(dc, x, z); shake = Math.max(shake, 1.2 * Math.sqrt(size) * Math.max(0, 1 - dc / (60 * Math.sqrt(size)))); }, // (looks and sounds like a blast, hurts nobody)
  setHour: (h) => { adm.clockOff += msToHour(net.now() + adm.clockOff, h); },
  nearHour: (h) => { const d = msToHour(net.now() + adm.clockOff, h), day = DAY_SECONDS * 1000; adm.clockOff += d > day / 2 ? d - day : d; }, // (the nearest time the clock reads h: back, if that's closer, so the day stays the same)
 hour: () => todAt(net.now() + adm.clockOff) * 24,
  sfx: (k, ...a) => fx['sound' + k]?.(...a), slowmo: (f) => { adm.slowmo = f; }, bodyPos: () => { if (!me.ch.rag) return null; const p = ragPos(me.ch); return { x: p.x, y: p.y ?? me.y + 0.5, z: p.z }; }, theme: (on) => { fx.setMusic(on); radioState.on = !on; }, // (the main theme over the opening credits, the radio off meanwhile; sfx: fx.soundLock, soundUnlock, soundDoor...)
  deafen: (secs) => fx.deafen(secs), shakeCam: (n) => { shake = Math.max(shake, n); }, // (these two sat behind that comment until 2026-12-15: no ringing ears or shake in the M5 blast)
  fire: (obj) => fx.startFire(obj), unfire: (g) => fx.stopFire(g), smoke: (x, y, z, size) => fx.smokePuff(x, y, z, false, size), tyreSmoke: (x, y, z, size) => fx.smokePuff(x, y, z, true, size), skid: (x, z, h) => fx.skid(x, z, h, W.groundHeight(x, z)), glassFx: (x, y, z, n) => fx.glass(x, y, z, n), sparksFx: (x, y, z, n) => fx.sparks(x, y, z, n),
  // freeplay errands (story prep.js): what he's bought, where the nearest shops are, and whether he's in a mod shop
  ownedGuns: () => me.owned.size, armor: () => me.armor, mask: () => normLook(me.look)[18] > 0, inModShop: () => modshop.active(),
  nearestModShop: (x, z) => { const s = modshop.nearest(x, z); return s && { x: s.x + s.nx * 3, z: s.z + s.nz * 3 }; },
  nearestStore: (kind, x, z) => { let b = null, bd = 1e9; for (const st of stores) { if (st.kind !== kind || st.story) continue; const d = Math.hypot(st.x - x, st.z - z); if (d < bd) { bd = d; b = st; } } return b && { x: b.x, z: b.z }; } });
// Flynn's rage (src/story/rage.js): the vape hit, the rage's shout, the blackout's wreckage and the cops it brings
story.rage.initRage({ me: () => me, say: (t) => say(me, t, 2.5), fade: (on) => { fadeEl.style.opacity = on ? '1' : '0'; }, feed: (t) => ui.addFeed(t),
  sound: (k) => { if (k === 'rage') fx.soundHit('none', true); },
  puff: () => { anim.play('eat', 1.4, { lock: false }); setTimeout(() => fx.smokePuff(me.x + Math.sin(me.h) * 0.35, me.y + 1.65, me.z + Math.cos(me.h) * 0.35, true, 0.5), 900); },
  tipoff: () => crime('tipoff', me.x, me.y, me.z),
  wreck: (r) => { // everything round him when he comes to: cars smashed, people on the floor, the street furniture down
    for (const v of vehicles) { const d = Math.hypot(v.x - me.x, v.z - me.z); if (d < r && v !== me.veh && !v.T.mil) damageVehicle(v, v.T.hp * (0.55 + Math.random() * 0.4)); }
    for (const w of [...walkers]) { const dx = w.x - me.x, dz = w.z - me.z, d = Math.hypot(dx, dz); if (d < r && d > 0.5 && !w.dead && !w.scripted) hurtWalker(w, 45 + Math.random() * 40, dx / d, dz / d, { x: w.x, y: (w.y || 0) + 1.2, z: w.z }, 6); }
    blastProps(me.x, me.y, me.z, r * 0.6);
  } });
initLandmarks(scene, {
  onCasino: (door, face) => { const st = { name: 'The Arnett Belle', kind: 'casino', x: door.x, z: door.z, face, cooldown: 0, progress: 0 }; stores.push(st); return st; },
  addHeli: (x, y, z) => { const v = makeVehicle('heli-roof', V.HELI, 0x263238, { x, z, h: 0 }); v.y = y; v.keep = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); },
  addBoat: (x, z, h) => { const bh = (Math.imul(Math.round(x) | 0, 73856093) ^ Math.imul(Math.round(z) | 0, 19349663)) >>> 0, bt = bh % 5 === 0 ? V.PONTOON : bh % 5 === 1 ? V.JETSKI : V.BOAT; const v = makeVehicle(`boat_${Math.round(x)}_${Math.round(z)}`, bt, [0xffffff, 0xe5484d, 0x1e88e5][Math.floor(Math.random() * 3)], { x, z, h }); v.y = W.WATER_Y - 0.35; v.keep = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); },
  horn: (x, z) => fx.soundHorn(0, x, z),
});
chase.initChase(scene); trailer.initTrailers(scene); lockdam.initLock(scene); storms.initStorms(scene, { now: () => net.now() }); holidays.initHolidays(scene);
// Phase 10 activities and career shifts (src/activities, src/careers.js): online only, each fed a small ctx
const actSeat = (v) => { if (me.veh && me.veh !== v) ejectMe(); me.enter = null; me.exitStep = null; me.rag = null; me.move = null;
  me.veh = v; me.seat = 0; v.driver = net.uid; v.mode = 'free'; v.localSim = false; v.tgt = null; v.unlocked = true; v.stolenOnce = true; v.doorOpen = 0; v.needsHotwire = false;
  v.speed = 0; v.vx = v.vz = 0; me.x = v.x; me.z = v.z; me.ch.g.visible = true; camYaw = v.h; camPitch = 0.12; camDist = null; writeVeh(v, true); };
const actCtx = { scene, me: () => me, room: () => interior.room,
  busy: () => minigames.isOpen() || shopOpen || paused || phone.isOpen() || !!me.sky || modshop.active(),
  start: (kind, opts) => minigames.start(kind, opts), addCash: (n, why) => addCash(n, why), feed: (t) => ui.addFeed(t),
  announce: (t, sub, col) => ui.announce(t, sub, col), flash: (t) => ui.flashPrompt(t),
  fade: (fn) => { fadeEl.style.opacity = '1'; setTimeout(() => { try { if (!me.dead && !respawning) fn(); } finally { fadeEl.style.opacity = '0'; } }, 350); },
  place: (x, y, z, h) => { if (me.ch.rag) release(me.ch); me.x = x; me.y = y; me.z = z; me.h = h; me.vy = me.vx = me.vz = 0; me.moveSpeed = 0; me.grounded = false; me.ch.g.position.set(x, y, z); camYaw = h; camPitch = 0.12; camDist = null; },
  skydive: (vx, vy, vz) => { me.hasChute = true; sky.start(me, vx, vy, vz); },
  waypoint: (x, z) => { waypoint = { x, z }; gpsRoute = null; routeT = 0; },
  clearWaypoint: (x, z) => { if (waypoint && Math.hypot(waypoint.x - x, waypoint.z - z) < 1) { waypoint = null; gpsRoute = null; } },
  enterRoom: (build, at, out) => { fadeEl.style.opacity = '1'; setTimeout(() => {
    if (me.dead || respawning || me.busted) { fadeEl.style.opacity = '0'; return; }
    const R = build(); me.outside = { x: out.x, z: out.z, y: W.groundHeight(out.x, out.z), h: out.h };
    interior.enterOwn(R); if (me.swim) { me.swim = false; swim.reset(); }
    me.x = at.x; me.z = at.z; me.y = R.y + 0.05; me.vy = 0; me.h = at.h; camYaw = at.h; camPitch = 0.12; camDist = null;
    fadeEl.style.opacity = '0'; }, 350); },
  spawnVeh: (ti, x, z, h) => { const f = freeSpot(vehicles, x, z, h, ti, { reach: 30 }); if (!f) return null;
    const v = makeVehicle(newId('d'), ti, [0xf2f2f0, 0x111214, 0xe0a526][Math.floor(Math.random() * 3)], { x: f.x, z: f.z, h });
    v.stolenOnce = true; v.keep = true; scene.add(v.mesh); vehicles.push(v); vehById.set(v.id, v); writeVeh(v, true);
    setTimeout(() => { if (v.personal === undefined) v.keep = false; }, 600000); return v; },
  seat: actSeat };
if (!STORY) { act.initActivities(actCtx); careers.initCareers(actCtx); }
police.initPolice(scene, {
  claimPatrol,
  extraViewers: () => patrolViewers(amb.patrolMirrors()),
  now: () => net.now(),
  vehicles: () => vehicles,
  damagePlayer: (uid, dmg, by, from) => { if (uid === net.uid) { if (!(from && coverSaves(from.x, from.y, from.z))) damageMe(shotThroughVeh(dmg, 'police'), by, 'police', null, from); } else sendEvent('hit', { to: uid, dmg: r1(dmg), by, np: 1, ...(from ? { sx: r1(from.x), sy: r1(from.y), sz: r1(from.z) } : {}) }); },
  explode: (x, y, z, by) => boom(x, y, z, by, 'police'),
  copShot: (from, s) => { const to = { x: s[0], y: s[1], z: s[2] }; fx.tracer(from, to); nearMiss(from, to); fx.muzzleFlash(from); fx.soundShot('pistol', 0, from.x, from.z); },
  announce: (uid, text) => { if (uid === net.uid) ui.announce(text, '', '#ff5e5b'); },
  sync: (obj) => setCops(net.group.size > 1 ? obj : null), // nobody else in our group: nobody to send them to
  copMelee: (uid, dmg, ix, iz) => { // an officer's swing landed (police.js): a knock to the ground at 1 star, a pistol-whip after
    fx.soundHit();
    if (uid === net.uid) { if (cover.active()) cover.leave(); damageMe(dmg, 'the police', 'police', { x: ix, y: 3.5, z: iz }); }
    else sendEvent('hit', { to: uid, dmg: r1(dmg), by: 'the police', np: 1, ix: r1(ix), iz: r1(iz) });
  },
  arrest: (uid) => { if (uid === net.uid) bustMe(); else sendEvent('bust', { to: uid }); },
});

let cleanT = 5;
function hostChores(dt, nowMs) {
  cleanT -= dt;
  if (cleanT > 0) return;
  cleanT = 5;
  const anyoneNear = (v, r) => Math.hypot(me.x - v.x, me.z - v.z) < r || [...remotes.values()].some((p) => Math.hypot(p.x - v.x, p.z - v.z) < r);
  // (a driver who quit the game while driving left their uid on the car: it counts as nobody's, or the car stayed put
  // forever, e.g. an Arsenal tank's spot stayed empty for everyone until the daily refresh)
  const drives = (d) => !!d && (d === net.uid || !!net.players[d]);
  for (const v of vehicles) {
    if (v === me.veh || drives(v.driver) || v.localSim || v.mission) continue; // (v.mission: a business job's van / truck, events/biz.js)
    const wrecked = v.exploded && nowMs - (v.burnAt || 0) > 60000;
    const abandoned = v.mode === 'free' && !v.exploded && nowMs - (v.touchedAt || nowMs) > 180000;
    if ((wrecked || abandoned) && !anyoneNear(v, 90)) { removeVehicle(v.id); resetVehicle(v); }
  }
  for (const [id, rec] of farVeh) { // the same for the far-away ones we only hold as records
    const wrecked = rec.e && nowMs - (rec.b || 0) > 60000, abandoned = !drives(rec.d) && !rec.e && nowMs - (rec.seen || nowMs) > 180000;
    if ((wrecked || abandoned) && !anyoneNear(rec, 90)) { farVeh.delete(id); removeVehicle(id); }
  }
}

let sendT = 0, uiT = 0, mmT = 0, lastArea = '';
function updateHud(dt, t) {
  compassFrame(camYaw, me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z, !paused && !shopOpen && !minigames.isOpen() && !interior.room && !(spawnCam && !spawnCam.hud) && !adm.spectate); // (with the HUD on the spawn swoop)
  if (me.veh) me.veh.uiSeat = me.seat || 0;
  ui.setSpeedo(me.veh, me.veh && !me.veh.T.bike ? currentStation().name : '', me.veh ? me.veh.nitro ?? 1 : 0, dt); // (every frame: the needle and rings ease, ui.js)
  uiT -= dt;
  if (uiT <= 0) {
    uiT = 0.2;
    ui.setHealth(me.hp, me.regen);
    ui.setCash(eco.cash);
    ui.setBank(eco.bank);
    ui.setChips(interior.room?.kind === 'casino' ? eco.chips : null); // (only inside a casino)
    ui.setNoSave(playing && !STORY && saveLag() > 120); // (a save the server hasn't taken for 2 minutes: a quiet icon by the cash)
    if (combatUntil && Date.now() >= combatUntil) endCombat(); // (20 s without a hit: out of combat)
    passive.tick();
    ui.setCombat(inCombat() ? combatUntil - Date.now() : 0);
    ui.setBounty(net.online && playing ? bounty.amount(net.uid) : 0, bounty.survivedLeft(), me.dead ? 'dead' : interior.room?.own ? 'inside' : '');
    ui.setCrewHud(net.online && playing && !STORY ? crewbiz.hud(crews.hudState()) : null); // turf line, capture bar, war score (src/crews.js)
    ui.setArmor(me.armor);
    ui.setBreath((me.swim && swim.under() && !me.dead) || swim.breath() < 1 ? swim.breath() : null); // underwater: the breath meter takes the armor bar
    ui.setSpecial(STORY && story.rage.on() && !me.veh && !me.swim ? story.rage.level() : me.veh ? me.veh.nitro ?? 1 : me.swim ? swim.stamina() : Math.max(drunk.lvl, drugs.loadLevel())); // yellow bar: nitro while driving, swimming stamina, drunkenness on foot
    // drunk driving where a cop can see it: 1 star (same rule as assault: only counts if seen)
    if (me.veh && !me.seat && drunk.lvl > 0.6 && Math.abs(me.veh.speed) > 5 && wanted.stars === 0 && Math.random() < 0.1) crime('drunk', me.veh.x, me.veh.y, me.veh.z);
    if (wanted.stars >= 5 && !me.dead) { survive5 += 0.2; if (survive5 >= 60) goalDone('survive5'); } else survive5 = 0;
    const starsWas = ui.starsShown();
    if (ui.setStars(wanted.stars, wanted.search)) fx.soundWanted(); // no banner: the stars alone show it
    else if (starsWas > 0 && !wanted.stars && !me.dead && !respawning) fx.soundClear(); // (lost them)
    const [area, street] = W.areaAt(me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z); ui.showArea(area, street);
    if (waypoint && Math.hypot(waypoint.x - me.x, waypoint.z - me.z) < 25) { waypoint = null; gpsRoute = null; ui.help('You reached your waypoint.', 3, false); }
    const wk = WEAPONS[me.weapon];
    ui.el.crosshair.classList.toggle('off', me.dead || (!!me.veh && !(me.veh.T.tank && me.seat === 1) && (wk.kind !== 'gun' || ((me.veh.T.jet || me.veh.T.tank) && !me.seat))) || (!me.veh && wk.melee)); // (the jet and tank have their own sights: military.js)
    ui.setClock(clockText(), weather.weather, weather.night > 0.5);
    if (area !== lastArea) { lastArea = area; setArea(area); } // presence: where you are, for everyone's player list
    if (!ui.el.pause.hidden) ui.setPlayers(playerRows(), net.online, meet.joinLink(account().guest ? '' : account().name || me.name), plAdd);
  }
  const prompt = robberyPrompt || (me.seat && me.veh ? `Passenger · ${nameOf(me.veh.driver)} is driving` : ''); // no key hints: the Controls tab explains E, Tab and the rest
  ui.setPrompt(prompt, robberyPrompt && prompt === robberyPrompt ? robberyBar : null);
  ui.doorHint(propertyHint());
  hotCarCheck(dt);
  mmT -= dt;
  if (mmT <= 0) {
    mmT = 0.1;
    // the pause map stays live online: other players' blips move while it's open (it used to be drawn once)
    if (!ui.el.pause.hidden && remotes.size && (bigMapT = (bigMapT || 0) + 1) % 3 === 0) { const mp = ui.el.pause.querySelector('[data-panel="map"]'); if (mp && !mp.hidden) drawPauseMap(); }
    const flash = Math.floor(t * 4) % 2 ? '#ff1744' : '#2979ff';
    // minor places only nearby (they'd crowd the radar); the important ones as before
    const blips = poiBlips().filter((p) => Math.abs(p.x - me.x) < 150 && Math.abs(p.z - me.z) < 150);
    for (const h of W.places.hospitals) if (Math.abs(h.x - me.x) < 400 && Math.abs(h.z - me.z) < 400) blips.push({ x: h.x, z: h.z, type: 'hospital' });
    for (const m of mil.blips()) if (Math.abs(m.x - me.x) < 600 && Math.abs(m.z - me.z) < 600) blips.push(m);
    for (const r of remotes.values()) if (!r.dead) { const x = r.vehObj ? r.vehObj.x : r.x, z = r.vehObj ? r.vehObj.z : r.z; const ct = crews.tagOf(r.uid); blips.push(bounty.on(r.uid) ? { x, z, type: 'bounty' } : ct?.rival ? { x, z, type: 'rival' } : { x, z, color: (ct?.mate || ct?.ally) ? ct.c : '#40c4ff', size: 4.5 }); }
    for (const sb of storeList(false)) blips.push(sb);
    for (const e of eventBlips()) blips.push({ type: 'event', ...e });
    for (const e of story.blips()) blips.push({ type: 'event', ...e });
    blips.push(...cargoBlips());
    checkSeize(); checkRings(); checkDeductibles();
    garage.tick(me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z);
    blips.push(...garage.blips());
    blips.push(...property.blips());
    blips.push(...ebikes.blips(me.x, me.z, 400));
    blips.push(...dealerBlips(false, me.x, me.z), ...biz.bizBlips(false, me.x, me.z));
    blips.push(...crewbiz.blips(false), ...heist.blips(), ...cheist.blips());
    for (const s of police.stations()) if (Math.abs(s.x - me.x) < 400 && Math.abs(s.z - me.z) < 400) blips.push({ x: s.x, z: s.z, type: 'police' });
    for (const u of police.cops.values()) if (!police.isDown(u) && !u.parked) { const P = police.posOf(u); blips.push({ x: P.x, z: P.z, color: flash, size: u.kind === 3 ? 6 : u.kind === 2 ? 2.5 : 4, cop: 1 }); }
    const spd = me.veh ? Math.abs(me.veh.speed) : 0;
    ui.setSearchArea(chase.searchArea(wanted, me.veh || me)); // (the area the police are combing: chase.js)
    ui.drawMinimap({ x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z, yaw: camYaw }, me, blips, spd > 15 ? 0.75 : 1.1, wanted.search ? cones() : null, waypoint, gpsRoute);
    compassMarkers(blips, waypoint, gpsRoute, me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z, wanted.stars > 0);
    // siren volume from the nearest active police unit
    let nd = Infinity;
    for (const u of police.cops.values()) if (!police.isDown(u) && u.kind !== 2 && u.target) { const P = police.posOf(u); nd = Math.min(nd, Math.hypot(P.x - me.x, P.z - me.z)); }
    fx.setSiren(nd < 150 ? 1 - nd / 150 : 0);
  }
}

// Every car's lamps: headlights when it's dark or raining, brake/reverse/turn signals, light bars.
const lampList = [];
function updateLamps(n, t) {
  wetUniform.value = weather.wet * (1 - weather.snow) * (0.25 + 0.75 * n);
  carWet.value = weather.wet * (1 - weather.snow); updateCarEnv(); // wet paint in the rain; the cars' reflections follow the sky
  const on = n > 0.05 || weather.rain > 0.3 || weather.fog > 0.3;
  const chase = wanted.stars > 0 || [...remotes.values()].some((r) => r.stars > 0);
  lampList.length = 0;
  const fwd = (keys.has('KeyS') || keys.has('ArrowDown'));
  for (const v of vehicles) {
    const mine = v === me.veh, driven = mine || !!v.driver || v.mode === 'traffic' || v.mode === 'service' || v.npcDriver;
    const hazard = (v.alarmUntil || 0) > t;
    if (!driven && !hazard) continue;
    let braking = v.braking, reversing = false;
    if (mine) { braking = (fwd && v.speed > 0.5) || keys.has('Space') || Math.abs(v.speed) < 0.3; reversing = v.speed < -0.4; }
    else if (v.driver) { braking = v.netBrake !== undefined ? v.netBrake || Math.abs(v.speed || 0) < 0.3 : Math.abs(v.speed || 0) < 0.3; reversing = !!v.netRev; }
    lampList.push({ v, on: on && driven, braking: driven && braking, reversing, signal: hazard ? 2 : v.mode === 'traffic' ? v.signal : 0, bar: !!(v.T.siren && v.sirenOn) });
  }
  // lamp lenses glow on the cars that have their lights on (and dark on everything else)
  const lit = new Set();
  for (const c of lampList) { setCarLamps(c.v, c.on, c.braking, c.reversing); lit.add(c.v); }
  for (const v of vehicles) if (!lit.has(v)) setCarLamps(v, false, false);
  for (const u of police.cops.values()) if (u.kind < 2 && !police.isDown(u)) { lampList.push({ v: u.v, on: on && !u.parked, braking: Math.abs(u.v.speed || 0) < 0.5, reversing: (u.v.speed || 0) < -0.4, signal: 0, bar: chase && !!u.target }); setCarLamps(u.v, on && !u.parked, Math.abs(u.v.speed || 0) < 0.5, (u.v.speed || 0) < -0.4); }
  updateCarLights(lampList, camera.position, Math.max(n, weather.rain * 0.5, weather.fog * 0.5), me.veh, t);
}

// Drivers and passengers of the cars around the camera (traffic, cops, ambulances, fire trucks).
const seatList = [];
function seatPeople(dt) {
  seatList.length = 0;
  for (const v of vehicles) if ((v !== me.veh || (v.storyRide && me.seat > 0)) && !v.driver && (v.mode === 'traffic' || v.mode === 'service' || v.npcDriver)) seatList.push({ v }); // (a story ride-along: its driver is at the wheel, the seat used to be empty)
  for (const u of police.cops.values()) if (u.kind < 2 && !police.isDown(u) && !u.deployed?.length && !u.parked) seatList.push({ v: u.v });
  updateOccupants(seatList, camera.position, dt);
}

// Sky, weather, lights, wildlife and ambience. Runs in the menu too.
function updateWorldLife(dt, nowMs, t) {
  weather.indoors = !!interior.room;
  weather.room = !!interior.room?.under && (interior.room.kind === 'home' || interior.room.kind === 'biz' || interior.room.kind === 'safehouse' || !!interior.room.story); // (daynight.js: indoor fill light in your own rooms)
  const thunder = updateDayNight(dt, !playing && creator.active ? creatorClk : adm.clockFrozen ?? nowMs + adm.clockOff, camera.position); // admin time cheats (local only); the creator's lineup has its own afternoon light
  if (thunder) setTimeout(() => fx.soundThunder(0.6 + Math.random() * 0.4), thunder * 1000);
  const n = weather.night;
  updateLamps(n, t);
  // tires through puddles throw spray
  if (weather.wet > 0.4 && weather.snow < 0.5) for (const v of vehicles) {
    const sp = Math.abs(v.speed || 0);
    if (sp < 7 || v.T.boat || v.T.heli || v.air || Math.random() > sp * 0.012) continue;
    const dx = v.x - camera.position.x, dz = v.z - camera.position.z; if (dx * dx + dz * dz > 60 * 60) continue;
    const side = Math.random() < 0.5 ? 1 : -1, bx_ = Math.cos(v.h) * side * v.T.wid * 0.45, bz_ = -Math.sin(v.h) * side * v.T.wid * 0.45;
    fx.splash(v.x + bx_ - Math.sin(v.h) * v.T.len * 0.35, v.y, v.z + bz_ - Math.cos(v.h) * v.T.len * 0.35, v.vx || 0, v.vz || 0, 3);
  }
  const threats = [];
  if (playing && !me.dead) threats.push({ x: me.x, z: me.z, r: me.veh ? 4 : 3.2 });
  for (const r of remotes.values()) threats.push({ x: r.x, z: r.z, r: 3.2 });
  for (const v of vehicles) if (v.speed > 3) threats.push({ x: v.x, z: v.z, r: 3.5 });
  updateLife(dt, threats, t);
  updateAnimals(dt, playing ? { x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z } : null, threats, t);
  if (Math.random() < 0.25) {
    const c = camera.position;
    let wet = 0; for (const [ox, oz] of [[0, 0], [45, 0], [-45, 0], [0, 45], [0, -45]]) if (!W.isLand(c.x + ox, c.z + oz)) wet++;
    const shore = (wet / 5) * 0.5;
    let walls = 0; for (let k = 0; k < 6; k++) { const a = k * 1.047; if (W.rayBuildings(c.x, c.y, c.z, Math.sin(a), 0, Math.cos(a), 35) < 35) walls++; }
    fx.setEcho(walls / 6); // street canyons echo
    let near = 0, crew = 0; for (const w of walkers) { if (w.dead) continue; const d = Math.hypot(w.x - c.x, w.z - c.z); if (d < 25) near++; if (d < 30 && w.role === 'worker') crew++; }
    const cops = [...police.cops.values()].filter((u) => u.kind < 2 && !police.isDown(u)).length;
    fx.setAmbient({ indoors: weather.indoors, hum: (1 - shore * 0.6) * (0.6 + 0.4 * weather.day), rain: weather.rain, waves: shore, crickets: n * (1 - weather.rain), birds: weather.day * (1 - weather.rain) * (1 - weather.night),
      crowd: Math.min(1, near / 14), wind: (weather.storm ? 1 : 0) + weather.snowing * 0.5 + (c.y > 30 ? 0.5 : 0), work: Math.min(1, crew / 2) * weather.day, sirens: cops > 0 ? 0 : (0.6 + n * 0.6) * Math.max(0, (density(c.x, c.z) - 0.1) / 0.9) }); // (no far sirens out in the country)
  }
  updateSoundscape({ vehicles, mine: me.veh, cops: police.cops, police, trains: trainCars, crossings: closedCrossings(), barges: bargeList() }); // engines, sirens, trains around you
}

// while a minigame is open, the player plays it in the world too: bent over the pool table, throwing darts, at the slots
const MG_POSE = { pool: ['pool', 2.4], darts: ['darts', 1.8], slots: ['slots', 2.2], blackjack: ['table', 3], roulette: ['table', 3] };
let lastMg = null;
function poseForMinigame() {
  const mg = minigames.current();
  if (mg === lastMg) return;
  if (lastMg && anim.playing(MG_POSE[lastMg]?.[0])) anim.stop();
  lastMg = mg;
  if (mg && MG_POSE[mg] && !me.veh) anim.play(MG_POSE[mg][0], MG_POSE[mg][1], { loop: true });
}
let movingVehicles = [], physT = 0, hostT = 0;
// up in an aircraft (over 100 m, back down under 70): the streets stream as their plain far versions (stream.js), and
// with nobody else in your group no parked cars, traffic or people are made below you (too small to see from up there)
let aloft = false, skyOnly = false;
function update(dt, t) {
  dt *= adm.slowmo;
  { // combat feel (combat.js): aim blend, recoil, crosshair spread and shake run on real time; a hit pause slows the rest
    const w = WEAPONS[me.weapon], gun = w.kind === 'gun' && !w.rocket;
    combat.tick(dt, { aiming: aiming && !me.dead && !me.swim && w.kind === 'gun', weapon: w, firing: mouseDown && gun && me.cd > -0.1, moving: (me.moveSpeed || 0) > 0.5 || !!me.veh, scoped: !!w.scope && !me.veh, crouch: me.crouch || cover.inCover() });
    combat.tickPushes(dt, (x, z) => W.pushOutCircle(x, z, 0.4));
    combat.crosshair(gun && !w.scope && !me.dead ? combat.spreadPx(w.spread * combat.spreadMul(aiming, me.crouch || cover.inCover(), w), camera.fov, innerHeight) + 3 : 0); // (the ticks sit at the real cone's edge)
    gunView(w, gun);
    dt *= combat.timeScale();
  }
  if (adm.neverWanted && wanted.stars) resetWanted();
  if (wheelOpen && (STORY || remotes.size === 0)) dt *= STORY ? 0.15 : 0.35; // slow motion while choosing a weapon: full in story mode, a little online alone (WHL-01)
  else if (aiming && !me.veh && !me.dead && remotes.size === 0) dt *= drugs.aimSlow(); // high on kush or snow: aiming slows the world (solo only)
  if (me.dead && remotes.size === 0) { const k = (performance.now() - me.deadAt) / 1000; dt *= k < 3 ? 0.28 : Math.min(1, 0.28 + (k - 3) * 0.5); }
  const nowMs = net.now(), tSec = nowMs / 1000;
  movingVehicles = vehicles.filter((v) => Math.abs(v.vx || 0) + Math.abs(v.vz || 0) > 5 && !v.sinkT);
  for (const u of police.cops.values()) if (u.kind < 2 && Math.abs(u.v.vx || 0) + Math.abs(u.v.vz || 0) > 5) movingVehicles.push(u.v);
  updateThreat(dt);
  flushHits(dt); // (bullet damage to other players' cars and the host's cops, a burst per event)
  orphanSweep(dt);
  const spec = adm.spectate && remotes.get(adm.spectate); // spectating: stream the streets around them
  const fxp = spec ? spec.x : me.veh ? me.veh.x : me.x, fzp = spec ? spec.z : me.veh ? me.veh.z : me.z;
  { const v = spec ? null : me.veh, air = !!v && !me.dead && (v.T.plane || v.T.heli);
    aloft = air && (v.alt ?? 0) > (aloft ? 70 : 100); skyOnly = aloft && amb.foci().length === 1;
    W.setStreamMotion(v ? v.vx || 0 : 0, v ? v.vz || 0 : 0, aloft); } // (the streaming looks ahead when you're fast)
  W.updateWorld(fxp, fzp, dt);
  if (!skyOnly) manageParked(dt, fxp, fzp);
  updateRoute(dt);
  physT -= dt; if (physT <= 0) { physT = 0.5; syncPhysics(fxp, fzp); }
  const wasHost = isHost;
  if ((hostT -= dt) <= 0) { // (a flood fill over every player: 4 Hz is plenty)
    hostT = 0.25; const h = hostUid();
    // just back from another tab and due to host again: first mirror the stand-in host's police for a moment, then
    // carry on with those units (our own copy from before we left is stale)
    const other = h === net.uid && !isHost && performance.now() < hostHold ? hostUid(true) : null;
    if (other && other !== net.uid) watchCops(other);
    else { isHost = h === net.uid; watchCops(isHost ? null : h); }
  }
  if (wasHost && !isHost) setCops(null); // another player's group took over: drop our copy of the cops
  updateVehicles(dt, tSec, nowMs);
  poseForMinigame();
  updatePlayer(wheelOpen && !STORY && remotes.size > 0 ? dt * 0.6 : dt); // (the wheel up with other players about: only you slow down, the shared world runs on)
  if (me.ch.held) { gunmods.dress(me.ch.held, me.ch.heldName, gmCode(me.weapon)); gunmods.beams(me.ch.held, weather.night, laserRay, scene); }
  if (me.veh?.mesh) { me.veh.mesh.position.set(me.veh.x, me.veh.y, me.veh.z); me.veh.mesh.rotation.y = me.veh.h; } // (driving moved it after updateVehicles placed its model: draw the car where it is now, with you in it)
  updateDrunk(dt);
  if (drugs.update(dt, me) === 'od' && !me.veh && !me.dead) { passOut(); me.hp = Math.max(5, me.hp - 25); ui.addFeed('You overdosed'); } // (in a car: the come-down hits instead)
  regenHealth(dt);
  if (drunk.lvl >= 1 && !me.veh && !me.dead && !me.enter && !me.move && !me.rag && !shopOpen) passOut();
  updateRemotes(dt);
  updateWalkers(dt, tSec, nowMs, camView());
  safe('amb', amb.updateAmb, dt);
  updateEmergency(dt, { x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }, camView(), tSec);
  safe('landmarks', updateLandmarks, dt, tSec, { x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }, weather.night);
  interior.updateRoom(dt, me, threatState);
  property.update(dt, me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z, !!me.veh && !me.seat);
  modshop.update(dt, me);
  propcut.update(dt, me);
  if (padSkip && !property.padNear(me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z, 9)) padSkip = null;
  safe('dealers', updateDealers, dt, me, threatState);
  safe('biz', biz.updateBiz, dt, me, wanted.stars);
  safe('venues', updateVenues, dt, me);
  safe('events', updateEvents, dt, { x: me.veh ? me.veh.x : me.x, z: me.veh ? me.veh.z : me.z }, camView(), wanted.stars > 0 || !!interior.room || story.busy() || heist.busy() || cheist.busy() || egg.busy());
  safe('heist', heist.update, dt); // the bank heist (src/heist.js)
  safe('cheist', cheist.update, dt); // the casino heist (src/cheist.js)
  safe('dale', egg.tickDale, dt); // Uncle Dale's aliens (src/daleegg.js)
  if (!STORY) { safe('rob', rob.tick, dt); safe('robt', robt.update, dt); safe('loot', loot.updateLoot, dt); } // robberies (robbery.js, robtargets.js, robloot.js)
  if (!STORY) { safe('activities', act.tick, dt); safe('careers', careers.tick); } // Phase 10: activities (src/activities) and career shifts (src/careers.js)
  if (STORY) story.updateStory(dt);
  safe('phone', phone.update, dt);
  // hiding: inside a shop or a parking ramp they lose you faster, unless they know you're in there (you just robbed it)
  me.pinned = !!(interior.room && interior.room.store.alarmed);
  me.hiding = !me.pinned && (!!interior.room || (!me.veh && W.buildingKindAt(me.x, me.z) === 1) || (me.veh && W.buildingKindAt(me.veh.x, me.veh.z) === 1));
  trainAndBargeHits(dt);
  if (isHost) { police.hostUpdate(dt, policePlayers()); hostChores(dt, nowMs); }
  for (const v of vehicles) if (v.pending) flushBump(v);
  safe('police', police.render, dt, isHost, t, camera.position, farCarDist());
  safe('spotlight', chase.updateSpotlights, dt, t, policePlayers());
  safe('trailers', trailerTick, dt);
  safe('storms', storms.updateStorms, dt, stormCtx);
  safe('holidays', holidays.updateHolidays, dt, holCtx);
  { const p = me.veh || me; safe('lock15', lockdam.updateLock, dt, p.x, p.z, me.veh && me.veh.T.boat && !me.seat ? me.veh : null, vehicles, { horn: (x, z) => fx.soundHorn(0, x, z) }); }
  farCarsEnd();
  updateGrenades(dt);
  cj.update(dt);
  seatPeople(dt);
  updateWantedLevel(dt);
  updateRagdolls(dt); sky.updateDrops(dt);
  updateCamera(dt); camStepped = true;
  mil.updateHud(me.veh && !me.seat && !me.dead && !paused && !phone.isOpen() && !shopOpen && !minigames.isOpen() && !consoleOpen() ? me.veh : null, camera); // the jet's lock box and cannon pipper / the tank's gun sight
  safe('worldlife', updateWorldLife, dt, nowMs, t);
  safe('arsenal', updateArsenal, dt, nowMs); // Rock Island Arsenal: the base, its soldiers, 5 stars on the island (arsenal.js)
  waterView();
  safe('economy', updateEconomy, dt, me, t);
  safe('ebikes', ebikes.updateEbikes, dt, me.veh ? me.veh.x : me.x, me.veh ? me.veh.z : me.z);
  { const talk = updateRadio(!!me.veh && !me.veh.T.bike && !me.dead, dt); if (talk) ui.flashPrompt('📻 ' + talk); }
  if (!me.veh || me.dead) fx.setEngine(null);
  fx.updateFx(dt); vfx.updateVehFx(dt);
  safe('breakables', updateBreakables, dt, me.x, me.z);
  netSend(dt);
  updateCrowd(dt);
  tickProfile(dt); profTicked = true;
  updateHud(dt, t);
}
// the player's own network state (also run from updateSafe when a fault skipped it: other screens must not freeze us)
function netSend(dt) {
  netSent = true;
  sendT -= dt;
  if (sendT <= 0) {
    sendT = crowd ? (net.cells && net.online ? 0.05 : 0.1) : 1;
    // (s[14], s[15]: the last-known spot only matters while the cops search for you; seen, it is where you are, and it
    // went with nearly every update: 0 then. Bandwidth, 2026-12-19)
    lastState = [r1(me.x), r2(me.y), r1(me.z), r2(me.h), r1(me.moveSpeed), me.veh ? me.veh.id : '', Math.round(me.hp), wanted.stars, me.weapon + 64 * gunmods.code(me.weapon), me.shotSeq, r1(me.shot[0]), r1(me.shot[1]), r1(me.shot[2]), wanted.search ? 1 : 0, wanted.search ? r1(wanted.lk.x) : 0, wanted.search ? r1(wanted.lk.z) : 0, me.ch.rag && !me.dead ? 1 : 0, (me.netPose || 0) | (me.shield > 0 ? 128 : 0) | (me.veh && me.seatAimNet ? 256 : 0) | (passive.isOn() ? 512 : 0), me.veh && me.seatAimNet ? me.seatAimNet[1] : me.netPitch || 0, me.veh && me.seatAimNet ? me.seatAimNet[0] : me.netK || 0, me.seat || 0, ...actNet(), 0]; // s[23]: 1 = tabbed out
    if (net.cells && net.online) syncState(lastState, me.veh || me.dead ? [...lastState, 0, 0] : [...lastState, r1(me.vx || 0), r1(me.vz || 0)]);
    else sendState(lastState);
  }
}

// the player's action for other players: [code (negative = mirrored), progress] in s[21], s[22] (src/anim.js)
function actNet() { const fn = fallNet(me.ch); if (fn) return [anim.codeOf(fn[0]), fn[1]]; if (me.ch.getUp > 0 && !myAct) return [anim.codeOf(me.ch.getUpFace ? 'getUpFront' : 'getUpBack'), Math.round((1 - me.ch.getUp / (me.ch.getUpDur || 1.25)) * 100) / 100]; if (!myAct) { const sw = me.swim && !me.veh && me.netPose !== 8 && swim.netAct(); if (sw) return [anim.codeOf(sw.n), sw.k]; const cv = cover.netAct(); if (cv) return [anim.codeOf(cv.n) * cv.side, cv.k]; const c = combat.netAct(me.ch); return c ? [anim.codeOf(c.n), Math.round(c.k * 100) / 100] : [0, 0]; } const c = anim.codeOf(myAct.n); return [c * (myAct.side < 0 ? -1 : 1), Math.round((myAct.k || 0) * 100) / 100]; }
// Before you play: the city keeps streaming around menuFocus (where you're likely to start, then where you picked),
// and the creator's lineup runs when it's open.
function menuCamera(dt) {
  if (creator.update(dt)) followSun(creator.at.x, creator.at.y, creator.at.z); else followSun(menuFocus.x, 0, menuFocus.z);
  W.updateWorld(menuFocus.x, menuFocus.z, dt);
}

// Compile the shaders that otherwise first show up mid-game (landmark models, explosions, fire, blood, glass, the city's
// own materials a tile only uses now and then, like graffiti) while the loading art is up, so the first landmark or
// gunfight doesn't hitch.
function prewarmShaders() {
  const g = new THREE.Group(), geo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  // vertex-coloured materials get a box with RGB and one with RGBA colours too: three.js compiles a separate program
  // when the colours carry alpha (the landmark and region models' Blender colours do), so the bare box missed them
  const geo3 = geo.clone(), geo4 = geo.clone(), nv = geo.attributes.position.count;
  geo3.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(nv * 3).fill(1), 3));
  geo4.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(nv * 4).fill(1), 4));
  // (also the built-on-demand places: the walk-in shops and the casino, the bank's front, hall and vault, the casino's
  // back of house and the Arsenal base: each compiled its materials as you first walked up to it)
  const built = [...interior.warmMats(), ...shopMats(), ...bankMats(), ...Object.values(bankHallMats()), ...casinoBackMats(), ...arsenalMats(), ...chase.warmMats(), police.spikeMaterial(), ...trailer.warmMats(), ...lockdam.warmMats(), ...storms.warmMats(), ...holidays.warmMats(), ...(STORY ? [] : act.warmMats())];
  // castShadow: the shadow pass's own depth programs (one per side, alpha test, skinning, instancing) come from it too
  const seen = new Set();
  for (const m of [...landmarkMats(), ...fx.warmMats(), ...carWarmMats(), ...Object.values(cityMats), ...built]) {
    if (!m?.isMaterial || seen.has(m)) continue; seen.add(m);
    if (m.isSpriteMaterial) { g.add(new THREE.Sprite(m)); continue; } // (a sprite material on a plain mesh threw in three.js: it reads the sprite's own centre)
    for (const gg of m.vertexColors ? [geo, geo3, geo4] : [geo]) { const o = new THREE.Mesh(gg, m); o.castShadow = !m.transparent || m.alphaTest > 0; o.receiveShadow = true; g.add(o); }
  }
  // the instanced kinds with a colour per copy (shop goods, the casino's ceiling lights): another program each
  const col = new THREE.Color(1, 1, 1);
  for (const m of [...interior.warmInst(), ...shopInst()]) { const im = new THREE.InstancedMesh(geo, m, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, col); im.receiveShadow = true; g.add(im); }
  // The shadow pass's own programs: three.js draws every caster (and with VSM every receiver) with its own depth
  // material, one program per side (front / back / both), with or without an alpha-tested map, instanced or not. A
  // two-sided car body or an instanced decal made theirs mid-game. One small caster of each kind makes them all here.
  const px = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); px.needsUpdate = true;
  const extra = [px];
  for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) for (const cut of [false, true]) {
    const m = new THREE.MeshBasicMaterial(cut ? { side, map: px, alphaTest: 0.5 } : { side }); extra.push(m);
    const o = new THREE.Mesh(geo, m); o.castShadow = true; g.add(o);
    const im = new THREE.InstancedMesh(geo, m, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.castShadow = true; g.add(im);
  }
  // decals and marks: an instanced, see-through, textured lit material (fx.js markPool); see-through lines (the rain)
  for (const m of [new THREE.MeshStandardMaterial({ map: px, transparent: true, depthWrite: false })]) { extra.push(m); const im = new THREE.InstancedMesh(geo, m, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.receiveShadow = true; g.add(im); }
  { const m = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }); extra.push(m); g.add(new THREE.LineSegments(geo, m)); }
  // a person: skinned, with alpha-tested hair and accessories, in both passes (the player's own one is hidden while loading)
  let warmCh = null;
  try { warmCh = makeCharacter(randomLook()); setProp(warmCh, 'cane'); warmCh.g.scale.setScalar(0.01); g.add(warmCh.g); } catch { warmCh = null; } // (a held prop: the person's own material on a plain mesh)
  for (const o of sky.warmObjects()) { o.scale.setScalar(0.001); g.add(o); } // the parachute canopy
  warmUp(g, () => {
    for (const o of g.children) if (o.isInstancedMesh) o.dispose();
    if (warmCh) { g.remove(warmCh.g); disposeCharacter(warmCh); }
    for (const x of extra) x.dispose();
    geo.dispose(); geo3.dispose(); geo4.dispose();
  });
}
// Every car type once, at rest and with the rust-bucket dirt (a few types' materials only show up that way), once the
// car models are in: the first beater or dump truck down the street used to compile its paint there and then.
function prewarmCars() {
  const g = new THREE.Group();
  for (let i = 0; i < carTypeCount(); i++) for (const dirt of [0, 3]) { const m = buildCarMesh(i, 0x808080, { dirt, warm: true }); if (m) g.add(m); }
  warmUp(g, () => { for (const m of g.children) freeCarMesh(m); sweepCarTemplates(); }); // (warm: the merged templates of types no car on the street uses go again: review PRF-05)
}
// Puts a group at the camera for one draw: compiled first in the background (three.js compileAsync, aimed at the
// render target the game draws into, so the programs it makes are the ones the game uses), then one real draw, which
// also makes what compile() leaves out (the landmarks' clipping planes). A stray geometry-less object elsewhere must
// never block Play, and the loading screen must never stop over this.
const warmGroups = new Set();
function warmUp(g, after, tries = 0) {
  // the sky's reflection map is part of every lit material's program: warmed before daynight.js has made it, all of
  // them were the no-reflection versions and the real ones compiled mid-game anyway (it comes a frame or two in)
  if (!scene.environment && tries < 40) { setTimeout(() => warmUp(g, after, tries + 1), 250); return; }
  g.traverse((o) => { o.frustumCulled = false; });
  g.position.copy(camera.position);
  scene.add(g); warmGroups.add(g);
  let fin = false;
  const done = () => { scene.remove(g); warmGroups.delete(g); try { after?.(); } catch { /* (only tidying up) */ } };
  const draw = () => { if (fin) return; fin = true; clearTimeout(cap); if (g.parent) { try { composer.render(); } catch { /* see above */ } } done(); };
  // compileAsync waits on the graphics driver; one that never answers (a lost context, a driver that never reports a
  // program ready) left the group in the scene for good. It goes after 12 s whatever happens.
  const cap = setTimeout(draw, 12000);
  const rt = renderer.getRenderTarget();
  try { renderer.setRenderTarget(composer.readBuffer); renderer.compileAsync(g, camera, scene).catch(() => {}).finally(draw); } catch { draw(); } finally { renderer.setRenderTarget(rt); }
}
// One broken thing must not take the whole frame with it. An error thrown anywhere in update() used to skip everything
// after it, the camera, the HUD and the draw included, every frame it happened (a frozen picture while the game ran
// on). Now the camera and the HUD still run and the frame is drawn; the error is still reported, once per kind.
let camStepped = false, netSent = false, profTicked = false;
const updFaults = new Map();
function fault(k, e) {
  const n = (updFaults.get(k) || 0) + 1; updFaults.set(k, n);
  if (n === 1 || n % 1200 === 0) setTimeout(() => { throw e; }); // (the console and error handlers see it as before, not 60 times a second)
}
// a feature tick nothing else in the frame depends on: if it throws, the rest of the frame still runs
const feat = { on: false, frames: 0, m: new Map() }; // the admin console's features command: time and failures by part
function safe(k, f, a, b, c, d, e) {
  const t = feat.on ? performance.now() : 0;
  try { f(a, b, c, d, e); } catch (err) { fault(k + ': ' + String(err?.message ?? err), err); if (t) featAdd(k, 0, 1); }
  if (t) featAdd(k, performance.now() - t, 0);
}
function featAdd(k, ms, bad) { const r = feat.m.get(k) || { k, ms: 0, bad: 0 }; r.ms += ms; r.bad += bad; feat.m.set(k, r); }
function featTimes(s) {
  feat.on = true; feat.frames = 0; feat.m.clear();
  return new Promise((res) => setTimeout(() => { feat.on = false; res({ frames: Math.max(1, feat.frames), rows: [...feat.m.values()].sort((a, b) => b.ms - a.ms) }); }, s * 1000));
}
function updateSafe(dt, t) {
  camStepped = netSent = profTicked = false; if (feat.on) feat.frames++;
  try { update(dt, t); } catch (e) {
    fault(String(e?.message ?? e), e);
    if (!netSent) try { netSend(dt); } catch { /* the save and the draw below still happen */ }
    if (!profTicked) try { tickProfile(dt); } catch { /* same */ }
    if (!camStepped) try { updateCamera(dt); } catch { /* the draw below still happens */ }
    try { updateHud(dt, t); } catch { /* same */ }
  }
}
let last = performance.now();
let rafPrev = 0, rafIv = [], refreshMs = 1000 / 60, rafSkip = 0, frameJudge = null;
function frame(now) {
  requestAnimationFrame(frame);
  if (!playing && activeQuality === 'low' && now - last < 30) return; // low quality: the creator's lineup runs at ~30 fps
  // the frame rate limit draws every n-th screen refresh, n a whole number, so frames stay evenly spaced (a 144 Hz
  // screen under a 60 limit runs at 72, a 90 Hz one isn't limited: skipping by elapsed time alternated 13 / 27 ms
  // frames there, a judder you saw most when driving fast)
  const iv = now - rafPrev; rafPrev = now;
  if (iv > 2 && iv < 60) { rafIv.push(iv); if (rafIv.length >= 61) { rafIv.sort((a, b) => a - b); refreshMs = rafIv[30]; rafIv = []; } }
  const cap = fpsCap(), every = cap ? Math.max(1, Math.floor(1000 / cap / refreshMs + 0.15)) : 1;
  if (++rafSkip < every) return;
  rafSkip = 0;
  const rawDt = (now - last) / 1000;
  // last frame's timing judged now, before this frame draws: a resolution change (dynamic resolution, auto quality)
  // clears the canvas, and done after a draw that empty canvas reached the screen (a split-second black flash)
  if (frameJudge) { const j = frameJudge; frameJudge = null; dynResFrame(j.dt, j.cpu); watchFps(j.dt, j.cpu); }
  const cpu0 = performance.now();
  const dt = Math.min(0.05, rawDt);
  padTick(dt);
  last = now; frameRaw = rawDt; if (rawDt < 0.12) calmFrames++; else calmFrames = 0;
  if (playing && !(STORY && paused && !modshop.active())) updateSafe(dt, now / 1000); // (story mode is offline: the pause menu stops the world, Dain 2026-12-13; a mod shop visit keeps running: its menu pauses, and the workshop and the drive in / out still have to draw)
  else if (!ui.el.menu.hidden && !creator.active) {
    // the menu (its backdrop is the loading pictures): nothing is drawn, the streets where you'll start keep building
    if (menuGuess) return; // (only a guess: see menuDefault)
    updateLandmarks(dt, net.now() / 1000, menuFocus, weather.night);
    W.updateWorld(menuFocus.x, menuFocus.z, dt);
    return;
  } else {
    const nowMs = net.now();
    updateVehicles(dt, nowMs / 1000, nowMs);
    farCarsEnd();
    updateWalkers(dt, nowMs / 1000, nowMs, camView());
    updateRagdolls(dt); sky.updateDrops(dt);
    updateLandmarks(dt, nowMs / 1000, menuFocus, weather.night);
    menuCamera(dt);
    updateWorldLife(dt, nowMs, now / 1000);
  }
  bloom.strength = 0.25 + weather.night * 0.55;
  fur.showcase(camera); // (Customize in your place: the camera looks over the room)
  bankHallView(camera.position.x, camera.position.y, camera.position.z); // (the bank hall is drawn only while the camera can see into it)
  matrixPass();
  // Low (no bloom) draws straight to the screen, tone mapped in each material's shader, instead of into the composer's
  // buffer and through its clamp and output passes: two full-screen passes fewer for a weak graphics chip
  // the draw can't take the game down: an error here every frame (one broken object in the scene) used to freeze the
  // picture while the game ran on underneath, which reads as being stuck on joining. A shader warm-up group still in the
  // scene is taken out at once; anything else is reported once per kind and the next frame tries again.
  try {
    if (activeQuality === 'low' && !drunkPass.enabled && !drugs.drugPass.enabled) renderer.render(scene, camera); else composer.render();
  } catch (e) {
    for (const g of warmGroups) scene.remove(g);
    fault('draw: ' + String(e?.message ?? e), e);
  }
  if (snap.wantShot()) snap.capture(renderer.domElement); // (right after the draw, while the canvas still holds the frame)
  perfStats.frameDone(rawDt * 1000);
  // (under a 30 limit a frame is meant to take 1/30 s: dynamic resolution and auto quality judge it against 1/60)
  if (playing && !paused && !document.hidden) { const eff = 1000 / (refreshMs * every), nd = eff < 57 ? rawDt * eff / 60 : rawDt; frameJudge = { dt: nd, cpu: (performance.now() - cpu0) / 1000 }; }
}
requestAnimationFrame(frame);
// let a few frames render (and shaders compile) behind the loading screen, then show the menu
setTimeout(showMenu, 400);
// meanwhile, download the streets where you'll start



