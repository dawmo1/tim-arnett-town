// Story mode or online (Dain, 2026-12-02 / 12-13): story mode is played alone, offline, with its own save and money.
// Picking it in the main menu reloads the game in story mode (kept for this tab in sessionStorage, so a refresh or an
// update reload stays in it); picking Online reloads back. Nothing in story mode ever connects to the shared world.
const KEY = 'tat-mode';
export const STORY = (() => { try { return sessionStorage.getItem(KEY) === 'story'; } catch { return false; } })();
export function switchMode(story) {
  try { if (story) sessionStorage.setItem(KEY, 'story'); else sessionStorage.removeItem(KEY); } catch { /* private mode */ }
  location.reload();
}
// this browser's save keys: story mode keeps its own copy of everything (tat-garage -> tat-story-garage)
export const skey = (k) => (STORY ? k.replace(/^tat-/, 'tat-story-') : k);
