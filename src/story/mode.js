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

// Story mode strays from the Tim Arnett jokes (Dain, 2026-12-14: "rename everything in story mode from TIM related stuff
// to just basic stuff"): every name on a sign, plate, billboard, map, the HUD and the phone is rewritten as it's drawn
// or shown, so the online world keeps its names and nothing else needs to know. The game's own title (loading screen,
// main menu, credits) stays.
const PLAIN = [
  [/Mayor Tim Arnett|Mayor Tim|Mayor Arnett/g, 'the Mayor'], [/MAYOR TIM ARNETT|MAYOR TIM|MAYOR ARNETT/g, 'THE MAYOR'],
  [/Tim's Threads/g, 'Threads & Co'], [/TIM'S THREADS/g, 'THREADS & CO'],
  [/Arnett Auto/g, 'Metro Auto'], [/ARNETT AUTO/g, 'METRO AUTO'], [/ARNETT\s+AVE/g, 'MAIN ST'], [/Arnett Ave/g, 'Main St'],
  [/Tim FM/g, 'River FM'], [/Tim-Mart|Tim Mart/g, 'Mini Mart'], [/QuikTim/g, 'QuikStop'], [/Hy-Tim/g, 'Hy-Vale'],
  [/Taco Tim|Tim Taco/g, 'Taco Town'], [/Big Tim/g, 'Big Joe'],
  // (Tim Arnett is Flynn's dad: Tim, Tim Arnett and Flynn Arnett stay as they are everywhere; Dain 2026-12-14, "it says Joe
  // instead of Tim ... don't replace his name")
  [/(?<!\b(?:Tim|Flynn|TIM|FLYNN)\s)\bArnett's\b/g, "River's"], [/(?<!\b(?:Tim|Flynn|TIM|FLYNN)\s)\bArnett\b/g, 'River'], [/(?<!\b(?:Tim|Flynn|TIM|FLYNN)\s)\bARNETT\b/g, 'RIVER'],
];
const HAS = /tim|arnett/i;
// story dialogue keeps its names (Dain, 2026-12-14: "i want Tim to be mentioned in dialogue and arnett, just not that
// theme for businesses and other jokes"): keep() marks a line with an invisible word joiner and plain() leaves it alone
export const KEEP = '\u2060';
export const keep = (s) => (STORY && typeof s === 'string' && !s.startsWith(KEEP) ? KEEP + s : s);
export const unkeep = (s) => (typeof s === 'string' ? s.replace(/\u2060/g, '') : s);
export function plain(s) {
  if (typeof s !== 'string' || !HAS.test(s) || s.includes(KEEP)) return s;
  let o = s; for (const [re, to] of PLAIN) o = o.replace(re, to);
  return o.replace(/(^|[.!?]\s+)the Mayor/g, (m, a) => a + 'The Mayor'); // (a sentence that now starts with it)
}
if (STORY && typeof window !== 'undefined') {
  // canvas text: shop signs, plates, billboards, the map's labels
  const P = CanvasRenderingContext2D.prototype;
  for (const k of ['fillText', 'strokeText', 'measureText']) { const f = P[k]; P[k] = function (t, ...a) { return f.call(this, plain(t), ...a); }; }
  // page text: the HUD, feed, phone, map legend... (not the loading screen, the main menu or the credits: the title stays)
  const skip = (n) => !!n.parentElement?.closest('#loader, #menu, #mmCredits, title, script, style');
  const fix = (n) => { if (n.nodeType === 3 && HAS.test(n.data) && !skip(n)) { const t = plain(n.data); if (t !== n.data) n.data = t; } };
  const walk = (root) => { if (root.nodeType === 3) return fix(root); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) fix(n); };
  const start = () => {
    walk(document.body);
    new MutationObserver((list) => { for (const m of list) { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(walk); } })
      .observe(document.body, { subtree: true, childList: true, characterData: true });
  };
  if (document.body) start(); else addEventListener('DOMContentLoaded', start);
}
