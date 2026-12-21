// The welcome screen (Dain 2026-12-17: "the login screen is kind of confusing ... let them just make an account there
// rather than just making a name"). One box over the dimmed menu (#namePrompt) with two tabs:
//   New here: a player name + password makes the account at once (the guest's progress comes with it), and that name
//     is also the name other players see. Then the character creator opens.
//   I have an account: sign in (the page reloads into it).
// No guest play (Dain, 2026-12-21): with the server reachable and accounts on, main.js opens it on every launch while
// this browser is a guest (noLater: no Not now, no Esc), and making the account links the guest (same uid, same
// progress). With the server out of reach, or accounts switched off, it's just a name box ('name' mode), played solo.
import { net, account, createAccount, signInAccount, validAccountName, nameTaken } from './net.js';

const MSG = {
  'bad-name': 'Use 3 to 16 letters, numbers and underscores (no spaces).',
  taken: 'That name is taken. Try another one.',
  'auth/email-already-in-use': 'That name is taken. Try another one.',
  'auth/credential-already-in-use': 'That name is taken. Try another one.',
  'auth/weak-password': 'The password needs at least 6 characters.',
  'auth/invalid-credential': "That name and password don't match an account.",
  'auth/invalid-login-credentials': "That name and password don't match an account.",
  'auth/wrong-password': "That password isn't right.",
  'auth/user-not-found': 'There is no account with that name.',
  'auth/too-many-requests': 'Too many tries. Wait a minute, then try again.',
  'auth/network-request-failed': "Couldn't reach the server. Check your connection and try again.",
  'auth/provider-already-linked': 'This browser already has an account.',
  'signed-in': 'You are already signed in.',
};
const say = (e) => MSG[e && e.code] || 'Something went wrong. Try again in a moment.' + (e && e.code ? ` (${e.code})` : '');
// a name someone already uses in the game, made into a valid account name (spaces to _, anything else dropped)
const asAccount = (n) => String(n || '').trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);

