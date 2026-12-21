/* eslint-disable -- static UI scripts, not part of the Next.js app */
/* NUI-1: connection between the new UI and the server (/api/v1 on the same address).
   - boot(): checks the real session and loads the signed-in user before the app starts
   - get()/post(): JSON calls; a 401 sends the user back to the sign-in page
   - screens that are not connected to a backend yet get a "Sample data" label */
window.HuptleAPI = (() => {
  const toLogin = () => location.replace('login.html');

  async function request(method, url, body) {
    let r;
    try {
      r = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw new Error('Cannot reach the server. Check your connection.');
    }
    if (r.status === 401) { toLogin(); throw new Error('Your session has ended. Please sign in again.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
    return j;
  }
  const get = url => request('GET', url);
  const post = (url, body) => request('POST', url, body);
  const patch = (url, body) => request('PATCH', url, body); /* NUI-47 */

  /* Screens connected to a real backend. Everything else shows the "Sample data" label. */
  /* NUI-2: Core HR Directory, Org chart and Letters (tabs 0-2) use Frappe HR */
  const LIVE = new Set(['core:0', 'core:1', 'core:2']);
  /* NUI-3: Platform > Roles and access (HR users card is live; the permission matrix is marked as preview) */
  LIVE.add('platform:1');

  /* NUI-4: live modules register a loader that runs at start (after employees are loaded) */
  const loaders = [];
  const register = fn => loaders.push(fn);

  /* NUI-2: live employees from Frappe HR; never stored in the browser (see LIVE_KEYS in core.js) */
  async function loadStaff() {
    const S = HX.S;
    try {
      const r = await get('/api/v1/employees');
      S.staff = r.people; S.liveError = null;
      if (r.meId) S.me = r.meId;
    } catch (e) {
      S.staff = []; S.liveError = e.message;
    }
  }
  const isLive = key => LIVE.has(key);
  /* NUI-4: screens that are partly live get their own note instead of "Sample data" */
  const PARTIAL = {};

  function markSample() {
    const style = document.createElement('style');
    style.textContent = '.nui-sample{display:inline-flex;gap:6px;align-items:center;margin:0 0 12px;padding:4px 10px;border-radius:999px;font-size:12px;background:var(--tint,#eef1f7);color:var(--ink-2,#555)}.nui-sample b{color:var(--ink,#222)}';
    document.head.appendChild(style);
    HX.hooks.push((animate, view, key) => {
      if (isLive(key) || view.querySelector('.nui-sample')) return;
      const note = PARTIAL[key] ? `<b>Partly live</b> ${HX.esc(PARTIAL[key])}` : '<b>Sample data</b> This screen is not connected to the backend yet.';
      view.insertAdjacentHTML('afterbegin', `<div class="nui-sample" role="note">${note}</div>`);
    });
  }

  async function boot() {
    const S = HX.S;
    let me;
    try {
      me = await get('/api/v1/me');
    } catch (e) {
      if (!/session/.test(e.message)) document.getElementById('view').innerHTML = `<div class="card" style="margin:24px">${HX.esc(e.message)}</div>`;
      return false;
    }
    const u = me.user;
    S.live = { user: u };
    /* the signed-in user; replaced by their employee record when Core HR is connected */
    S.self = { id: 'me', name: u.name || u.email, role: u.designation || '', dept: u.company || '', loc: '', pay: 0, email: u.email };
    S.me = 'me';
    /* NUI-47: the role comes from the account (checked again on the server); only an admin can preview other roles */
    S.realRole = u.role || (u.isAdmin ? 'Admin' : 'HR');
    S.viewRole = S.realRole;
    await loadStaff(); /* NUI-2 */
    await Promise.all(loaders.map(fn => fn())); /* NUI-4 */
    markSample();
    return true;
  }

  return { get, post, patch, boot, LIVE, PARTIAL, isLive, loadStaff, register };
})();
