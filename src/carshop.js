// What every vehicle costs and where it's sold: the four dealership websites (src/web/sites/*), the garage's
// sell / insurance values and Arnett Auto's offers for street cars. Prices are list prices in dollars.
// Not for sale anywhere: police (cars, SUVs, interceptor, sheriff), ambulance, fire truck, the Arsenal's jet and tank.
import { TYPES, V } from './vehicles.js';

// the dealers (one website each)
export const DEALERS = {
  tims: { name: "Tim's Discount Wheels", url: 'www.timsdiscountwheels.com', color: '#d6a82f', icon: '🚗',
    tag: 'Pre-owned. Pre-loved. Pre-dented.', sub: 'Used cars on a gravel lot off Brady Street. Cash only, no refunds, no questions.' },
  plaza: { name: 'Kimberly Road Auto Plaza', url: 'www.kimberlyautoplaza.com', color: '#1f5fa8', icon: '🚙',
    tag: 'New. Shiny. Financing for nobody.', sub: 'Trucks, SUVs, bikes and real work vehicles. Delivered to your nearest street.' },
  legends: { name: 'Levee Legends Motorsport', url: 'www.leveelegends.com', color: '#b8902f', icon: '🏁',
    tag: 'Prestige motoring for the Quad Cities elite.', sub: 'Hand-picked performance and luxury. Our cars have never seen a pothole, until now.' },
  sky: { name: 'SkyRiver Air & Marine', url: 'www.skyriverairmarine.com', color: '#0e7490', icon: '🛩️',
    tag: 'Above the traffic. Beyond the barges.', sub: 'Aircraft wait for you at Quad City International. Boats are tied up at the nearest marina.' },
  farm: { name: 'Green Acres Implement & Powersports', url: 'www.greenacresimplement.com', color: '#3f7d2a', icon: '🚜',
    tag: 'Big green iron and small loud toys.', sub: 'Tractors, combines, ATVs, dirt bikes and golf carts. Farm machines are dropped off on the nearest road, slowly.' },
};
// [type, dealer, price, blurb]
const LIST = [
  [V.EBIKE, 'tims', 450, 'Pedal-assist, mostly. Battery included, charger extra.'],
  [V.SCOOTER, 'tims', 650, 'Fits between traffic and most legal grey areas.'],
  [V.HATCH, 'tims', 1800, 'Gets you there. Getting back is on you.'],
  [V.TAXI, 'tims', 2200, 'Retired cab, sign still on. People will try to get in.'],
  [V.SEDAN, 'tims', 2400, "One owner. A very nervous one."],
  [V.MINIVAN, 'tims', 2900, 'Seats seven, smells like nine.'],
  [V.VAN, 'tims', 3500, 'No windows in the back. We assume that is a feature.'],
  [V.BIKE, 'plaza', 6500, 'A proper street bike. Helmet sold separately, judgement too.'],
  [V.PICKUP, 'plaza', 8500, 'Iowa standard issue. Bed fits a deer, a couch or both.'],
  [V.SUV, 'plaza', 9500, 'Heated seats, cup holders, a vague sense of safety.'],
  [V.TRUCK, 'plaza', 18000, 'Box truck for the moving business you keep talking about.'],
  [V.TOW, 'plaza', 22000, 'Start your own repo empire. Hook not covered by warranty.'],
  [V.GARBAGE, 'plaza', 28000, "Ex-city. Still smells like Tuesday."],
  [V.BUS, 'plaza', 35000, 'Forty seats, zero friends who will ride with you.'],
  [V.CONVERTIBLE, 'legends', 32000, 'Top down along the river. Bring sunscreen and a lawyer.'],
  [V.MUSCLE, 'legends', 38000, 'Eight cylinders of bad decisions, lovingly restored.'],
  [V.LIMO, 'legends', 55000, 'Prom night every night. Mini bar not included in the price, or the car.'],
  [V.SPORTS, 'legends', 65000, 'Zero to a speeding ticket in under four seconds.'],
  [V.MONSTER, 'legends', 90000, "Crushes cars, curbs and your neighbours' opinion of you."],
  [V.BOAT, 'sky', 25000, 'Outruns barges, Coast Guard not so much.'],
  [V.DUSTER, 'sky', 70000, 'Low, slow and smells of fertiliser. Farmers love it.'],
  [V.PLANE, 'sky', 120000, 'Four seats, one propeller, endless cornfield views.'],
  [V.HELI, 'sky', 180000, 'Skip the bridge traffic forever. Landing on the casino is frowned upon.'],
  // the 2026-12-08 vehicles overhaul
  [V.COMPACT, 'tims', 1500, 'Tiny, thrifty and parks in half a space. Doors close on the second try.'],
  [V.WAGON, 'tims', 2600, 'Wood panels, roof rack, the smell of a 1990s road trip.'],
  [V.HEARSE, 'tims', 4200, 'Low miles, very quiet previous passengers.'],
  [V.COUPE, 'plaza', 12500, 'Two doors, one personality: sporty, on a budget.'],
  [V.OFFROAD, 'plaza', 16000, 'Takes the gravel roads by the river like they owe it money.'],
  [V.LIFTED, 'plaza', 21000, 'Needs a ladder to get in and a parking lot to turn around.'],
  [V.DUALLY, 'plaza', 26000, 'Six wheels for hauling the camper, the boat and your ego.'],
  [V.PARCEL, 'plaza', 15000, 'Ex-delivery van. Still has three unclaimed parcels in the back.'],
  [V.ICECREAM, 'plaza', 19000, 'Plays the song. Cannot be made to stop playing the song.'],
  [V.SCHOOLBUS, 'plaza', 30000, 'Seventy-two seats, every one of them sticky.'],
  [V.RV, 'plaza', 48000, 'A rolling three-bedroom at nine miles per gallon.'],
  [V.SEMI, 'plaza', 85000, 'No trailer, all attitude. Air horn included.'],
  [V.LUXURY, 'legends', 48000, 'Leather that costs more than your rent. Whisper-quiet, unlike you.'],
  [V.CLASSIC, 'legends', 42000, 'Chrome, fins and a radio that only plays doo-wop.'],
  [V.YACHT, 'legends', 30000, 'Nineteen feet of American steel. Turns like a barge, rides like a sofa.'],
  [V.SUPERCAR, 'legends', 160000, 'Mid-engine, low as a curb and faster than the gossip at the levee.'],
  [V.GOLFCART, 'farm', 3500, 'Top speed: brisk walk. Cup holders: excellent.'],
  [V.DIRTBIKE, 'farm', 4800, 'Light, loud and happiest where the pavement ends.'],
  [V.ATV, 'farm', 7500, 'Four-wheel fun for fields, ditches and the neighbour\'s yard.'],
  [V.TRACTOR, 'farm', 45000, 'Big green and ready for the back forty. Do not take it on I-74.'],
  [V.COMBINE, 'farm', 210000, 'Twelve metres of corn-eating machine. Parking not included anywhere.'],
  [V.JETSKI, 'sky', 9000, 'Hop the wakes behind the Channel Cat. Life jacket strongly advised.'],
  [V.PONTOON, 'sky', 32000, 'A floating living room for lazy Sundays on the Mississippi.'],
];
export const LISTINGS = LIST.filter(([ti]) => TYPES[ti]).map(([ti, dealer, price, blurb]) => ({ ti, dealer, price, blurb, name: TYPES[ti].name }));
const byType = new Map(LISTINGS.map((l) => [l.ti, l]));
export const listing = (ti) => byType.get(ti) || null;
// a vehicle's list price (0 = never sold: police, emergency, military)
export const priceOf = (ti) => byType.get(ti)?.price || 0;
// where a bought vehicle turns up: road cars on the nearest street, aircraft at the airport, boats at a marina
export const deliveryOf = (ti) => { const T = TYPES[ti]; return !T ? 'road' : T.plane || T.heli ? 'air' : T.boat ? 'boat' : 'road'; };

