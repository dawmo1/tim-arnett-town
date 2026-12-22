// Quad Cities International, up and running (online only): the airfield (field.js) and everything that moves on it.
// main.js calls initAirport once and updateAirport every frame; nothing is built until you're within a couple of miles.
import * as field from './field.js';

let C = null;
export function initAirport(ctx) { C = ctx; field.initField(ctx.scene); }
export const warmMats = () => [...field.warmMats()];
export const warmPoints = () => field.warmLights();

export function updateAirport(dt) {
  if (!C) return;
  const c = C.camera, p = c.position, t = C.now() / 1000, night = C.night();
  field.updateField(p.x, p.y, p.z, t, Math.max(night, C.murk()), C.height(), c.fov, c.far);
}
