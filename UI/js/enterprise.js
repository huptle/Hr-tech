/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* Enterprise layer: role-based access, approval centre, audit trail, CSV export.
   Access rules here only shape the interface. Real enforcement must happen on a server. */
(() => {
const {S,$,esc,money,person,pill,btn,card,open,close,toast,save,refresh,actions:A,inputs:I,modules,hooks} = HX;
S.viewRole ||= 'Admin';

/* ---------- permissions, driven by the matrix on Platform > Roles and access ---------- */
const PERM = {view:0, edit:1, payroll:2, approve:3, salary:4, export:5};
const can = p => p === 'admin' ? S.viewRole === 'Admin' : !!S.perms[PERM[p]][1][S.roles.indexOf(S.viewRole)];
HX.can = can;
const deny = () => toast(`The ${S.viewRole} role does not have permission to do this`);

const GATED_ACTIONS = {
  edit:['emp-new','req-new','req-approve','cand-new','drop-cand','journey-new','shift','skill','drop-nine','pip-new','offer'],
  approve:['leave-set','claim-set','trip-ok','quick','approvals'],
  payroll:['pay-next','pay-reset','filing','settle'],
  export:['export','export-table','export-audit'],
  admin:['integ','perm','ai','reset'],
};
const GATED_SCREENS = { /* module: permission for every tab, or per tab index */
  platform:'admin', analytics:'view', payroll:{0:'payroll',2:'payroll'}, comp:{0:'salary',3:'salary'}, core:{0:'view',2:'salary'}, talent:'view', transitions:'view',
  leave:{1:'approve'}, expenses:{0:'approve'}, performance:{1:'edit'}, careers:{0:'edit',1:'edit'},
};

/* ---------- audit trail ---------- */
function log(what) {
  const at = new Date().toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
  S.audit.unshift(`${at} · ${person(S.me).name} (${S.viewRole}) · ${what}`);
  S.audit.length = Math.min(S.audit.length, 200);
  save();
}
HX.log = log;
const find = (list, id) => list.find(x => x.id == id) || {};
const DESCRIBE = {
  'leave-set': a => { const [id,s] = a.split(':'); return `${s} leave for ${person(find(S.leaves,id).emp)?.name}`; },
  'claim-set': a => { const [id,s] = a.split(':'); const c = find(S.claims,id); return `${s} ${c.cat} claim of ${money(c.amt)} for ${person(c.emp)?.name}`; },
  'trip-ok': i => `Approved trip to ${S.trips[i].to} for ${S.trips[i].who}`,
  'req-approve': i => `Approved requisition: ${S.reqs[i].role}`,
  'pay-next': () => `Advanced payroll to step ${Math.min(S.payStep + 1, 5)} of 5`,
  'pay-reset': () => 'Restarted the payroll run',
  filing: i => `Marked filed: ${S.filings[i][0]}`,
  'drop-cand': (id, stage) => `Moved candidate ${find(S.candidates,id).name} to ${stage}`,
  'drop-ticket': (id, status) => `Moved ticket ${id} to ${status}`,
  shift: a => `Changed shift for ${person(a.split(':')[0]).name}`,
};
for (const [name, describe] of Object.entries(DESCRIBE)) {
  const original = A[name]; if (!original) continue;
  A[name] = (...args) => { const what = describe(...args); original(...args); log(what); if (name === 'leave-set' || name === 'claim-set') refresh(); };
}

/* ---------- approval centre with bulk decisions ---------- */
let picked = new Set(), type = 'All', query = '';
const pendingItems = () => [
  ...S.leaves.filter(l => l.status === 'Pending' && l.emp !== S.me).map(l => ({key:'L'+l.id, /* NUI-4: not your own requests */ type:'Leave', name:person(l.emp).name, detail:`${l.type}, ${l.days} day(s) from ${l.from}`, act:'leave-set', yes:`${l.id}:Approved`, no:`${l.id}:Rejected`})),
  ...S.claims.filter(c => c.status === 'Pending' && c.emp !== S.me /* NUI-9: not your own */).map(c => ({key:'C'+c.id, type:'Expense', name:person(c.emp).name, detail:`${c.cat}, ${money(c.amt)} · ${c.note}`, act:'claim-set', yes:`${c.id}:Approved`, no:`${c.id}:Rejected`})),
  ...S.trips.map((t,i) => ({t,i})).filter(x => x.t.status === 'Pending' && x.t.emp !== S.me /* NUI-9 */).map(({t,i}) => ({key:'T'+i, type:'Travel', name:t.who, detail:`${t.to}, ${t.when}`, act:'trip-ok', yes:String(i)})),
];
const shown = () => pendingItems().filter(x => (type === 'All' || x.type === type) && (x.name + x.detail).toLowerCase().includes(query.toLowerCase()));
function drawCentre() {
  const box = $('#centre'); if (!box) return;
  const list = shown(), all = list.length && list.every(x => picked.has(x.key));
  box.innerHTML = list.length ? `<div class="tablewrap"><table><thead><tr><th><input type="checkbox" ${all ? 'checked' : ''} data-act="pick-all" aria-label="Select all"></th><th>Requester</th><th>Type</th><th>Details</th></tr></thead><tbody>${list.map(x =>
    `<tr><td><input type="checkbox" ${picked.has(x.key) ? 'checked' : ''} data-act="pick" data-arg="${x.key}" aria-label="Select ${esc(x.name)}"></td><td><b>${esc(x.name)}</b></td><td>${pill(x.type,'')}</td><td>${esc(x.detail)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No pending requests match</div>';
  const n = list.filter(x => picked.has(x.key)).length;
  $('#centre-count').textContent = `${n} of ${list.length} selected`;
  $('#bulk-yes').disabled = !n; $('#bulk-no').disabled = !n;
}
A.approvals = () => {
  picked = new Set(); type = 'All'; query = '';
  open(`<h2>Approval centre</h2><div class="toolbar"><input data-in="centre-q" placeholder="Search requester or detail" aria-label="Search requests"><select data-in="centre-type" aria-label="Request type">${['All','Leave','Expense','Travel'].map(t => `<option>${t}</option>`).join('')}</select></div>
    <div id="centre"></div><div class="foot"><span id="centre-count" class="muted" style="margin-right:auto"></span><button class="btn danger" id="bulk-no" data-act="bulk" data-arg="no">Reject selected</button><button class="btn pri" id="bulk-yes" data-act="bulk" data-arg="yes">Approve selected</button></div>`, 'modal wide');
  drawCentre();
};
I['centre-q'] = v => { query = v; drawCentre(); };
I['centre-type'] = v => { type = v; drawCentre(); };
A.pick = key => { picked.has(key) ? picked.delete(key) : picked.add(key); drawCentre(); };
A['pick-all'] = (_, el) => { shown().forEach(x => el.checked ? picked.add(x.key) : picked.delete(x.key)); drawCentre(); };
A.bulk = way => {
  if (!can('approve')) return deny();
  /* trips have no reject step yet, so a bulk rejection skips them */
  const chosen = shown().filter(x => picked.has(x.key) && x[way] !== undefined);
  const skipped = shown().filter(x => picked.has(x.key)).length - chosen.length;
  const before = structuredClone({leaves:S.leaves, leaveBal:S.leaveBal, claims:S.claims, trips:S.trips});
  chosen.forEach(x => A[x.act](x[way]));
  close();
  /* NUI-4: leave decisions are saved in the HR backend, so they cannot be undone here */
  /* NUI-9: the same for expense claims and travel requests */
  const final = window.HuptleAPI && chosen.some(x => (x.act === 'leave-set' && HuptleAPI.isLive('leave:1')) || ((x.act === 'claim-set' || x.act === 'trip-ok') && HuptleAPI.isLive('expenses:0')));
  if (final) { toast(`${chosen.length} request(s) ${way === 'yes' ? 'approved' : 'rejected'}${skipped ? `, ${skipped} travel skipped` : ''}. These decisions are final.`); return; }
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div'); t.className = 'toast undo';
  t.innerHTML = `<span>${chosen.length} request(s) ${way === 'yes' ? 'approved' : 'rejected'}${skipped ? `, ${skipped} travel skipped` : ''}</span><button>Undo</button>`;
  t.querySelector('button').onclick = () => { Object.assign(S, before); log(`Undid a bulk decision on ${chosen.length} request(s)`); refresh(); t.remove(); toast('Bulk decision undone'); };
  $('#toasts').append(t); setTimeout(() => t.remove(), 8000);
};

/* ---------- CSV export ---------- */
const csvCell = v => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g,'""')}"`; /* neutralise spreadsheet formulas */
function download(name, rows) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(csvCell).join(',')).join('\n')], {type:'text/csv'}));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
A['export-table'] = (_, el) => {
  const table = el.closest('.card').querySelector('table'), heads = [...table.tHead.rows[0].cells].map(c => c.textContent.trim());
  const keep = heads.map((h,i) => h && !['Action','Decision'].includes(h) ? i : -1).filter(i => i >= 0);
  const rows = [...table.tBodies[0].rows].map(r => keep.map(i => (r.cells[i]?.querySelector('.who b') || r.cells[i])?.textContent.trim() || ''));
  const title = el.closest('.card').querySelector('h3')?.firstChild.textContent.trim() || 'table';
  download(`huptle-${title.toLowerCase().replace(/[^a-z0-9]+/g,'-')}.csv`, [keep.map(i => heads[i]), ...rows]);
  log(`Exported "${title}" (${rows.length} rows)`);
};
A['export-audit'] = () => { download('huptle-audit-log.csv', [['Entry'], ...S.audit.map(a => [a])]); log('Exported the audit log'); refresh(); };

