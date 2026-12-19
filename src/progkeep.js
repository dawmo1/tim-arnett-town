// Shaders are compiled once a session. three.js deletes a shader program as soon as the last material using it is
// disposed, so every time the last townsperson, car or landmark of a kind went away (despawned, streamed out), the
// next one of that kind compiled the same program again: a 50-300 ms freeze on a Windows PC (ANGLE), most often while
// driving into new streets. Here the first material to be disposed while it holds a program nobody else keeps is
// kept instead (never disposed: a small object, and its program stays alive); every other dispose goes through.
// Bounded by the number of distinct programs (about a hundred).
import * as THREE from 'three';

export function keepPrograms(renderer) {
  const kept = new Set(), mats = [];
  const dispose = THREE.Material.prototype.dispose;
  THREE.Material.prototype.dispose = function () {
    const progs = renderer.properties.get(this).programs;
    if (progs) for (const p of progs.values()) if (!kept.has(p)) { for (const q of progs.values()) kept.add(q); mats.push(this); return; }
    dispose.call(this);
  };
  return { count: () => kept.size };
}
