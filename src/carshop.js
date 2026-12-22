// What every vehicle costs and where it's sold: the four dealership websites (src/web/sites/*), the garage's
// sell / insurance values and Arnett Auto's offers for street cars. Prices are list prices in dollars.
// Not for sale anywhere: police (cars, SUVs, interceptor, sheriff), ambulance, fire truck. The jet, the tank, the armored
// utility truck, the 6x6 cargo truck and the transport helicopter are sold (very dear) by Big Muddy Defense Surplus
// (web/sites/surplus.js); the jets and tanks parked at the Arsenal are still only stolen.
import { TYPES, V } from './vehicles.js';
import { accOf, brakeOf, latGOf } from './handling.js';

// the dealers (one website each)
export const DEALERS = {
  tims: { name: "Tim's Discount Wheels", url: 'www.timsdiscountwheels.com', color: '#d6a82f', icon: '🚗',
    tag: 'Used cars, scooters and e-bikes', sub: 'Used vehicles from a lot off Brady Street. Delivered to your nearest street.' },
  plaza: { name: 'Kimberly Road Auto Plaza', url: 'www.kimberlyautoplaza.com', color: '#1f5fa8', icon: '🚙',
    tag: 'New cars, trucks and work vehicles', sub: 'Trucks, SUVs, bikes and work vehicles. Delivered to your nearest street.' },
  legends: { name: 'Levee Legends Motorsport', url: 'www.leveelegends.com', color: '#b8902f', icon: '🏁',
    tag: 'Sports, muscle and luxury cars', sub: 'Performance and luxury vehicles. Delivered to your nearest street.' },
  sky: { name: 'SkyRiver Air & Marine', url: 'www.skyriverairmarine.com', color: '#0e7490', icon: '🛩️',
    tag: 'Aircraft and boats', sub: 'Aircraft wait for you at Quad City International. Boats are tied up at the nearest marina.' },
  farm: { name: 'Green Acres Implement & Powersports', url: 'www.greenacresimplement.com', color: '#3f7d2a', icon: '🚜',
    tag: 'Farm machinery and powersports', sub: 'Tractors, combines, ATVs, dirt bikes and golf carts. Delivered to the nearest road.' },
  surplus: { name: 'Big Muddy Defense Surplus', url: 'www.bigmuddysurplus.com', color: '#5b6239', icon: '🪖',
    tag: 'Decommissioned military hardware', sub: 'Decommissioned hardware, sold as-is. Aircraft go to your hangar; ground vehicles wait at our depot by the Rock Island Arsenal Museum.' },
};
// [type, dealer, price, blurb]
const LIST = [
  [V.EBIKE, 'tims', 450, 'Pedal-assist electric bike.'],
  [V.SCOOTER, 'tims', 650, 'Small scooter for getting through traffic.'],
  [V.HATCH, 'tims', 1800, 'Small used hatchback.'],
  [V.TAXI, 'tims', 2200, 'Retired taxi with the roof sign still on.'],
  [V.SEDAN, 'tims', 2400, 'Used four-door sedan.'],
  [V.MINIVAN, 'tims', 2900, 'Seven-seat minivan.'],
  [V.VAN, 'tims', 3500, 'Panel van with a windowless cargo area.'],
  [V.BIKE, 'plaza', 6500, 'Street motorcycle.'],
  [V.PICKUP, 'plaza', 8500, 'Full-size pickup truck.'],
  [V.SUV, 'plaza', 9500, 'Mid-size SUV with heated seats.'],
  [V.TRUCK, 'plaza', 18000, 'Box truck.'],
  [V.TOW, 'plaza', 22000, 'Tow truck.'],
  [V.GARBAGE, 'plaza', 28000, 'Former city garbage truck.'],
  [V.BUS, 'plaza', 35000, 'Forty-seat city bus.'],
  [V.CONVERTIBLE, 'legends', 32000, 'Two-door convertible.'],
  [V.MUSCLE, 'legends', 38000, 'Restored V8 muscle car.'],
  [V.LIMO, 'legends', 55000, 'Stretch limousine.'],
  [V.SPORTS, 'legends', 65000, 'Sports car. 0-60 mph in under four seconds.'],
  [V.MONSTER, 'legends', 90000, 'Monster truck. Drives over cars.'],
  [V.BOAT, 'sky', 25000, 'Speedboat.'],
  [V.DUSTER, 'sky', 70000, 'Crop duster plane.'],
  [V.PLANE, 'sky', 120000, 'Four-seat single-engine plane.'],
  [V.HELI, 'sky', 180000, 'Light helicopter.'],
  [V.BIZJET, 'sky', 1900000, 'Twin-engine business jet. Six leather seats, 200 mph and it stops short. Fits in a hangar.'],
  [V.AIRLINER, 'sky', 6500000, 'Narrow-body airliner, retired early by a real airline. 124 feet long. Too big for any hangar: it waits on the ramp.'],
  // the 2026-12-08 vehicles overhaul
  [V.COMPACT, 'tims', 1500, 'Small, economical compact car.'],
  [V.WAGON, 'tims', 2600, 'Station wagon with wood panels and a roof rack.'],
  [V.HEARSE, 'tims', 4200, 'Hearse. Low miles.'],
  [V.COUPE, 'plaza', 12500, 'Two-door sport coupe.'],
  [V.OFFROAD, 'plaza', 16000, 'Off-road 4x4.'],
  [V.LIFTED, 'plaza', 21000, 'Lifted pickup truck.'],
  [V.DUALLY, 'plaza', 26000, 'Heavy-duty pickup with dual rear wheels, for towing.'],
  [V.PARCEL, 'plaza', 15000, 'Former parcel delivery van.'],
  [V.ICECREAM, 'plaza', 19000, 'Ice cream truck with music.'],
  [V.SCHOOLBUS, 'plaza', 30000, 'Seventy-two-seat school bus.'],
  [V.RV, 'plaza', 48000, 'Motorhome. About 9 mpg.'],
  [V.SEMI, 'plaza', 85000, 'Semi truck cab, no trailer. Air horn.'],
  [V.LUXURY, 'legends', 48000, 'Full-size luxury sedan with a quiet leather cabin.'],
  [V.CLASSIC, 'legends', 42000, '1950s classic with chrome and tail fins.'],
  [V.YACHT, 'legends', 30000, 'Full-size 1970s American sedan, 19 feet long. Soft ride, wide turns.'],
  [V.SUPERCAR, 'legends', 160000, 'Mid-engine supercar.'],
  [V.GOLFCART, 'farm', 3500, 'Golf cart.'],
  [V.DIRTBIKE, 'farm', 4800, 'Off-road dirt bike.'],
  [V.ATV, 'farm', 7500, 'Four-wheel ATV.'],
  [V.TRACTOR, 'farm', 45000, 'Farm tractor. Slow on roads.'],
  [V.COMBINE, 'farm', 210000, 'Combine harvester.'],
  [V.JETSKI, 'sky', 9000, 'Personal watercraft.'],
  [V.PONTOON, 'sky', 32000, 'Pontoon boat.'],
  // 0.8.00: thirty-two more
  [V.BEATER, 'tims', 900, 'Runs. Mostly. Mismatched doors, no extra charge.'],
  [V.SEDAN90, 'tims', 1600, "1990s four-door sedan. Over 200,000 miles and still going."],
  [V.SUV90, 'tims', 2800, "Boxy 1990s 4x4 with the spare wheel on the back."],
  [V.CARGOVAN, 'tims', 3200, 'Minivan with the back seats taken out for cargo.'],
  [V.OLDPICKUP, 'tims', 4200, "1970s half-ton pickup. Some rust, runs strong."],
  [V.KEITRUCK, 'tims', 3800, 'Small imported mini truck with a drop-side bed. Four-wheel drive.'],
  [V.LOWRIDER, 'tims', 7500, 'Lowered 1980s sedan with chrome wire wheels and a continental kit.'],
  [V.COMPSEDAN, 'plaza', 9800, 'Compact four-door sedan.'],
  [V.CROSSOVER, 'plaza', 11500, 'Small crossover SUV. All-weather tires.'],
  [V.HOTHATCH, 'plaza', 14500, 'Hot hatchback. Front-wheel drive and quick.'],
  [V.WORKVAN, 'plaza', 16500, 'High-roof work van with a ladder rack.'],
  [V.FULLSUV, 'plaza', 24000, 'Full-size SUV with three rows and a V8.'],
  [V.EVSEDAN, 'plaza', 26000, 'All-electric sedan. Quiet and quick off the line.'],
  [V.STAKE, 'plaza', 24000, 'Stake-bed truck with wooden side racks.'],
  [V.BUCKET, 'plaza', 32000, 'Utility truck with a boom and bucket.'],
  [V.ROLLBACK, 'plaza', 34000, 'Flatbed rollback tow truck.'],
  [V.SHUTTLE, 'plaza', 29000, 'Hotel and airport shuttle bus.'],
  [V.DUMP, 'plaza', 52000, 'Tandem-axle dump truck.'],
  [V.MIXER, 'plaza', 62000, 'Ready-mix concrete truck with a spinning drum.'],
  [V.PARTYBUS, 'legends', 45000, 'Party bus with neon lights.'],
  [V.STRETCHSUV, 'legends', 60000, 'Stretched full-size SUV limousine.'],
  [V.DONK, 'legends', 26000, 'Classic sedan on very large chrome wheels.'],
  [V.MUSCLE70, 'legends', 44000, '1970s muscle car with a hood scoop and a big V8.'],
  [V.PONY, 'legends', 36000, 'Modern pony car with a V8.'],
  [V.DRIFT, 'legends', 28000, 'Rear-wheel-drive coupe set up for drifting.'],
  [V.RALLY, 'legends', 58000, 'All-wheel-drive rally car. Fast on gravel.'],
  [V.VROADSTER, 'legends', 52000, '1960s British-style two-seat roadster.'],
  [V.GT, 'legends', 120000, 'Front-engine grand tourer.'],
  [V.CRUISER, 'plaza', 14000, 'V-twin cruiser motorcycle with saddlebags.'],
  [V.SPORTBIKE, 'plaza', 15500, 'Sport bike. Very fast.'],
  [V.FARMTRUCK, 'farm', 19000, 'Farm truck with a flatbed.'],
  [V.GOKART, 'farm', 2200, 'Go-kart. Low, loud and fun.'],
  // Big Muddy Defense Surplus: the end-game buys (a few businesses running flat out make about $50,000 an hour)
  [V.PACKMULE, 'surplus', 180000, 'Six-wheel-drive 2.5-ton cargo truck with a canvas cover over the bed and wooden troop benches. Seats six. Slow, but it goes anywhere.'],
  [V.MUDCAT, 'surplus', 350000, 'Up-armored four-door utility truck with armored glass and run-flat tires. Small-arms fire mostly glances off. About 10 mpg.'],
  [V.RIVERHAWK, 'surplus', 1600000, 'Twin-engine transport helicopter with a four-blade rotor. Two pilots up front, four seats in the cabin. Needs a hangar.'],
  [V.TANK, 'surplus', 2400000, 'Main battle tank with a turret-mounted main gun and composite armor. Small-arms fire bounces off. About 0.6 mpg.'],
  [V.JET, 'surplus', 4200000, 'Single-seat fighter jet with a nose cannon and four homing missiles. Needs a hangar.'],
];
export const LISTINGS = LIST.filter(([ti]) => TYPES[ti]).map(([ti, dealer, price, blurb]) => ({ ti, dealer, price, blurb, name: TYPES[ti].name }));
const byType = new Map(LISTINGS.map((l) => [l.ti, l]));
export const listing = (ti) => byType.get(ti) || null;
// a vehicle's list price (0 = never sold: police, emergency, military)
export const priceOf = (ti) => byType.get(ti)?.price || 0;
// where a bought vehicle turns up: road cars on the nearest street, aircraft at the airport, boats at a marina, the
// surplus dealer's tanks and trucks at its depot
export const deliveryOf = (ti) => { const T = TYPES[ti]; return !T ? 'road' : T.plane || T.heli ? 'air' : T.boat ? 'boat' : T.mil ? 'depot' : 'road'; }; // (military ground vehicles: the Arsenal depot)