/* ---------- apply permissions ---------- */
for (const [perm, names] of Object.entries(GATED_ACTIONS)) names.forEach(name => {
  const original = A[name];
  if (original) A[name] = (...args) => can(perm) ? original(...args) : deny();
});
const payslip = A.payslip;
A.payslip = id => id === S.me || can('salary') ? payslip(id) : deny();
const profile = A.profile;
A.profile = id => {
  if (!can('view') && id !== S.me) return deny();
  profile(id);
  if (!can('salary') && id !== S.me) {
    document.querySelectorAll('.drawer .row').forEach(r => { if (r.textContent.startsWith('Annual salary')) r.remove(); });
    document.querySelectorAll('.drawer [data-act=payslip],.drawer [data-act=letter-for]').forEach(b => b.remove());
  }
};
/* Payslips: people without salary access still see their own payslip, and only theirs */
{ const tab = modules.find(m => m.id === 'payroll').tabs[1], full = tab[1];
  tab[1] = () => { if (can('salary')) return full(); const all = S.people; S.people = all.filter(p => p.id === S.me); try { return full(); } finally { S.people = all; } }; }
const need = (id, tab) => typeof GATED_SCREENS[id] === 'object' ? GATED_SCREENS[id][tab] : GATED_SCREENS[id];
const restricted = () => card('Access restricted', `<p class="muted">The <b>${esc(S.viewRole)}</b> role cannot open this screen. An administrator can change this under Platform, Roles and access.</p>`);
modules.forEach(m => {
  m.tabs.forEach((t,i) => { const render = t[1]; t[1] = () => !need(m.id,i) || can(need(m.id,i)) ? render() : restricted(); });
  const acts = m.actions;
  if (acts) m.actions = () => typeof GATED_SCREENS[m.id] === 'string' && !can(GATED_SCREENS[m.id]) ? '' : acts();
});

