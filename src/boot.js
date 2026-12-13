// Starts the game. In story mode it first brings this browser's story save up to date from your account
// (net.js storyPull, a few seconds at most, under the loading screen), because the game's modules read their saves as
// they load. Online it starts straight away.
import { STORY } from './story/mode.js';
if (STORY) { const net = await import('./net.js'); await net.storyPull(6000); }
await import('./main.js');
