// What main.js uses of story/index.js in an online game (review PRF-07): story mode's missions, side jobs, rage, prep and
// the rest (~350 KB of code) are only fetched, parsed and run in story mode (main.js: `await import('./story/index.js')`).
// Online, this stands in with the same names and what story/index.js gives when STORY is false. The cut-scene player
// stays: the Dale egg uses it online, so busy / cam / initStory do what the real ones do with no mission running.
import * as cut from './cutscene.js';
import { K } from '../events/kit.js';

const none = () => false, empty = () => [];
export function initStory(c) { cut.setSolids(() => K.ctx?.vehicles() || []); cut.setPeople(() => [c.me()]); }
export const autoNext = none, midMission = none, mission = none, use = none, ownsEsc = none, shot = none, melee = none;
export const busy = () => cut.active();
export const cam = (camera) => cut.cam(camera);
export const blips = empty, counterItems = empty;
export const hint = () => '';
export const joined = () => {}, updateStory = () => {};
export const escapeCar = () => null;
export const rage = { initRage() {}, hit() {}, mul: () => 1, speed: () => 1, on: none, level: () => 0 };
