// Main menu Account panel: make an account (name + password) from your guest progress, sign in to one, change the
// password or sign out. The Firebase side is in net.js; nothing here keeps or logs a password.
import { net, account, createAccount, signInAccount, changePassword, signOutAccount, validAccountName, nameTaken } from './net.js';

const MSG = {
  offline: "Accounts need the online server, and it can't be reached right now. Try again in a moment.",
  'auth/network-request-failed': "Couldn't reach the server. Check your connection and try again.",
  'bad-name': 'Account names are 3 to 16 letters, numbers or underscores (no spaces).',
  'auth/email-already-in-use': 'That account name is taken. Try another one.',
  'auth/credential-already-in-use': 'That account name is taken. Try another one.',
  'auth/weak-password': 'That password is too short: use at least 6 characters.',
  'auth/invalid-credential': 'Wrong account name or password.',
  'auth/invalid-login-credentials': 'Wrong account name or password.',
  'auth/wrong-password': 'Wrong password.',
  'auth/user-not-found': 'There is no account with that name.',
  'auth/invalid-email': 'Account names are 3 to 16 letters, numbers or underscores (no spaces).',
  'auth/too-many-requests': 'Too many tries. Wait a minute, then try again.',
  'auth/operation-not-allowed': "Accounts aren't switched on for this server yet. Ask the game's admin, and play as a guest for now.",
  'auth/admin-restricted-operation': "Accounts aren't switched on for this server yet. Ask the game's admin, and play as a guest for now.",
  'auth/provider-already-linked': 'This guest already has an account.',
  'auth/requires-recent-login': 'Please sign in again first.',
  'signed-in': 'Sign out first to make a new account.',
};
const say = (e) => MSG[e && e.code] || "Something went wrong. Try again in a moment." + (e && e.code ? ` (${e.code})` : '');

// ctx: { root, sound(name), created(name) (a new account: name yourself after it, open the character creator),
//        signedIn(name) (about to reload into the account), changed() (the button label) }
export function initAccount(ctx) {
  const R = ctx.root, form = R.querySelector('.acForm'), status = R.querySelector('.acStatus'), err = R.querySelector('.acErr'), hint = R.querySelector('.acHint');
  const go = R.querySelector('.acGo'), tabs = R.querySelector('.acTabs'), signed = R.querySelector('.acSigned'), oldL = R.querySelector('.acOld'), confL = R.querySelector('.acConfirm'); // (kept: the panel borrows these nodes)
  const f = (n) => form.elements[n];
  let mode = 'create', busy = false;
  function show(m = mode, need = '') {
    const a = account(); mode = a.guest ? (m === 'change' ? 'create' : m) : m === 'change' ? 'change' : 'signed';
    R.dataset.mode = mode;
    status.textContent = !net.online ? MSG.offline
      : a.guest ? "Make an account (or sign in) to play. It keeps your progress safe and lets you play from anywhere."
      : `Signed in as ${a.name}.`;
    if (need && a.guest && net.online) status.textContent = need;
    tabs.hidden = !a.guest || !net.online; signed.hidden = a.guest || mode === 'change';
    form.hidden = !net.online || mode === 'signed';
    for (const b of tabs.querySelectorAll('button')) { b.classList.toggle('on', b.dataset.ac === mode); b.setAttribute('aria-selected', b.dataset.ac === mode); }
    oldL.hidden = mode !== 'change';
    confL.hidden = mode === 'signin';
    f('user').closest('label').hidden = mode === 'change';
    f('pw').closest('label').firstChild.textContent = mode === 'change' ? 'New password' : 'Password';
    f('pw').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
    go.textContent = mode === 'signin' ? 'Sign in' : mode === 'change' ? 'Save password' : 'Create account';
    hint.textContent = mode === 'create' ? 'Account name: 3 to 16 letters, numbers or underscores. Password: at least 6 characters.' : mode === 'change' ? 'At least 6 characters.' : '';
    err.textContent = '';
    ctx.changed(a);
  }
  tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.ac !== mode) { ctx.sound('click'); show(b.dataset.ac); f('user').focus(); } });
  R.querySelector('.acChange').addEventListener('click', () => { ctx.sound('confirm'); show('change'); f('old').focus(); });
  R.querySelector('.acOut').addEventListener('click', async () => {
    if (busy) return; busy = true; ctx.sound('back');
    try { await signOutAccount(); location.reload(); } catch (e) { err.textContent = say(e); busy = false; }
  });
  // quick availability check while you type a new name
  let checkT = 0;
  f('user').addEventListener('input', () => {
    clearTimeout(checkT); err.textContent = '';
    if (mode !== 'create') return;
    const n = f('user').value.trim();
    if (n && !validAccountName(n)) { err.textContent = MSG['bad-name']; return; }
    if (n) checkT = setTimeout(() => nameTaken(n).then((t) => { if (t && f('user').value.trim() === n) err.textContent = MSG['auth/email-already-in-use']; }).catch(() => {}), 450);
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const name = f('user').value.trim(), pw = f('pw').value, pw2 = f('pw2').value, old = f('old').value;
    const bad = (t) => { err.textContent = t; ctx.sound('error'); };
    if (mode !== 'change' && !validAccountName(name)) return bad(mode === 'signin' && name ? MSG['auth/invalid-credential'] : MSG['bad-name']);
    if (mode === 'change' && !old) return bad('Type your current password.');
    if (mode !== 'signin' && pw.length < 6) return bad(MSG['auth/weak-password']);
    if (mode !== 'signin' && pw !== pw2) return bad("The two passwords don't match.");
    if (mode === 'signin' && !pw) return bad('Type your password.');
    busy = true; go.disabled = true; err.textContent = ''; go.textContent = mode === 'signin' ? 'Signing in…' : mode === 'change' ? 'Saving…' : 'Creating…';
    try {
      if (mode === 'create') { await createAccount(name, pw); form.reset(); ctx.sound('confirm'); show('signed'); ctx.created(name); }
      else if (mode === 'signin') { await signInAccount(name, pw); ctx.sound('confirm'); ctx.signedIn(account().name || name); location.reload(); return; }
      else { await changePassword(old, pw); form.reset(); ctx.sound('confirm'); show('signed'); status.textContent += ' Password changed.'; }
    } catch (ex) { show(mode); bad(say(ex)); f(mode === 'change' ? 'old' : 'pw').value = ''; }
    busy = false; go.disabled = false; if (mode !== 'signed') go.textContent = mode === 'signin' ? 'Sign in' : mode === 'change' ? 'Save password' : 'Create account';
  });
  return { show, account };
}
