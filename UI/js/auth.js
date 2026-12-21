/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* Sign-in for the front-end demo.
   There is no server yet, so nothing here proves who someone is. When a backend exists, replace
   signIn() with a real call (Google and Microsoft single sign-on, or email and password) and let
   the server issue the session. Passwords are never stored. */
window.HuptleAuth = (() => {
  const KEY = 'huptle-session';
  /* NUI-1: the session is an httpOnly cookie set by the server; nothing about it is kept in localStorage */
  const get = () => (window.HX && HX.S.live && HX.S.live.user) || null;
  const signIn = async (email, password) => {
    const r = await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ email, password }) });
    if (r.ok) { try { localStorage.removeItem(KEY); } catch (e) {} return null; }
    const j = await r.json().catch(() => ({}));
    return j.error || 'Sign-in failed. Try again.';
  };
  const signOut = async () => { try { await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' }); } catch (e) {} location.replace('login.html'); };
  const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  return { get, signIn, signOut, validEmail };
})();

/* Inside the app: account menu on the avatar */
if (window.HX) {
  const { S, person, esc, av, icon, actions: A } = HX;
  const I = d => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICON = {
    user: 'M16 20v-2a4 4 0 0 0-8 0v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
    pay: 'M4 7h15v12H4zM4 7l11-3v3M16 13h.01',
    cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z',
    moon: 'M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z',
    out: 'M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M16 8l4 4-4 4M20 12H9',
    smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M8.500 14a4 4 0 0 0 7 0M9 9.500h.01M15 9.500h.01', /* NUI-17 */
  };
  const menu = () => document.getElementById('acct');
  const close = () => { menu()?.remove(); document.querySelector('.avbtn')?.setAttribute('aria-expanded', 'false'); };
  const item = (ic, label, act, arg = '') => `<button role="menuitem" class="mi" data-act="${act}" data-arg="${esc(arg)}">${I(ICON[ic])}<span>${label}</span></button>`;

  A.account = () => {
    if (menu()) return close();
    const me = person(S.me), s = HuptleAuth.get();
    const el = document.createElement('div');
    el.id = 'acct'; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'Account');
    el.innerHTML = `<div class="who">${av(me.name, true)}<span><b>${esc(me.name)}</b><small>${esc(me.role)} · ${esc(me.dept)}</small><small>${esc(s ? s.email : '')}</small></span></div>
      <div class="role">Your role: <b>${esc(S.realRole || S.viewRole)}</b>${S.realRole === 'Admin' && S.viewRole !== 'Admin' ? ` · previewing <b>${esc(S.viewRole)}</b>` : ''}</div><!-- NUI-47 -->
      <div class="sep"></div>
      ${item('user', 'My profile', 'profile', S.me)}
      ${S.viewRole === 'Admin' ? item('shield', 'Security and audit log', 'go', 'platform:3') : ''}
      ${item('shield', 'Change password', 'pw-change')}<!-- NUI-3 -->
      ${HX.hupiOn ? item('smile', HX.hupiOn() ? 'Hide Hupi' : 'Show Hupi', 'hupi-toggle') : ''}<!-- NUI-17 -->
      <div class="sep"></div>
      ${item('out', 'Sign out', 'signout')}`;
    document.body.appendChild(el);
    document.querySelector('.avbtn')?.setAttribute('aria-expanded', 'true');
    el.querySelector('.mi').focus();
  };
  A.signout = () => HuptleAuth.signOut();
  document.addEventListener('click', e => { if (menu() && !e.target.closest('#acct') && !e.target.closest('.avbtn')) close(); });
  document.addEventListener('click', e => { if (e.target.closest('#acct .mi')) setTimeout(close, 0); });
  document.addEventListener('keydown', e => {
    if (!menu()) return;
    if (e.key === 'Escape') { close(); document.querySelector('.avbtn')?.focus(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = [...menu().querySelectorAll('.mi')], i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  });
  window.addEventListener('hashchange', close);
}
