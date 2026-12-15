// Story mode's people and places (docs/story.md). Looks are placeholders until Dain describes them
// (src/people/looks.js: [2, body, face, skin, hair, hairCol, top, topA, topB, bottom, botCol, shoes, shoeCol, hat, hatCol,
// glasses, beard, tattoo, mask, accent]).
export const FLYNN_LOOK = [2, 1, 10, 0, 14, 6, 30, 21, 2, 2, 22, 0, 0, 0, 0, 0, 0, 0, 0, 14]; // heavy-set white teen: blonde side-swept hair (Dain, 2026-12-14), the grey Geneseo trap team tee, light grey shorts, white sneakers (Dain's photo, 2026-12-13)
export const TIM_LOOK = [2, 0, 14, 1, 2, 12, 4, 0, 0, 0, 4, 1, 13, 0, 0, 0, 0, 0, 0, 0]; // Dain's photo (2026-12-14): his own painted face (14), short salt-and-pepper hair, light stubble, no hat or beard, an open-collar white button-up, jeans, brown dress shoes
// 931 Robin Ct, Geneseo (docs/geneseo-models.md): the front door, and where Flynn stands outside it facing the house
export const HOME = { name: '931 Robin Ct', door: { x: 36319.12, z: 6344.35 }, x: 36322.6, z: 6344.4, h: -Math.PI / 2 };
// Tim's black pickup (the outline's Tacoma) in the driveway, nose to the garage (the garage is on the house's north side)
export const DRIVEWAY = { x: 36325, z: 6337.3, h: -Math.PI / 2 };
// Gavin (Flynn's buyer, Missions 1-2): a teen in a green hoodie, jeans and a cap
export const GAVIN_LOOK = [2, 2, 10, 0, 1, 4, 4, 22, 1, 1, 21, 1, 1, 0, 0, 2, 0, 0, 0, 7]; // Dain's photo (2026-12-15): slim, short auburn hair, glasses, a big smile, grey long-sleeve dress shirt and a black tie, dark slacks, dress shoes
// SouthPark Mall security: white short-sleeve shirt, black slacks and cap
export const GUARD_LOOK = [2, 7, 0, 2, 2, 0, 3, 0, 1, 1, 1, 1, 1, 1, 1, 0, 3, 0, 0, 14];
// Eau Bro (story mode's cologne shop) at SouthPark Mall's north doors, Moline; the lot in front of them
export const EAU_BRO = { name: 'Eau Bro', kind: 'cologne', x: 6280, z: 6210.3, face: 0, cooldown: 0, progress: 0, robbable: true, story: true };
export const MALL_LOT = { name: 'SouthPark Mall', x: 6280, z: 6190 };
// Lisa (Flynn's boss at GBC, Mission 2): a woman in the brewery's black staff polo, jeans, a ponytail
export const LISA_LOOK = [2, 5, 13, 0, 11, 2, 2, 1, 1, 0, 4, 0, 1, 0, 0, 0, 0, 0, 0, 14];
// Gavin's house, 525 H K Robinson Dr, Geneseo (front to the south, the backyard and the garage to the north)
export const GAVIN_HOUSE = { name: '525 H K Robinson Dr', x: 34541.4, z: 9597.5, yard: { x: 34551, z: 9576 } };
// Flynn's own car, the white 2009 Escape (Missions 2-3)
export const ESCAPE_COLOR = 0xf2f2f0;
export const LISA_CAR = 0x141518; // Lisa's black Chevy Equinox (the crossover model; Dain, 2026-12-14)