// selling your own car: a quarter of the list price plus a quarter of what you spent on mods (halved from GTA's half, Dain 2026-12-14)
// a car that came off the street (sc: registered at a shop or driven into your garage, never bought) sells for the street
// price plus its mods, so stealing cars to register and sell them never pays (Dain, 2026-12-18)
export const sellValue = (c) => Math.round(((c.sc ? streetValue(c.ti) : priceOf(c.ti) * 0.4) + (c.ms || 0) * 0.4) / 10) * 10; // (40% of list and mods: up again, Dain 2026-12-18 "they are pretty low"; 30%: a tad up again, Dain 2026-12-14 evening; a quarter of list and mods: halved, Dain 2026-12-14; was half)
// Arnett Auto buys a street car (no papers) for a small share, capped; police, emergency and military: no
export const streetValue = (ti) => (priceOf(ti) ? Math.min(2500, Math.max(120, Math.round((priceOf(ti) * 0.05) / 10) * 10)) : 0); // (5%, $120-$2,500: up, Dain 2026-12-18; 3.6%, $90-$1,800: a tad up, Dain 2026-12-14 evening; halved, Dain 2026-12-14: was 6%, $150-$3,000)
// a tracker and insurance makes a street car yours (it goes in the garage)
// registering a street car (the tracker and insurance): by what kind of vehicle it is (Dain, 2026-12-14: was a flat 10%,
// $250 at least): cheap runabouts ~15% + $200, everyday cars and trucks 18% + $500, sports / luxury / big rigs 22% + $1,500
export const trackerPrice = (ti) => {
  const p = priceOf(ti); if (!p) return 0;
  // (about a quarter cheaper, Dain 2026-12-18: was 15% + $200 / 18% + $500 / 22% + $1,500, $300 at least; cars over
  // $100k 38% since Phase 5, review ECO-18: a stolen supercar registered for 17% made the dealer pointless)
  // (over $100k: 17% of the first $100k and half of the rest, so there's no jump at $100k: $150k ~29%, $300k ~39%)
  const raw = p >= 100000 ? 17000 + (p - 100000) * 0.5 + 1200 : (([k, add]) => p * k + add)(p < 5000 ? [0.12, 150] : p < 40000 ? [0.14, 400] : [0.17, 1200]);
  return Math.max(250, Math.round(raw / 50) * 50);
};
// a repair at a mod shop: by how badly it's hurt (engine / body health, dents, tyres, glass, lights), dearer for dearer
// vehicles (Dain, 2026-12-14: was a flat $150). A scrape on a hatchback ~$100; a sedan nearly wrecked ~$2,000.
export function repairPrice(v) {
  const T = v.T, hpLoss = Math.max(0, Math.min(1.5, 1 - v.hp / T.hp)), dz = v.dz || { f: 0, b: 0, l: 0, r: 0 };
  const dent = (Math.min(1, dz.f / 45) + Math.min(1, dz.b / 45) + Math.min(1, dz.l / 45) + Math.min(1, dz.r / 45)) / 4;
  const bits = (n) => { let c = 0; for (; n; n >>= 1) c += n & 1; return c; };
  const flats = v.flats ? bits(v.flats & 15) : v.flat ? 4 : 0, wins = bits(v.win || 0);
  const raw = 80 + hpLoss * 1400 + dent * 600 + flats * 90 + wins * 60 + (v.brokenHead ? 80 : 0) + (v.brokenTail ? 50 : 0);
  return Math.max(50, Math.round((raw * (1 + Math.min(3, priceOf(v.ti) / 40000))) / 10) * 10);
}
// Mostly Mutual: replacing a destroyed personal vehicle (cut by 30% on 2026-12-09: 3.5% of the price, $70 at least;
// cheaper again on 2026-12-18, Dain: 2.5%, $50 at least; 1.5% later that day)
export const claimFee = (ti) => Math.max(50, Math.round((priceOf(ti) * 0.015) / 10) * 10);
export const STREET_COOLDOWN = 15 * 60 * 1000; // each shop buys one street car every 15 minutes (real time; Dain 2026-12-14, was one sale anywhere every 30)

