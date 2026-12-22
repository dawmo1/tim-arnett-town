// What's waiting for you on a website: friend requests, crew invites, money someone asked you for, an open trade. Drawn
// as a red count on its tile, on its home-screen icon and, added up, on the phone's Internet icon.
import { STORY } from '../story/mode.js';
import * as friends from '../friends.js';
import * as crews from '../crews.js';
import * as pay from '../paytx.js';
import * as trade from '../trade.js';

const OF = {
  friends: () => friends.requests().length,
  crews: () => crews.invites().length + (crews.myRank() === 2 ? crews.allyRequests().length : 0),
  cashtapp: () => pay.incoming.length,
  trade: () => { const t = trade.current(); return t && !t.st && !t.yes ? 1 : 0; },
};
export function pending(id) { if (STORY || !OF[id]) return 0; try { return OF[id]() | 0; } catch { return 0; } }
// everything but the crew's (it has its own app on the home screen)
export const pendingAll = () => Object.keys(OF).reduce((n, id) => n + (id === 'crews' ? 0 : pending(id)), 0);
