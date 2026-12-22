// Quad Cities International, up and running (online only): the airfield (field.js), the timetable and everything that
// moves on it (flights.js, traffic.js, service.js), the buildings and gates (ground.js). main.js calls initAirport once
// and updateAirport every frame; nothing is built until you're within a couple of miles.
import * as field from './field.js';
import * as traffic from './traffic.js';
import * as service from './service.js';
import * as ground from './ground.js';
import * as terminal from './terminal.js';
import * as security from './security.js';
import * as audio from './audio.js';
import * as tickets from './tickets.js';
import * as curb from './curb.js';
import * as over from './overflights.js';
import './dvn.js'; // Davenport Municipal's buildings (a few more groups for ground.js)
import { sky } from '../daynight.js';
import { warmPlaneMats, setPlaneQuality } from './planes3d.js';

let C = null, lowQ = false;
const paved = (p) => { const d = Math.max(0, Math.hypot(Math.max(0, Math.abs(p.x - 5930) - 330), Math.max(0, Math.abs(p.z - 7760) - 260)) - 40); return Math.max(0, 1 - d / 420); }; // how much of what's round you is apron
export function initAirport(ctx) { C = ctx; field.initField(ctx.scene); traffic.initTraffic(ctx); service.initService(ctx); ground.initGround(ctx); terminal.initTerminal(ctx); security.initSecurity(ctx); tickets.initTickets(ctx); audio.initAudio(ctx); over.initOver(ctx); }
export const warmMats = () => [...field.warmMats(), ...warmPlaneMats(), ...ground.warmMats(), ...terminal.warmMats(), ...security.warmMats(), ...over.warmMats()];
export const warmObjects = () => [field.warmLights(), service.warmMesh(), over.warmDots()];
export const setQuality = (q) => { lowQ = q === 'low'; setPlaneQuality(q); ground.setQuality(q); terminal.setLow(q === 'low'); over.setLow(q === 'low'); };
export const blast = (x, y, z, size) => { if (C) traffic.blast(x, y, z, size); };

export function updateAirport(dt) {
  if (!C) return;
  tickets.tick(dt); const c = C.camera, p = c.position, t = C.now() / 1000, night = C.night();
  field.updateField(p.x, p.y, p.z, t, Math.max(night, C.murk()), C.height(), c.fov, c.far);
  sky.paved = Math.max(paved(p), Math.max(0, 1 - Math.hypot(p.x - 5760, p.z - 8890) / 420));
  sky.flood = sky.paved * Math.min(1, night * 1.4); // (the masts light everything that stands on the apron)
  over.updateOver(dt, t, c, night);
  if (!field.fieldReady()) return;
  traffic.updateTraffic(dt, t, c, night); service.updateService(dt, t, c); ground.updateGround(dt, t, c, night); terminal.updateTerminal(dt, t, c, night); curb.updateCurb(C.me(), lowQ); security.updateSecurity(dt, c); audio.updateAudio(dt);
}
export const use = () => !!C && tickets.use(); // E: the ticket desk, or skipping ahead on a flight
export const key = (code) => !!C && tickets.key(code);
export const hint = () => (C ? tickets.hint() : '');
export const camera = (cam, yaw, pitch) => tickets.camera(cam, yaw, pitch);
export const blips = () => [{ x: 5905, z: 7655, type: 'airport', name: 'Quad Cities International Airport: tickets inside' }];
export const { chime, alarm } = audio;
