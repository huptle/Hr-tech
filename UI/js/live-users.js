/* NUI-3: invite-only HR accounts.
   - Platform > Roles and access: admins list HR users, add a user (temporary password shown once), reset a password
   - Account menu: "Change password" for everyone */
(() => {
const {S,$,esc,btn,card,open,close,toast,actions:A,hooks,modules} = HX;
const api = () => window.HuptleAPI;
const isAdmin = () => !!(S.live && S.live.user && S.live.user.isAdmin);

const usersCard = () => card('Users and roles', isAdmin() /* NUI-47 */
  ? `<div class="toolbar">${btn('+ Invite by email','invite-new','','pri')}${btn('Add with temporary password','user-new')}<span class="muted">Accounts are invite-only. An invite sends a one-time link (7 days); the person sets their own password.</span></div><div id="nui-users"><div class="empty">Loading…</div></div><h3 style="margin-top:18px">Invitations</h3><div id="nui-invites"><div class="empty">Loading…</div></div>` /* NUI-15 */
  : '<p class="muted">Only an admin can add or reset HR users.</p>');

async function loadUsers() {
  const box = $('#nui-users'); if (!box) return;
  try {
    const { users, roles = ['Admin','HR','Manager','Employee'] } = await api().get('/api/v1/users');
    /* NUI-47: the role decides what each person sees and can do (checked on the server too) */
    box.innerHTML = '<p class="muted">Employee: own records only. Manager: also approves their direct reports. HR: everyone, no payroll run. Admin: everything.</p>' + HX.table(['Name','Email','Designation','Role','Added',''], users.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td>${esc(u.designation)}</td><td><select data-in="user-role" data-id="${esc(u.id)}" aria-label="Role for ${esc(u.name)}">${roles.map(r => `<option ${r === u.access ? 'selected' : ''}>${r}</option>`).join('')}</select></td><td class="muted">${esc(String(u.createdAt).slice(0,10))}</td><td>${btn('Reset password','user-reset',u.id + '|' + u.email,'sm')}</td></tr>`));
  } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}

/* NUI-15: personal invites (one-time link, emailed when the server has a mailbox set up) */
const fmtDay = d => new Date(d).toLocaleDateString('en-GB', {day:'numeric', month:'short'});
async function loadInvites() {
  const box = $('#nui-invites'); if (!box) return;
  try {
    const { invites, mailConfigured } = await api().get('/api/v1/invites');
    S.mailOn = mailConfigured;
    box.innerHTML = (mailConfigured ? '' : '<p class="muted">Email is not set up on this server yet, so share each invite link yourself.</p>')
      + (invites.length ? HX.table(['Email','Name','Status','Sent','Expires',''], invites.map(i => `<tr><td>${esc(i.email)}</td><td>${esc(i.name)}</td><td>${HX.pill(i.status, i.status === 'Joined' ? 'good' : i.status === 'Pending' ? 'warn' : '')}</td><td class="muted">${fmtDay(i.sentAt)}</td><td class="muted">${i.status === 'Pending' ? fmtDay(i.expiresAt) : ''}</td>
        <td style="white-space:nowrap">${i.status === 'Joined' ? '' : btn(i.status === 'Pending' ? 'Resend' : 'Send again','invite-resend',i.id,'sm')}${i.status === 'Pending' ? ' ' + btn('Cancel','invite-cancel',i.id,'sm danger') : ''}</td></tr>`)) : '<div class="empty">No invitations yet.</div>');
  } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
const inviteDone = r => {
  const head = r.emailed ? `<p>Invite email sent to <b>${esc(r.email)}</b>. You can also share the link yourself:</p>`
    : `<p>${r.emailError ? esc(r.emailError) : 'Email is not set up on this server yet.'} Send this personal link to <b>${esc(r.email)}</b> yourself (WhatsApp or mail). It works once and expires in 7 days.</p>`;
  open(`<h2>${r.emailed ? 'Invite sent' : 'Invite link ready'}</h2>${head}<div class="letter" id="nui-link" style="word-break:break-all;font-size:13px">${esc(r.link)}</div>
    <div class="foot"><button class="btn" data-act="close">Done</button><button class="btn pri" data-act="link-copy">Copy link</button></div>`);
  loadInvites();
};
A['link-copy'] = () => navigator.clipboard?.writeText($('#nui-link').textContent).then(() => toast('Link copied'), () => toast('Could not copy'));
A['invite-new'] = () => {
  open(`<h2>Invite by email</h2><form id="invform">
    <label class="f">Email<input name="email" type="email" required maxlength="160" placeholder="name@company.com"></label>
    <label class="f">Name (optional)<input name="name" maxlength="120"></label>
    <label class="f">Role<select name="access"><option>Employee</option><option>Manager</option><option>HR</option></select></label><!-- NUI-47 -->
    <p class="muted">The link works once and expires in 7 days. Admin access can be given after they join.</p>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Send invite</button></div></form>`);
  $('#invform').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    const v = Object.fromEntries(new FormData(e.target));
    try { inviteDone(await api().post('/api/v1/invites', v)); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
A['invite-resend'] = async id => {
  try { inviteDone(await api().post(`/api/v1/invites/${encodeURIComponent(id)}/resend`, {})); }
  catch (e) { toast(e.message); }
};
A['invite-cancel'] = async id => {
  if (!confirm('Cancel this invite? Its link stops working.')) return;
  try { await api().post(`/api/v1/invites/${encodeURIComponent(id)}/cancel`, {}); toast('Invite cancelled'); loadInvites(); }
  catch (e) { toast(e.message); }
};

/* show a temporary password once, with a copy button */
const showTemp = (email, pw) => {
  open(`<h2>Temporary password</h2><p>Share this privately with <b>${esc(email)}</b>. It is shown only once. They should change it after signing in (account menu → Change password).</p>
    <div class="letter" id="nui-pw" style="font-size:18px;letter-spacing:1px">${esc(pw)}</div>
    <div class="foot"><button class="btn" data-act="close">Done</button><button class="btn pri" data-act="pw-copy">Copy</button></div>`);
};
A['pw-copy'] = () => navigator.clipboard?.writeText($('#nui-pw').textContent).then(() => toast('Copied'), () => toast('Could not copy'));

A['user-new'] = () => {
  open(`<h2>Add user</h2><form id="userform">
    <label class="f">Full name<input name="name" required maxlength="120"></label>
    <label class="f">Work email<input name="email" type="email" required maxlength="160"></label>
    <label class="f">Designation<input name="designation" maxlength="80" value="HR Manager"></label>
    <label class="f">Role<select name="access"><option>Employee</option><option>Manager</option><option>HR</option><option>Admin</option></select></label><!-- NUI-47 -->
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Add user</button></div></form>`);
  $('#userform').onsubmit = async e => {
    e.preventDefault();
    const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    const v = Object.fromEntries(new FormData(e.target)); v.isAdmin = v.access === 'Admin';
    try { const r = await api().post('/api/v1/users', v); showTemp(r.user.email, r.tempPassword); loadUsers(); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};

/* NUI-47: change a person's role */
HX.inputs['user-role'] = async (v, el, type) => {
  if (type !== 'change') return;
  try { await api().patch(`/api/v1/users/${encodeURIComponent(el.dataset.id)}`, { access: v }); toast(`Role changed to ${v}`); }
  catch (e) { toast(e.message); loadUsers(); }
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
  platform.tabs[1][1] = () => usersCard() + '<div style="height:16px"></div>' + matrix().replace('Permission matrix', 'Permission matrix · the server enforces the default rules; changes here are not saved yet') /* NUI-47 */;
}
hooks.push((animate, view, key) => { if (key === 'platform:1' && isAdmin()) { loadUsers(); loadInvites(); } }); /* NUI-15: invitations too */
})();
