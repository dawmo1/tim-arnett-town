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
  Math.hypot = function (a, b, c) {
    const n = arguments.length;
    return n === 2 ? Math.sqrt(a * a + b * b) : n === 3 ? Math.sqrt(a * a + b * b + c * c) : hypot.apply(Math, arguments);
  };
}
const calm = window.tatIntro?.calm;
if (STORY) { const net = await import('./net.js'); await net.storyPull(6000); }
if (calm) await calm;
await import('./main.js');