// ctx: { sound(n), cleanName(n), randomName(), menu (the #menu element), focusMenu() }
export function initWelcome(ctx) {
  const f = document.getElementById('namePrompt'), $ = (s) => f.querySelector(s);
  const lead = $('.wlLead'), tabs = $('.wlTabs'), hint = $('.wlHint'), err = $('#nameErr'), go = $('.wlGo'), later = $('.wlLater'), foot = $('.wlFoot'), check = $('.wlCheck'), eye = $('.wlEye');
  const user = f.elements.user, pw = f.elements.pw, pw2 = f.elements.pw2, nameIn = $('#nameAsk');
  let mode = 'new', busy = false, done = null, opts = {};

  function show(m) {
    mode = m; f.dataset.mode = m; err.textContent = '';
    const acc = m !== 'name';
    tabs.hidden = !acc;
    for (const b of tabs.querySelectorAll('button')) { const on = b.dataset.w === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
    $('.wlUser').hidden = !acc; $('.wlName').hidden = acc; $('.wlPw').hidden = !acc; $('.wlPw2').hidden = m !== 'new';
    $('.wlUser .wlLab').textContent = m === 'in' ? 'Account name' : 'Player name';
    pw.autocomplete = m === 'in' ? 'current-password' : 'new-password';
    check.textContent = ''; check.className = 'wlCheck';
    lead.textContent = opts.need ? opts.need
      : m === 'name' ? (net.online ? 'Pick the name other players see above your head and in chat. You can change it later in Settings.' : "The online server can't be reached right now, so you'll play solo. Pick a name (you can change it later in Settings).")
      : m === 'new' ? 'Make a free account to play. It keeps your money, cars and homes, and you can sign in on any computer.'
      : 'Sign in with your account name and password.';
    hint.textContent = m === 'new' ? 'Your player name is the name everyone sees and the one you sign in with: 3 to 16 letters, numbers and underscores. Password: at least 6 characters.' : '';
    go.textContent = m === 'new' ? 'Create account' : m === 'in' ? 'Sign in' : 'OK';
    later.hidden = m === 'name' || opts.noLater; later.textContent = opts.laterText || 'Not now';
    foot.textContent = m === 'new' ? "Already have progress on this computer? It comes with you into the new account. Use a password you don't use anywhere else." : m === 'in' ? 'Forgot your password? Ask an admin in chat.' : '';
    if (m === 'new' && user.value) nameCheck();
  }
  tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.dataset.w === mode || busy) return; ctx.sound('click'); show(b.dataset.w); user.focus(); });
  eye.addEventListener('click', () => { const vis = pw.type === 'password'; pw.type = pw2.type = vis ? 'text' : 'password'; eye.textContent = vis ? 'Hide' : 'Show'; eye.setAttribute('aria-label', vis ? 'Hide password' : 'Show password'); });
  // as you type a new name: is it a valid name, is it free
  let checkT = 0, checkN = '';
  function nameCheck() {
    clearTimeout(checkT); err.textContent = ''; check.className = 'wlCheck'; check.textContent = '';
    if (mode !== 'new') return;
    const n = user.value.trim(); checkN = n;
    if (!n) return;
    if (!validAccountName(n)) { check.className = 'wlCheck bad'; check.textContent = /\s/.test(n) ? 'no spaces' : n.length < 3 ? 'too short' : 'only letters, numbers, underscores'; return; }
    check.textContent = 'checking…';
    checkT = setTimeout(() => nameTaken(n).then((t) => { if (checkN !== n || mode !== 'new') return; check.className = 'wlCheck ' + (t ? 'bad' : 'ok'); check.textContent = t ? 'taken' : '✓ free'; }).catch(() => { check.textContent = ''; }), 400);
  }
  user.addEventListener('input', nameCheck);

  function close(result) {
    f.hidden = true; ctx.menu.classList.remove('asking'); busy = false; go.disabled = false;
    f.reset(); pw.type = pw2.type = 'password'; eye.textContent = 'Show';
    const d = done; done = null; opts = {};
    ctx.focusMenu(); d?.(result);
  }
  later.addEventListener('click', () => { if (busy) return; ctx.sound('back'); close(null); });
  f.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !later.hidden && !busy) { e.preventDefault(); e.stopPropagation(); ctx.sound('back'); close(null); } });
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); if (busy) return;
    const bad = (t) => { err.textContent = t; ctx.sound('error'); };
    if (mode === 'name') {
      const n = ctx.cleanName(nameIn.value);
      if (!n) return bad('Pick a name (1 to 16 letters or numbers).');
      ctx.sound('confirm'); return close({ name: n });
    }
    const n = user.value.trim(), p = pw.value;
    if (!validAccountName(n)) return bad(mode === 'in' && n ? MSG['auth/invalid-credential'] : MSG['bad-name']);
    if (mode === 'new') {
      if (p.length < 6) return bad(MSG['auth/weak-password']);
      if (p !== pw2.value) return bad("The two passwords don't match.");
    } else if (!p) return bad('Type your password.');
    busy = true; go.disabled = true; err.textContent = ''; go.textContent = mode === 'new' ? 'Creating…' : 'Signing in…';
    try {
      if (mode === 'new') {
        if (!account().guest) throw Object.assign(new Error('signed-in'), { code: 'signed-in' });
        await createAccount(n, p);
        ctx.sound('confirm'); close({ name: n, created: true });
      } else {
        await signInAccount(n, p);
        ctx.sound('confirm');
        try { localStorage.setItem('tat-name', account().name || n); } catch { /* private mode */ }
        location.reload();
      }
    } catch (ex) {
      busy = false; go.disabled = false; go.textContent = mode === 'new' ? 'Create account' : 'Sign in';
      pw.value = ''; pw2.value = ''; bad(say(ex)); pw.focus();
    }
  });

  // open(o) -> Promise of { name, created? } or null (Not now). o: { accounts (show the account tabs), name (to prefill),
  // tab ('new' | 'in'), need (the lead line), noLater, laterText }
  function open(o = {}) {
    if (done) return new Promise((r) => { const d = done; done = (v) => { d(v); r(v); }; });
    opts = o;
    const acc = !!o.accounts && net.online && account().guest;
    user.value = asAccount(o.name); nameIn.value = o.name || ctx.randomName();
    show(acc ? o.tab || 'new' : 'name');
    f.hidden = false; ctx.menu.classList.add('asking');
    setTimeout(() => { const i = acc ? user : nameIn; i.focus(); i.select(); }, 0);
    return new Promise((r) => { done = r; });
  }
  return { open, active: () => !f.hidden };
}
