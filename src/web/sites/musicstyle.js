// The extra CSS of Cornfield Loops (.cl), Spudify (.sp) and BETtendorf (.bt): the parts the site kit (src/web/kit.js,
// social.css) doesn't have (the step grid, the player bar, the odds buttons). Put into the page once, on first use.
let done = false;
export function musicStyle() {
  if (done) return; done = true;
  const s = document.createElement('style'); s.id = 'musicStyle'; s.textContent = CSS; document.head.append(s);
}
const CSS = `
/* ---------- Cornfield Loops ---------- */
.cl .clLogo { display: flex; align-items: center; gap: 8px; font: 800 26px/1 'Barlow Condensed', sans-serif; letter-spacing: 1px; color: var(--wk-accent); text-transform: uppercase; }
.cl .clLogo i { font-style: normal; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 8px; background: linear-gradient(160deg, #ffd84a, #c98a00); color: #2a3a12; font-size: 20px; box-shadow: inset 0 -3px 0 rgba(0,0,0,.25); }
.cl .clLogo em { font-style: normal; color: var(--wk-fg); font-weight: 400; }
.cl .clTop { display: grid; grid-template-columns: auto 1fr; gap: 10px 14px; align-items: center; }
.cl .clPlay { width: 64px; height: 64px; border-radius: 50%; border: 0; background: var(--wk-accent); color: var(--wk-accent-fg); font-size: 26px; box-shadow: 0 3px 0 rgba(0,0,0,.4); }
.cl .clPlay.on { background: #e5484d; color: #fff; }
.cl .clKnobs { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px 14px; }
.cl .clKnob { display: grid; gap: 2px; font-size: 13px; letter-spacing: 1px; text-transform: uppercase; color: var(--wk-muted); }
.cl .clKnob b { color: var(--wk-fg); font-size: 18px; letter-spacing: 0; }
.cl .clKnob input[type=range] { width: 100%; accent-color: var(--wk-accent); }
.cl .clGrid { display: grid; grid-template-columns: minmax(64px, 96px) repeat(16, minmax(0, 1fr)); gap: 3px; align-items: center; user-select: none; }
.cl .clLab { display: grid; align-content: center; gap: 1px; font-size: 14px; font-weight: 700; line-height: 1.05; padding-right: 4px; overflow: hidden; }
.cl .clLab select { font-size: 12px; background: rgba(0,0,0,.35); color: var(--wk-fg); border: 1px solid var(--wk-line); border-radius: 3px; padding: 1px 2px; max-width: 100%; }
.cl .clStep { height: 40px; border-radius: 4px; border: 1px solid var(--wk-line); background: rgba(255,255,255,.05); padding: 0; }
.cl .clStep.q { background: rgba(255,255,255,.1); }
.cl .clStep.on { background: var(--row, var(--wk-accent)); border-color: transparent; box-shadow: inset 0 -3px 0 rgba(0,0,0,.25); }
.cl .clStep.ph { outline: 2px solid #fff; outline-offset: -2px; }
.cl .clStep.on.ph { filter: brightness(1.4); }
.cl .clNums { display: contents; }
.cl .clNum { text-align: center; font-size: 11px; color: var(--wk-muted); }
.cl .clSaved .wkRow { padding: 8px 12px; }
.cl .clSmall { display: flex; gap: 6px; }
.cl .clSmall button { border: 1px solid var(--wk-line); background: rgba(0,0,0,.25); border-radius: 4px; padding: 5px 10px; font-size: 15px; }
@media (max-width: 520px) {
  .cl .clGrid { grid-template-columns: 50px repeat(16, minmax(0, 1fr)); gap: 2px; }
  .cl .clLab { font-size: 11px; }
  .cl .clLab select { font-size: 10px; }
  .cl .clStep { height: 24px; border-radius: 3px; }
  .cl .clLab select { padding: 0; }
  .cl .clPlay { width: 54px; height: 54px; }
}
/* ---------- Spudify ---------- */
.wk.sp { padding-bottom: 86px; } /* (scoped: a bare .sp also hit the yellow bar under the minimap, #bars .bar.sp) */
.sp .spLogo { display: flex; align-items: center; gap: 9px; font: 800 28px/1 'Barlow Condensed', sans-serif; color: var(--wk-fg); letter-spacing: .5px; }
.sp .spLogo i { width: 34px; height: 34px; border-radius: 50% 46% 52% 44%; background: radial-gradient(circle at 35% 30%, #f2b97a, #a8662a 70%); position: relative; box-shadow: inset -3px -4px 0 rgba(0,0,0,.2); }
.sp .spLogo i::after { content: ''; position: absolute; inset: 9px 7px; border-top: 3px solid #2a1638; border-bottom: 3px solid #2a1638; border-radius: 50%; transform: rotate(-12deg); }
.sp .spCover { width: 50px; height: 50px; border-radius: 6px; display: grid; place-items: center; font-size: 22px; color: rgba(255,255,255,.9); box-shadow: 0 2px 6px rgba(0,0,0,.4); }
.sp .spBtn { width: 40px; height: 40px; border-radius: 50%; border: 0; background: var(--wk-accent); color: var(--wk-accent-fg); font-size: 16px; flex: none; }
.sp .spMeta { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 14px; color: var(--wk-muted); }
.sp .spMeta a, .sp .spLink { color: var(--wk-fg); text-decoration: underline; cursor: pointer; background: none; border: 0; padding: 0; font-size: 14px; }
.sp .spRow.on { border-color: var(--wk-accent); background: color-mix(in srgb, var(--wk-accent) 14%, var(--wk-card)); }
.sp .spNow { position: fixed; left: 0; right: 0; bottom: 0; z-index: 5; display: grid; grid-template-columns: auto 1fr auto; gap: 4px 12px; align-items: center; padding: 10px max(16px, 4vw); background: #1a0f24; border-top: 2px solid var(--wk-accent); }
.sp .spNow .wkBar { grid-column: 1 / -1; height: 5px; }
.sp .spNow small { color: var(--wk-muted); display: block; font-size: 13px; }
.sp .spNow b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sp .spEq { display: flex; align-items: end; gap: 2px; height: 26px; }
.sp .spEq i { width: 4px; background: var(--wk-accent); border-radius: 2px; height: 30%; transition: height .12s; }
.sp .spPaid { color: #7cf29a; }
.sp .spHero { display: grid; gap: 4px; padding: 18px; border-radius: 10px; background: linear-gradient(135deg, #7b2ff7, #f15a24); color: #fff; }
.sp .spHero b { font-size: 26px; line-height: 1.05; }
/* ---------- BETtendorf ---------- */
.bt .btLogo { font: 900 30px/1 'Barlow Condensed', sans-serif; letter-spacing: .5px; color: var(--wk-fg); text-transform: uppercase; }
.bt .btLogo span { color: var(--wk-accent); }
.bt .btGame { display: grid; gap: 6px; background: var(--wk-card); border: 1px solid var(--wk-line); border-radius: 6px; padding: 10px 12px; }
.bt .btHd { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; color: var(--wk-muted); letter-spacing: .5px; text-transform: uppercase; }
.bt .btHd .live { color: #ff5a5f; font-weight: 700; }
.bt .btTeams { display: grid; grid-template-columns: 1fr auto 74px auto; gap: 6px 8px; align-items: center; }
.bt .btGame.isLive { border-color: rgba(255,90,95,.55); }
.bt .btPct { display: grid; gap: 3px; }
.bt .btPct b { font: 800 18px/1 'Barlow Condensed', sans-serif; text-align: right; }
.bt .btPct i { display: block; height: 4px; border-radius: 2px; background: rgba(255,255,255,.12); overflow: hidden; }
.bt .btPct i span { display: block; height: 100%; background: var(--wk-accent); transition: width .6s; }
.bt .btTotRow { display: flex; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid var(--wk-line); padding-top: 6px; }
.bt .btTot { font-size: 14px; color: var(--wk-muted); }
.bt .btOU { display: flex; gap: 6px; }
.bt .btChart { display: grid; gap: 2px; }
.bt .btChart small, .bt .btWait { font-size: 11px; color: var(--wk-muted); letter-spacing: .4px; text-transform: uppercase; }
.bt .btChart svg { width: 100%; height: 46px; }
.bt .btChart .mid { stroke: rgba(255,255,255,.15); stroke-dasharray: 3 3; }
.bt .btChart .ln { fill: none; stroke: var(--wk-accent); stroke-width: 2; vector-effect: non-scaling-stroke; }
.bt .btChart .dot { fill: var(--wk-accent); }
.bt .btMoved { display: flex; justify-content: space-between; align-items: center; gap: 8px; color: #ffb4b4; font-size: 14px; }
.bt .btTeam { font-size: 17px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bt .btTeam small { font-weight: 400; color: var(--wk-muted); font-size: 12px; margin-left: 4px; }
.bt .btScore { font: 800 22px/1 'Barlow Condensed', sans-serif; min-width: 30px; text-align: right; }
.bt .btOdd { min-width: 74px; border: 1px solid var(--wk-line); background: rgba(0,0,0,.25); border-radius: 4px; padding: 5px 8px; font-size: 16px; font-weight: 700; color: var(--wk-accent); display: grid; line-height: 1.05; text-align: center; }
.bt .btOdd small { font-size: 11px; font-weight: 400; color: var(--wk-muted); }
.bt .btOdd.on { background: var(--wk-accent); color: var(--wk-accent-fg); border-color: var(--wk-accent); }
.bt .btOdd.on small { color: inherit; }
.bt .btOdd:disabled { opacity: .35; cursor: not-allowed; }
.bt .btSlip { position: sticky; top: 0; z-index: 3; border-left-color: #ffd23f; box-shadow: 0 6px 18px rgba(0,0,0,.45); }
.bt .btLeg { display: flex; justify-content: space-between; gap: 8px; align-items: center; font-size: 15px; }
.bt .btLeg button { border: 0; background: none; color: var(--wk-muted); font-size: 18px; }
.bt .btLeg .w { color: #7cf29a; } .bt .btLeg .l { color: #ff6b6b; }
.bt .btSum { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; }
.bt .btSum .wkInput { max-width: 160px; }
.bt .btBet { display: grid; gap: 4px; background: var(--wk-card); border: 1px solid var(--wk-line); border-radius: 6px; padding: 10px 12px; }
.bt .btBet.won { border-color: #2f9e5b; } .bt .btBet.lost { opacity: .7; }
@media (max-width: 520px) { .bt .btOdd { min-width: 58px; font-size: 15px; } .bt .btTeam { font-size: 15px; } .bt .btTeams { grid-template-columns: 1fr auto 54px auto; } }
`;
