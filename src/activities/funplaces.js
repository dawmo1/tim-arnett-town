// Where the arcades, the mini golf course and the axe place are. Only this much of them loads with the game; the rest
// (arcade.js, minigolf.js, axes.js and what they build with) comes when you get near (fun.js).
const PI = Math.PI;
export const ARCADES = [
  { n: 'Arcadia Family Fun Center', short: 'Arcadia', x: 35265, z: 9140.2, face: PI, front: [35265, 9138.42, 0], sign: ['ARCADIA', '#ffe14a', '#a01a7a'], owner: 'act-arcade-g' },
  { n: 'Quarter Cities Arcade', short: 'Quarter Cities', x: 193, z: -4293.2, face: 2.8585, front: [193.55, -4295.15], sign: ['QUARTER CITIES ARCADE', '#2ee6ff', '#2a1060'], owner: 'act-arcade-d' },
];
export const AXE_SHOP = { n: 'Brady Street Axe Co.', x: 281.4, z: 105, face: -PI / 2, front: [279.06, 105] };
export const GOLF_NAME = "Li'l Mississippi Golf", FEE = 8, HUT = { x: -790.2, z: -4148 };
export const COURSE = { x: -800.5, z: -4148, x0: -817, x1: -784, z0: -4170, z1: -4125 };
