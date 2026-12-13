// Story mode's people and places (docs/story.md). Looks are placeholders until Dain describes them
// (src/people/looks.js: [2, body, face, skin, hair, hairCol, top, topA, topB, bottom, botCol, shoes, shoeCol, hat, hatCol,
// glasses, beard, tattoo, mask, accent]).
export const FLYNN_LOOK = [2, 2, 10, 1, 16, 2, 5, 1, 2, 4, 21, 0, 0, 0, 0, 0, 0, 0, 0, 7]; // 17: slim, teen face, fade, black hoodie, grey sweats
export const TIM_LOOK = [2, 7, 12, 1, 7, 2, 9, 7, 1, 0, 4, 2, 12, 7, 1, 0, 1, 0, 0, 7]; // dad build, flannel, jeans, boots, trucker cap, full beard
// 931 Robin Ct, Geneseo (docs/geneseo-models.md): the front door, and where Flynn stands outside it facing the house
export const HOME = { name: '931 Robin Ct', door: { x: 36319.12, z: 6344.35 }, x: 36322.6, z: 6344.4, h: -Math.PI / 2 };
// Tim's black pickup (the outline's Tacoma) in the driveway, nose to the garage (the garage is on the house's north side)
export const DRIVEWAY = { x: 36325, z: 6337.3, h: -Math.PI / 2 };
