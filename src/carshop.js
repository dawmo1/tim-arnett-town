// What every vehicle costs and where it's sold: the four dealership websites (src/web/sites/*), the garage's
// sell / insurance values and Arnett Auto's offers for street cars. Prices are list prices in dollars.
// Not for sale anywhere: police (cars, SUVs, interceptor, sheriff), ambulance, fire truck. The jet and the tank are sold
// (very dear) by Big Muddy Defense Surplus (web/sites/surplus.js); the ones parked at the Arsenal are still only stolen.
import { TYPES, V } from './vehicles.js';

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
    tag: 'Decommissioned military hardware', sub: 'Decommissioned hardware, sold as-is. The jet goes to your hangar; the tank waits at our depot by the Rock Island Arsenal Museum.' },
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
  // Big Muddy Defense Surplus: the end-game buys (a few businesses running flat out make about $50,000 an hour)
  [V.TANK, 'surplus', 2400000, 'Main battle tank with a turret-mounted main gun and composite armor. Small-arms fire bounces off. About 0.6 mpg.'],
  [V.JET, 'surplus', 4200000, 'Single-seat fighter jet with a nose cannon and four homing missiles. Needs a hangar.'],
];
export const LISTINGS = LIST.filter(([ti]) => TYPES[ti]).map(([ti, dealer, price, blurb]) => ({ ti, dealer, price, blurb, name: TYPES[ti].name }));
const byType = new Map(LISTINGS.map((l) => [l.ti, l]));
export const listing = (ti) => byType.get(ti) || null;
// a vehicle's list price (0 = never sold: police, emergency, military)
export const priceOf = (ti) => byType.get(ti)?.price || 0;
// where a bought vehicle turns up: road cars on the nearest street, aircraft at the airport, boats at a marina
export const deliveryOf = (ti) => { const T = TYPES[ti]; return !T ? 'road' : T.plane || T.heli ? 'air' : T.boat ? 'boat' : T.tank ? 'depot' : 'road'; };

// selling your own car: half the list price plus half of what you spent on mods (GTA's rule)
export const sellValue = (c) => Math.round((priceOf(c.ti) * 0.5 + (c.ms || 0) * 0.5) / 10) * 10;
// Arnett Auto buys a street car (no papers) for a small share, capped; police, emergency and military: no
export const streetValue = (ti) => (priceOf(ti) ? Math.min(3000, Math.max(150, Math.round((priceOf(ti) * 0.06) / 10) * 10)) : 0);
// a tracker and insurance makes a street car yours (it goes in the garage)
export const trackerPrice = (ti) => (priceOf(ti) ? Math.max(250, Math.round((priceOf(ti) * 0.1) / 50) * 50) : 0);
// Mostly Mutual: replacing a destroyed personal vehicle (cut by 30% on 2026-12-09: 3.5% of the price, $70 at least)
export const claimFee = (ti) => Math.max(70, Math.round((priceOf(ti) * 0.035) / 10) * 10);
export const STREET_COOLDOWN = 30 * 60 * 1000; // one street-car sale every 30 minutes (real time, kept in the save)

// 0..1 bars for the listing cards. Road vehicles against each other; aircraft and boats on their own scale.
export function stats(ti) {
  const T = TYPES[ti], air = T.plane || T.heli || T.boat;
  const pool = LISTINGS.map((l) => TYPES[l.ti]).filter((t) => !!(t.plane || t.heli || t.boat) === !!air && (!t.mil || T.mil)); // (the jet and tank don't squash everyone else's bars)
  const hi = (f) => Math.max(...pool.map(f)), lo = (f) => Math.min(...pool.map(f));
  const bar = (f) => { const a = lo(f), b = hi(f); return 0.12 + 0.88 * (b > a ? (f(T) - a) / (b - a) : 1); };
  return [
    ['Top speed', bar((t) => t.max)],
    ['Acceleration', bar((t) => t.acc / Math.sqrt(t.mass))],
    ['Braking', bar((t) => (t.acc * (t.brakeMul || 1)) / Math.sqrt(t.mass))],
    ['Handling', bar((t) => t.turn * t.grip)],
  ];
}
// mph for the cards (T.max is m/s)
export const topSpeed = (ti) => Math.round(TYPES[ti].max * 2.237);
