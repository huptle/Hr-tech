/* eslint-disable -- static UI scripts, not part of the Next.js app */
/* NUI-3: invite-only HR accounts.
   - Platform > Roles and access: admins list HR users, add a user (temporary password shown once), reset a password
   - Account menu: "Change password" for everyone */
(() => {
const {S,$,esc,btn,card,open,close,toast,actions:A,hooks,modules} = HX;
const api = () => window.HuptleAPI;
const isAdmin = () => !!(S.live && S.live.user && S.live.user.isAdmin);

const usersCard = () => card('HR users', isAdmin()
  ? `<div class="toolbar">${btn('+ Add HR user','user-new','','pri')}<span class="muted">Accounts are invite-only. New users get a temporary password and change it after signing in.</span></div><div id="nui-users"><div class="empty">Loading…</div></div>`
  : '<p class="muted">Only an admin can add or reset HR users.</p>');

async function loadUsers() {
  const box = $('#nui-users'); if (!box) return;
  try {
    const { users } = await api().get('/api/v1/users');
    box.innerHTML = HX.table(['Name','Email','Designation','Access','Added',''], users.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td>${esc(u.designation)}</td><td>${HX.pill(u.isAdmin ? 'Admin' : 'HR', u.isAdmin ? 'good' : '')}</td><td class="muted">${esc(String(u.createdAt).slice(0,10))}</td><td>${btn('Reset password','user-reset',u.id + '|' + u.email,'sm')}</td></tr>`));
  } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}

/* show a temporary password once, with a copy button */
const showTemp = (email, pw) => {
  open(`<h2>Temporary password</h2><p>Share this privately with <b>${esc(email)}</b>. It is shown only once. They should change it after signing in (account menu → Change password).</p>
    <div class="letter" id="nui-pw" style="font-size:18px;letter-spacing:1px">${esc(pw)}</div>
    <div class="foot"><button class="btn" data-act="close">Done</button><button class="btn pri" data-act="pw-copy">Copy</button></div>`);
};
A['pw-copy'] = () => navigator.clipboard?.writeText($('#nui-pw').textContent).then(() => toast('Copied'), () => toast('Could not copy'));

A['user-new'] = () => {
  open(`<h2>Add HR user</h2><form id="userform">
    <label class="f">Full name<input name="name" required maxlength="120"></label>
    <label class="f">Work email<input name="email" type="email" required maxlength="160"></label>
    <label class="f">Designation<input name="designation" maxlength="80" value="HR Manager"></label>
    <label class="f" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="isAdmin" style="width:auto"> Admin (can add users)</label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Add user</button></div></form>`);
  $('#userform').onsubmit = async e => {
    e.preventDefault();
    const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    const v = Object.fromEntries(new FormData(e.target)); v.isAdmin = !!v.isAdmin;
    try { const r = await api().post('/api/v1/users', v); showTemp(r.user.email, r.tempPassword); loadUsers(); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};

A['user-reset'] = async arg => {
  const [id, email] = arg.split('|');
  if (!confirm(`Reset the password for ${email}? Their current password stops working.`)) return;
  try { const r = await api().post(`/api/v1/users/${encodeURIComponent(id)}/reset-password`); showTemp(r.email, r.tempPassword); }
  catch (e) { toast(e.message); }
};

A['pw-change'] = () => {
  open(`<h2>Change password</h2><form id="pwform">
    <label class="f">Current password<input name="current" type="password" required autocomplete="current-password"></label>
    <label class="f">New password<input name="next" type="password" required minlength="8" autocomplete="new-password"></label>
    <label class="f">Repeat new password<input name="again" type="password" required minlength="8" autocomplete="new-password"></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Change password</button></div></form>`);
  $('#pwform').onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if (v.next !== v.again) return toast('The new passwords do not match');
    try { await api().post('/api/v1/auth/password', { current: v.current, next: v.next }); close(); toast('Password changed'); }
    catch (err) { toast(err.message); }
  };
};

/* add the live users card above the (still sample) permission matrix */
const platform = modules.find(m => m.id === 'platform');
if (platform) {
  const matrix = platform.tabs[1][1];
  platform.tabs[1][1] = () => usersCard() + '<div style="height:16px"></div>' + matrix().replace('Permission matrix', 'Permission matrix · preview, not enforced yet');
}
hooks.push((animate, view, key) => { if (key === 'platform:1' && isAdmin()) loadUsers(); });
})();