// selling your own car: half the list price plus half of what you spent on mods (GTA's rule)
export const sellValue = (c) => Math.round((priceOf(c.ti) * 0.5 + (c.ms || 0) * 0.5) / 10) * 10;
// Arnett Auto buys a street car (no papers) for a small share, capped; police, emergency and military: no
export const streetValue = (ti) => (priceOf(ti) ? Math.min(3000, Math.max(150, Math.round((priceOf(ti) * 0.06) / 10) * 10)) : 0);
// a tracker and insurance makes a street car yours (it goes in the garage)
export const trackerPrice = (ti) => (priceOf(ti) ? Math.max(250, Math.round((priceOf(ti) * 0.1) / 50) * 50) : 0);
// Mostly Mutual: replacing a destroyed personal vehicle
export const claimFee = (ti) => Math.max(100, Math.round((priceOf(ti) * 0.05) / 10) * 10);
export const STREET_COOLDOWN = 30 * 60 * 1000; // one street-car sale every 30 minutes (real time, kept in the save)

// 0..1 bars for the listing cards. Road vehicles against each other; aircraft and boats on their own scale.
export function stats(ti) {
  const T = TYPES[ti], air = T.plane || T.heli || T.boat;
  const pool = LISTINGS.map((l) => TYPES[l.ti]).filter((t) => !!(t.plane || t.heli || t.boat) === !!air);
  const hi = (f) => Math.max(...pool.map(f)), lo = (f) => Math.min(...pool.map(f));
  const bar = (f) => { const a = lo(f), b = hi(f); return 0.12 + 0.88 * (b > a ? (f(T) - a) / (b - a) : 1); };
  return [
    ['Top speed', bar((t) => t.max)],
    ['Acceleration', bar((t) => t.acc / Math.sqrt(t.mass))],
    ['Braking', bar((t) => (t.acc * (t.brakeMul || 1)) / Math.sqrt(t.mass))],
    ['Handling', bar((t) => t.turn * t.grip)],
  ];
}
// km/h / mph for the cards (T.max is m/s)
export const topSpeed = (ti) => Math.round(TYPES[ti].max * 2.237);
