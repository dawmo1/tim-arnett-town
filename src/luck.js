// Casino luck (Dain, 2026-12-20: "when people first start playing at the casino it's pretty easy and they get good
// wins ... then they keep winning more and more and when they put a big bet down eventually from all their wins they
// lose it and it hooks them"). A hidden, per-player layer on top of the house odds (src/econ.js) for slots, blackjack
// and roulette played with chips in a casino (not the free Lucky Wheel, not poker: that's player against player).
// Nothing here is shown to the player.
//
// Stages, in the order they're checked (want()):
//   bite      up at the casino (lifetime chips won > chips bet), a bet of $10k+ that's 4x+ their usual bet or half or more
//             of what they're up: the chance of winning that play is cut to a third
//   comeback  after a big loss (a bitten bet, or any loss of $10k+ at 4x their usual): the next 5 plays at their usual
//             size or smaller pay back 112%, up to a quarter of the loss ($20k at most)
//   beginner  real accounts only (never guests): the first 40 plays pay back 115%, then plays 40-200 slide down to the
//             house odds; only bets of $2,500 or less, and the boosted wins add up to $15k at most
//   welcome   back after 7+ days away (once past beginner): 8 plays at 106%, bets up to $2,500, $3k at most
//   house     everything else: the house odds as they are
// A boosted win is never one that would take the player past what's left of that stage's budget (the game picks a
// smaller win, or none), so a $15k cap can't be broken by a jackpot.
// Saved on the account as profile field `lk` (rules: profiles/$uid/lk), so clearing the browser doesn't reset it.
// Admins: `luck <player>` reads it, `luck off | on` switches the whole layer for everyone (econ o.lk).

export const T = {
  BOOST_X: 10, // a boosted win brings at most 10x the bet in profit (so a $500 spin can't be boosted into a $12k line)
  BEGIN: 40, RAMP_END: 200, BEGIN_RTP: 1.15, BEGIN_MAX_BET: 2500, BEGIN_CAP: 15000,
  BITE_MIN: 10000, BITE_X: 4, BITE_WINS: 0.5, BITE_W: 1 / 3,
  CB_PLAYS: 5, CB_RTP: 1.12, CB_SHARE: 0.25, CB_MAX: 20000,
  AWAY: 7 * 86400000, WB_PLAYS: 8, WB_RTP: 1.06, WB_CAP: 3000,
  AVG_K: 0.1, // how fast the usual bet follows new bets (a running average)
};
const blank = () => ({ n: 0, b: 0, w: 0, a: 0, p: 0, c: 0, cb: 0, wb: 0, wp: 0, t: 0 });
let L = blank(), dirty = false;
let C = { on: () => false, guest: () => true, now: () => Date.now() };
export function initLuck(ctx) { C = { ...C, ...ctx }; }

const fin = (v, lo, hi, d = 0) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
export function setData(d) {
  const o = d && typeof d === 'object' ? d : {};
  L = { n: fin(o.n, 0, 1e7) | 0, b: fin(o.b, 0, 1e12), w: fin(o.w, -1e12, 1e12), a: fin(o.a, 0, 1e9), p: fin(o.p, -1e9, 1e9), c: fin(o.c, 0, 20) | 0, cb: fin(o.cb, 0, 1e9), wb: fin(o.wb, 0, 20) | 0, wp: fin(o.wp, 0, 1e9), t: fin(o.t, 0, 9e15) };
  dirty = false;
}
const r0 = (v) => Math.round(v);
export function data() { return { n: L.n, b: r0(L.b), w: r0(L.w), a: r0(L.a), p: r0(L.p), c: L.c, cb: r0(L.cb), wb: L.wb, wp: r0(L.wp), t: L.t }; }
export function takeDirty() { const d = dirty; dirty = false; return d; }
export const state = () => ({ ...L });

// the usual bet: the lower of the running average and the lifetime average (never under $250, so the first plays aren't
// all "4x their usual"). The lifetime average moves slowly, so raising bets a step at a time (each under 4x the running
// average) doesn't creep past the bite.
const usual = () => Math.max(250, Math.min(L.a || 0, (L.b + 250 * 20) / (L.n + 20))); // (as if they'd started with 20 plays of $250)