/* ---------- role switcher and screen extras ---------- */
/* NUI-47: only an admin sees this, to check what each role sees; everyone else simply has their own role */
HX.topExtra = () => S.realRole !== 'Admin' ? '' : `<label class="rolepick"><span>Preview as</span><select data-in="role" aria-label="Viewing as role">${S.roles.map(r => `<option ${r === S.viewRole ? 'selected' : ''}>${r}</option>`).join('')}</select></label>`;
I.role = v => { if (S.realRole !== 'Admin' || v === S.viewRole) return; S.viewRole = v; log(`Switched view to ${v}`); close(); refresh(true); };

hooks.push((animate, view) => {
  const home = (location.hash.slice(2) || 'home') === 'home';
  if (home) {
    const cta = view.querySelector('.cta');
    if (cta && can('approve')) cta.insertAdjacentHTML('beforeend', btn('Approval centre','approvals'));
    const bento = view.querySelector('.bento');
    if (bento && !can('approve') && view.querySelector('[data-act=home-view][data-arg=team].on')) {
      bento.innerHTML = '<div class="empty">Your role has no team approvals. Switch to "Me" for your own items.</div>';
      const em = view.querySelector('.hello h1 em'); if (em) em.textContent = 'No approvals assigned to your role.'; /* NUI-25: the greeting may live in Hupi */
    }
  }
  if (!can('export')) view.querySelectorAll('[data-act=export]').forEach(b => b.remove());
  else view.querySelectorAll('.card table:not(.roster):not(.matrix)').forEach(table => {
    const h = table.closest('.card').querySelector('h3');
    if (h && !h.querySelector('[data-act=export-table]')) h.insertAdjacentHTML('beforeend', '<button class="btn sm export" data-act="export-table">Export CSV</button>');
  });
  const audit = [...view.querySelectorAll('.card h3')].find(h => h.textContent.startsWith('Audit log'));
  if (audit) audit.insertAdjacentHTML('beforeend', '<button class="btn sm export" data-act="export-audit">Export CSV</button>');
});