// 0..1 bars for the listing cards. Road vehicles against each other; aircraft and boats on their own scale.
export function stats(ti) {
  const T = TYPES[ti], air = T.plane || T.heli || T.boat;
  const pool = LISTINGS.map((l) => TYPES[l.ti]).filter((t) => !!(t.plane || t.heli || t.boat) === !!air && (!t.mil || T.mil)); // (the jet and tank don't squash everyone else's bars)
  const hi = (f) => Math.max(...pool.map(f)), lo = (f) => Math.min(...pool.map(f));
  const bar = (f) => { const a = lo(f), b = hi(f); return 0.12 + 0.88 * (b > a ? (f(T) - a) / (b - a) : 1); };
  return [
    ['Top speed', bar((t) => t.max)],
    // (road vehicles: the numbers handling.js really drives them by)
    ['Acceleration', bar((t) => (air ? t.acc / Math.sqrt(t.mass) : accOf(t)))],
    ['Braking', bar((t) => (air ? (t.acc * (t.brakeMul || 1)) / Math.sqrt(t.mass) : brakeOf(t)))],
    ['Handling', bar((t) => (air ? t.turn * t.grip : latGOf(t) * Math.sqrt(t.turn)))],
  ];
}
// mph for the cards (T.max is m/s)
export const topSpeed = (ti) => Math.round(TYPES[ti].max * 2.237);
