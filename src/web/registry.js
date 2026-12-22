// The phone's full-screen web browser: the list of websites. Each site is a module in src/web/sites/ that calls
// registerSite() once when imported; src/web/index.js imports them all. Contract (the browser itself is src/web/browser.js):
//   registerSite({
//     id: 'dynasty',                 // unique, lower case
//     name: 'Dynasty Ate Real Estate', // shown on the browser's home page
//     url: 'www.dynastyate.com',     // shown in the address bar
//     color: '#1d6b4a',              // theme colour for its tile and header
//                                    // (its tile's icon is drawn in src/web/icons.js, by id; no emoji)
//     group: 'Property',             // optional: its home-page section (Money and Services, Property, Travel and Transport,
//                                    //   Shopping, Media and News, Government and Politics, Other)
//     side(api) { return el },       // optional: a small card for the home page's sidebar
//     render(el, api) { ... },       // draw the page into el (a full-screen DOM element, already emptied); return
//                                    // optional { dispose() }. Call api.rerender() after anything changes.
//   })
// api (built by browser.js): { close(), rerender(), go(id, arg), back(), arg, note(text, bad), text(from, msg), cash(), bank(),
//   spend(n, why) (the bank first, then cash; false if both together fall short), addCash(n, why), addBank(n, why),
//   deposit(n), withdraw(n), eco, from ('phone' or 'atm'), ctx } where ctx is the phone's own context from main.js
//   (player(), deliver(), garage...). Helpers any site may use: src/web/dom.js (h(), money(), lineChart()...).
export const SITES = [];
export function registerSite(s) {
  const i = SITES.findIndex((q) => q.id === s.id);
  if (i >= 0) SITES[i] = s; else SITES.push(s);
}
