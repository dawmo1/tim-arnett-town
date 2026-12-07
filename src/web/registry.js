// The phone's full-screen web browser: the list of websites. Each site is a module in src/web/sites/ that calls
// registerSite() once when imported; src/web/index.js imports them all. Contract (the browser itself is src/web/browser.js):
//   registerSite({
//     id: 'dynasty',                 // unique, lower case
//     name: 'Dynasty Ate Real Estate', // shown on the browser's home page
//     url: 'www.dynastyate.com',     // shown in the address bar
//     color: '#1d6b4a',              // theme colour for its tile and header
//     icon: '🏠',                    // a short glyph for its home-page tile
//     render(el, api) { ... },       // draw the page into el (a full-screen DOM element, already emptied); return
//                                    // optional { dispose() }. Call api.rerender() after anything changes.
//   })
// api (built by browser.js): { close(), rerender(), go(id, arg), arg, note(text), text(from, msg), cash(), spend(n),
//   addCash(n, why), ctx } where ctx is the phone's own context from main.js (player(), deliver(), garage...).
export const SITES = [];
export function registerSite(s) {
  const i = SITES.findIndex((q) => q.id === s.id);
  if (i >= 0) SITES[i] = s; else SITES.push(s);
}
