// Starts the game. In story mode it first brings this browser's story save up to date from your account
// (net.js storyPull, a few seconds at most, under the loading screen), because the game's modules read their saves as
// they load. Online it starts straight away.
// While the boot intro plays (index.html #intro), the game's heavy setup (textures, shaders) waits until the V has
// slammed in and the tags have landed (tatIntro.calm), or it freezes the page right on the big moment. The modules
// themselves are already downloading meanwhile (the modulepreload links).
import { STORY } from './story/mode.js';
const calm = window.tatIntro?.calm;
if (STORY) { const net = await import('./net.js'); await net.storyPull(6000); }
if (calm) await calm;
await import('./main.js');
