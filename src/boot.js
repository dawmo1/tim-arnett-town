// Starts the game. In story mode it first brings this browser's story save up to date from your account
// (net.js storyPull, a few seconds at most, under the loading screen), because the game's modules read their saves as
// they load. Online it starts straight away.
// While the boot intro plays (index.html #intro), the game's heavy setup (textures, shaders) waits until the V has
// slammed in and the tags have landed (tatIntro.calm), or it freezes the page right on the big moment. The modules
// themselves are already downloading meanwhile (the modulepreload links).
import { STORY } from './story/mode.js';
// Math.hypot with two or three numbers (every distance in the game: ~600 call sites, thousands of calls a frame) as a
// plain square root. The built-in is a generic call that the optimizer doesn't inline: it boxes its arguments (garbage)
// and takes many times longer than the arithmetic (2026-12-15: update() 3.0 -> 2.5 ms a frame downtown on the test
// machine). Same results for finite numbers up to ~1e150, which is all the game has; any other call goes to the built-in.
{
  const hypot = Math.hypot;
  // (named parameters and no `arguments` at all: reading arguments.length made an arguments object a call whenever V8
  // didn't inline the shim, and any use of `arguments`, even on a path never taken, kept it from being inlined into the
  // traffic look-ahead. Review PRF-08. The game only ever passes two or three numbers; four go to the built-in.)
  Math.hypot = function (a, b, c, d) {
    return c === undefined ? Math.sqrt(a * a + b * b) : d === undefined ? Math.sqrt(a * a + b * b + c * c) : hypot(a, b, c, d);
  };
}
const calm = window.tatIntro?.calm;
// (story mode's own code isn't in index.html's preload list: main.js imports it only in story mode. Fetched and parsed
// here meanwhile, not run: its modules read the save as they load, after storyPull)
if (STORY) { try { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = new URL('./story/index.js', import.meta.url).href; document.head.appendChild(l); } catch { /* old browser: loaded when main.js asks */ } }
if (STORY) {
  const net = await import('./net.js'); await net.storyPull(6000);
  // No guest play (Dain, 2026-12-21): a guest who reached story mode (signed in, the server answered) goes back to the
  // online menu, which asks for an account first. Not when that tab found accounts switched off (main.js accountsOn).
  let accOff = false; try { accOff = sessionStorage.getItem('tat-acc-on') === '0'; } catch { /* private mode */ }
  if (net.storyGuest() && !accOff) { const { switchMode } = await import('./story/mode.js'); try { sessionStorage.removeItem('tat-go'); } catch { /* private mode */ } switchMode(false); await new Promise(() => {}); }
}
// One online game per browser (review ECO-01): two tabs are the same player, each with its own wallet in memory, and
// whichever saved last won, so money moved in one tab could be spent again in the other. A second tab waits here, before
// the game loads at all, until the player picks it; the first tab then saves and reloads (main.js, 'take').
if (!STORY && navigator.locks) {
  const hold = (lock) => (lock ? new Promise(() => {}) : null); // (held for the page's life)
  const got = await new Promise((res) => { navigator.locks.request('tat-online', { ifAvailable: true }, (l) => { res(!!l); return hold(l); }).catch(() => res(true)); });
  if (!got) {
    const box = document.createElement('div');
    box.id = 'tabLock';
    box.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(5,6,10,.92);color:#ece8de;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px';
    box.innerHTML = '<div style="max-width:420px"><div style="font-size:26px;font-weight:700;margin-bottom:10px">TATV is open in another tab</div><div style="color:#b8b2a6;margin-bottom:20px">You can only play in one tab at a time.</div><button style="font:600 16px system-ui,sans-serif;padding:12px 22px;border-radius:8px;border:0;background:#e8b53a;color:#111;cursor:pointer">Play here instead</button></div>';
    document.body.appendChild(box);
    await new Promise((res) => {
      box.querySelector('button').onclick = () => {
        box.querySelector('button').disabled = true; box.querySelector('button').textContent = 'Switching...';
        try { new BroadcastChannel('tat-tabs').postMessage('take'); } catch { /* old browser */ }
        navigator.locks.request('tat-online', (l) => { res(); return hold(l); });
      };
    });
    box.remove();
  }
}
if (calm) await calm;
await import('./main.js');