// What this play gets: { W, cap, tag }.
//   W:   a win-chance multiplier the game applies on top of the house odds (1 = house, 1/3 = the bite), worked out
//        from rtp = the house's own return for this game (W = target / rtp for the boosted stages)
//   cap: the most profit a win may bring this play (boosted stages only; Infinity otherwise)
export function want(bet, rtp = 0.96) {
  const none = { W: 1, cap: Infinity, tag: 'house' };
  if (!C.on() || !(bet > 0)) return none;
  const guest = C.guest();
  if (L.t && C.now() - L.t > T.AWAY && L.n >= T.BEGIN && !guest && !L.wb) { L.wb = T.WB_PLAYS; L.wp = T.WB_CAP; L.t = C.now(); dirty = true; } // back after a week
  const boost = (target, cap, tag) => (cap > 0 ? { W: Math.max(1, target / Math.max(0.5, rtp)), cap: Math.min(cap, T.BOOST_X * bet), tag } : none);
  if (L.w > 0 && bet >= T.BITE_MIN && (bet >= T.BITE_X * usual() || bet >= T.BITE_WINS * L.w)) return { W: T.BITE_W, cap: Infinity, tag: 'bite' };
  if (guest) return none;
  if (L.c > 0 && bet <= Math.max(T.BEGIN_MAX_BET, usual() * 1.5)) return boost(T.CB_RTP, L.cb, 'comeback');
  if (L.n < T.RAMP_END && L.p < T.BEGIN_CAP && bet <= T.BEGIN_MAX_BET) {
    const f = L.n < T.BEGIN ? 1 : 1 - (L.n - T.BEGIN) / (T.RAMP_END - T.BEGIN); // 1 -> 0 over the ramp
    const target = rtp + (T.BEGIN_RTP - rtp) * f;
    return boost(target, T.BEGIN_CAP - L.p, L.n < T.BEGIN ? 'beginner' : 'ramp');
  }
  if (L.wb > 0 && bet <= T.BEGIN_MAX_BET) return boost(T.WB_RTP, L.wp, 'welcome');
  return none;
}

// After the round: what was bet in all and what came back, and the tag want() gave at the start of it.
export function done(bet, back, tag = 'house') {
  if (!C.on() || !(bet > 0)) return;
  const now = C.now(), gain = back - bet;
  L.t = now; L.n++; L.b += bet; L.w += gain;
  if (tag === 'beginner' || tag === 'ramp') L.p += gain;
  else if (tag === 'comeback') { L.c = Math.max(0, L.c - 1); L.cb = Math.max(0, L.cb - Math.max(0, gain)); if (!L.cb) L.c = 0; }
  else if (tag === 'welcome') { L.wb = Math.max(0, L.wb - 1); L.wp = Math.max(0, L.wp - Math.max(0, gain)); if (!L.wp) L.wb = 0; }
  const big = bet >= T.BITE_MIN && bet >= T.BITE_X * usual();
  if (gain < 0 && (tag === 'bite' || big) && !C.guest()) { L.c = T.CB_PLAYS; L.cb = Math.min(T.CB_MAX, -gain * T.CB_SHARE); }
  L.a = L.a ? L.a + (bet - L.a) * T.AVG_K : bet;
  dirty = true;
}

// a line for the admin console
export function describe(o) {
  const s = o || L;
  const st = s.c > 0 ? `comeback (${s.c} plays, $${Math.round(s.cb).toLocaleString('en-US')} left)` : s.n < T.BEGIN && s.p < T.BEGIN_CAP ? 'beginner' : s.n < T.RAMP_END && s.p < T.BEGIN_CAP ? 'ramp' : s.wb > 0 ? 'welcome back' : 'house';
  const usd = (v) => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
  return `${s.n} plays, ${usd(s.b)} bet, ${usd(s.w)} net at the casino, usual bet ${usd(s.a)}, beginner wins ${usd(s.p)} of ${usd(T.BEGIN_CAP)}: ${st}`;
}
