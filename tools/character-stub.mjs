// Stands in for src/character.js in scan-floors.mjs: people with no body (their models don't load in node).
import * as THREE from 'three';
export const makeCharacter = () => ({ g: new THREE.Group() });
export const randomLook = () => [], animateCharacter = () => {}, placeCharacter = () => {}, disposeCharacter = () => {};
export const mat = (c) => new THREE.MeshStandardMaterial({ color: c });