/* ---------- email an announcement to everyone (HR and Admin) ---------- */
const emailOf = p => p.name.toLowerCase().replace(/ /g, '.') + '@example.com';
const TONES = ['Professional', 'Friendly', 'Brief'];
let draft = null;
function write(a, tone, variant) {
  const me = person(S.me), first = me.name.split(' ')[0], t = a.t, b = a.b;
  const v = variant % 2;
  if (tone === 'Friendly') return {
    subject: v ? `Save a moment for this: ${t}` : `Heads up: ${t}`,
    body: `Hi everyone,\n\n${v ? `Something worth putting in your diary: ${t}.` : `A quick note about ${t}.`}\n\n${b}\n\nQuestions? Just reply to this email and we will help.\n\nThanks,\n${first}`};
  if (tone === 'Brief') return {
    subject: t,
    body: `${t}.\n${b}\n\n${v ? 'Reply to this email with any questions.' : 'More details to follow.'}\n\n${me.name}`};
  return {
    subject: v ? `For your attention: ${t}` : `Announcement: ${t}`,
    body: `Dear colleagues,\n\n${v ? `Please note the following update: ${t}.` : `We would like to inform you about the following: ${t}.`}\n\n${b}\n\nPlease contact the People team if you have any questions.\n\nRegards,\n${me.name}\n${me.role}, Huptle`};
}
function emailModal() {
  const a = S.announcements[draft.i], n = S.people.length;
  close();
  open(`<h2>Email everyone</h2>
    <p class="muted">About: <b>${esc(a.t)}</b></p>
    <div class="row"><span class="grow"><b>To: all employees (${n})</b><small>Taken from the company email list</small></span></div>
    <details class="recips"><summary>Show ${n} recipients</summary><div>${S.people.map(p => `<span class="pill">${esc(emailOf(p))}</span>`).join(' ')}</div></details>
    <div class="tones" role="group" aria-label="Tone">${TONES.map(t => `<button class="btn sm ${t === draft.tone ? 'pri' : ''}" data-act="ann-tone" data-arg="${t}" aria-pressed="${t === draft.tone}">${t}</button>`).join('')}<button class="btn sm" data-act="ann-regen">Write another version</button></div>
    <label class="f">Subject<input data-in="ann-subject" value="${esc(draft.subject)}"></label>
    <label class="f">Message<textarea data-in="ann-body" rows="10">${esc(draft.body)}</textarea></label>
    <p class="hint">Demo: the draft is written from a template and nothing is actually sent. A real AI model and mail service can replace this later.</p>
    <div class="foot">${btn('Cancel', 'close')}${btn(`Send to ${n} people`, 'ann-send', '', 'pri')}</div>`, 'modal', 'wide');
}
A['ann-email'] = i => {
  if (!can('edit')) return deny();
  draft = {i: +i, tone: 'Professional', variant: 0};
  Object.assign(draft, write(S.announcements[draft.i], draft.tone, 0));
  emailModal();
};
A['ann-tone'] = tone => { draft.tone = tone; draft.variant = 0; Object.assign(draft, write(S.announcements[draft.i], tone, 0)); emailModal(); };
A['ann-regen'] = () => { draft.variant++; Object.assign(draft, write(S.announcements[draft.i], draft.tone, draft.variant)); emailModal(); };
I['ann-subject'] = v => { if (draft) draft.subject = v; };
I['ann-body'] = v => { if (draft) draft.body = v; };
A['ann-send'] = () => {
  if (!can('edit')) return deny();
  if (!draft.subject.trim() || !draft.body.trim()) return toast('Add a subject and a message first');
  const a = S.announcements[draft.i], n = S.people.length;
  a.emailed = n; a.ack = a.ack;
  log(`Emailed "${draft.subject.trim()}" to ${n} employees`);
  draft = null; close(); save(); refresh(); toast(`Email sent to ${n} people`);
};
hooks.push((animate, view) => {
  if ((location.hash.slice(2) || 'home') !== 'home' || !can('edit')) return;
  view.querySelectorAll('.row.ann').forEach(row => {
    const a = S.announcements[+row.dataset.ann]; if (!a) return;
    row.lastElementChild.insertAdjacentHTML('beforebegin', (a.emailed ? pill(`Emailed to ${a.emailed}`, 'good') : '') + btn(a.emailed ? 'Email again' : 'Email everyone', 'ann-email', row.dataset.ann, 'sm pri'));
  });
});
/* ---------- make each role's screens read properly ---------- */
const ACTION_PERM = {}; for (const [perm, names] of Object.entries(GATED_ACTIONS)) names.forEach(n => ACTION_PERM[n] = perm);
let lastRole = null, lastModule = null;
/* NUI-47: "All features" lists (mostly sample screens) are for HR and Admin only */
const featureTab = (m, i) => /^All features/.test(m.tabs[i]?.[0] || '');
const allowedTab = (m, i) => (featureTab(m, i) ? can('edit') : true) && (!need(m.id, i) || can(need(m.id, i)));
/* a module with no screen this role can open is left out of the menu and search */
HX.canSeeModule = m => m.id === 'home' || m.tabs.some((t, i) => allowedTab(m, i));
hooks.push((animate, view, key) => {
  const route = location.hash.slice(2).split('/')[0] || 'home', m = modules.find(x => x.id === route), id = route, home = route === 'home';
  const roleChanged = lastRole !== S.viewRole, entered = lastModule !== id;
  lastRole = S.viewRole; lastModule = id;
  /* arriving on a module (or switching role) while on a screen the role cannot open: land on the first one it can */
  if (m && (entered || roleChanged)) {
    const cur = +HX.ui.tab[m.id] || 0;
    if (!allowedTab(m, cur)) { const ok = m.tabs.findIndex((t, i) => allowedTab(m, i)); if (ok >= 0) { HX.ui.tab[m.id] = ok; return refresh(false); } }
  }
  /* header buttons the role is not allowed to use are removed, not left to fail on click */
  view.querySelectorAll('.head .actions [data-act]').forEach(b => { const perm = ACTION_PERM[b.dataset.act]; if (perm && !can(perm)) b.remove(); });
  /* NUI-47: tabs this role can't open are hidden, not shown as "Access restricted" */
  if (m) view.querySelectorAll('.tabs [data-act=tab]').forEach(b => { if (!allowedTab(m, +b.dataset.arg)) b.remove(); });
  if (m && !HX.canSeeModule(m) && !home) { location.hash = '#/home'; return; }
  if (m && !allowedTab(m, +HX.ui.tab[m.id] || 0)) view.querySelectorAll('.head .actions').forEach(a => a.replaceChildren());
  if (home) {
    /* a role with no approvals opens Home on its own items, and company-wide numbers need view access */
    if (roleChanged) { const want = can('approve') ? 'team' : 'me'; if (!view.querySelector(`[data-act=home-view][data-arg=${want}].on`)) return A['home-view'](want); }
    if (!can('view')) view.querySelectorAll('.band').forEach(b => b.remove());
  }
});
})();
