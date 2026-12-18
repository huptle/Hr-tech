/* NUI-23: Travel and expenses > Travel ticket entitlement and reimbursement on live data.
   - Upload a ticket (route, mode and class, date, fare, PDF or image): saved as a Travel expense claim in Frappe HR
     with the ticket file attached
   - Every ticket is checked against the entitlement rule for the traveller's designation: class, fare limit and
     trips per year. Tickets outside the rule are flagged; approve or reject as usual (not your own)
   - Entitlement rules: by designation, with a default rule for everyone else. Loaded after live-develop.js. */
(() => {
const {S,$,esc,who,pill,stat,card,table,btn,open,close,toast,refresh,actions:A} = HX;
const api = () => window.HuptleAPI;
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}) : '—';
const rupees = n => '₹ ' + Number(n || 0).toLocaleString('en-IN');
const author = () => !HX.can || HX.can('edit');
const SLUG = 'travel-ticket-entitlement-and-reimbursement';

async function loadTickets() {
  try { S.tix = await api().get('/api/v1/tickets'); S.tixError = null; }
  catch (e) { S.tix = null; S.tixError = e.message; }
  const f = HX.fx && HX.fx.expenses && HX.fx.expenses.find(x => x.slug === SLUG);
  if (f) { f.kind = 'custom'; f.add = null; f.render = () => screen(); }
}
api().register(loadTickets);
api().LIVE.add('expenses:' + SLUG);
const reload = async () => { await loadTickets(); refresh(); };
const opts = (list, sel) => list.map(v => `<option ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('Could not read the file.')); r.readAsDataURL(f); });

/* ---------- tickets ---------- */
A['tix-new'] = () => {
  if (S.tixError) return toast(S.tixError);
  const C = S.tix.classes, modes = Object.keys(C);
  open(`<h2>Upload a ticket</h2><form id="tixform">
    <label class="f">Traveller<select name="employee" required>${(S.staff || []).map(p => `<option value="${esc(p.id)}" ${p.id === S.me ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('')}</select></label>
    <div class="grid g2"><label class="f">From<input name="from" required maxlength="60" placeholder="BLR"></label><label class="f">To<input name="to" required maxlength="60" placeholder="COK"></label></div>
    <div class="grid g2"><label class="f">Mode<select name="mode" id="tix-mode">${opts(modes, 'Air')}</select></label><label class="f">Class<select name="cls" id="tix-cls">${opts(C.Air)}</select></label></div>
    <div class="grid g2"><label class="f">Travel date<input name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}"></label><label class="f">Fare (₹)<input name="fare" type="number" min="1" step="1" required></label></div>
    <label class="f">Ticket and bill (PDF or image, up to 5 MB)<input name="upload" type="file" accept=".pdf,.png,.jpg,.jpeg"></label>
    <p class="muted" id="tix-check"></p>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Submit</button></div></form>`);
  const form = $('#tixform'), check = () => {
    const v = Object.fromEntries(new FormData(form)), p = (S.staff || []).find(x => x.id === v.employee) || {};
    const rule = S.tix.rules.find(r => r.designations.some(d => d.toLowerCase() === String(p.role || '').toLowerCase())) || S.tix.rules.find(r => !r.designations.length);
    $('#tix-check').textContent = !rule ? 'No entitlement rule covers this traveller yet; the ticket will be flagged.'
      : `Entitled (${rule.name}): ${['air', 'train', 'bus'].filter(m => rule[m]).map(m => `${m[0].toUpperCase() + m.slice(1)} up to ${rule[m]}`).join(', ') || 'no travel class set'}${rule.maxFare ? `, fare up to ${rupees(rule.maxFare)}` : ''}${rule.tripsPerYear ? `, ${rule.tripsPerYear} trips a year` : ''}.`;
  };
  $('#tix-mode').onchange = e => { $('#tix-cls').innerHTML = opts(C[e.target.value]); };
  form.querySelector('[name=employee]').onchange = check; check();
  form.onsubmit = async e => {
    e.preventDefault(); const b = form.querySelector('.btn.pri');
    const v = Object.fromEntries(new FormData(form)), f = form.querySelector('[name=upload]').files[0];
    if (f && f.size > 5 * 1024 * 1024) return toast('The ticket file must be under 5 MB.');
    b.disabled = true;
    try { const r = await api().post('/api/v1/tickets', { action: 'new', employee: v.employee, from: v.from, to: v.to, mode: v.mode, cls: v.cls, date: v.date, fare: +v.fare, file: f ? { name: f.name, data: await readFile(f) } : null });
      close(); await reload(); toast(r.fileError || 'Ticket submitted for approval'); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
A['tix-decide'] = async a => {
  const [id, yes] = a.split('|'), t = S.tix.tickets.find(x => x.id === id);
  if (yes === '1' && t && t.issues.length && !confirm(`This ticket is outside the entitlement:\n- ${t.issues.join('\n- ')}\n\nApprove anyway?`)) return;
  if (yes !== '1' && !confirm('Reject this ticket?')) return;
  try { await api().post('/api/v1/tickets', { action: 'decide', id, approve: yes === '1' }); toast(yes === '1' ? 'Approved' : 'Rejected'); } catch (e) { toast(e.message); }
  await reload();
};
const STATE = { Pending: 'warn', Flagged: 'bad', Approved: 'good', Paid: 'good', Rejected: '' };

/* ---------- entitlement rules ---------- */
A['tix-rule'] = (id = '') => {
  const r = S.tix.rules.find(x => x.id === id) || {}, C = S.tix.classes;
  const sel = (m, v) => `<select name="${m}"><option value="">Not allowed</option>${opts(C[m[0].toUpperCase() + m.slice(1)], v)}</select>`;
  open(`<h2>${r.id ? 'Edit rule' : 'New entitlement rule'}</h2><form id="ruleform">
    <label class="f">Name<input name="name" required maxlength="140" value="${esc(r.name || '')}" placeholder="For example: Managers"></label>
    <label class="f">Designations (one per line; leave empty for the default rule)<textarea name="designations" rows="3">${esc((r.designations || []).join('\n'))}</textarea></label>
    <div class="grid g3"><label class="f">Air, up to${sel('air', r.air || 'Economy')}</label><label class="f">Train, up to${sel('train', r.train || '2AC')}</label><label class="f">Bus, up to${sel('bus', r.bus || 'AC')}</label></div>
    <div class="grid g2"><label class="f">Fare limit per ticket (₹, 0 for none)<input name="maxFare" type="number" min="0" step="1" value="${r.maxFare || 0}"></label><label class="f">Trips per year (0 for no limit)<input name="tripsPerYear" type="number" min="0" step="1" value="${r.tripsPerYear || 0}"></label></div>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Save</button></div></form>`);
  $('#ruleform').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'), v = Object.fromEntries(new FormData(e.target)); b.disabled = true;
    try { await api().post('/api/v1/develop', { action: 'save', kind: 'ticketrule', id: r.id || '', data: { name: v.name, designations: String(v.designations).split('\n').map(s => s.trim()).filter(Boolean), air: v.air, train: v.train, bus: v.bus, maxFare: +v.maxFare, tripsPerYear: +v.tripsPerYear } });
      close(); await reload(); toast('Rule saved'); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
A['tix-rule-remove'] = async id => { if (!confirm('Remove this rule?')) return; try { await api().post('/api/v1/develop', { action: 'remove', id }); toast('Removed'); } catch (e) { toast(e.message); } await reload(); };

const screen = () => {
  if (S.tixError) return card('Not available', `<p class="muted">Could not load: ${esc(S.tixError)}</p>`);
  const list = S.tix.tickets, rules = S.tix.rules, waiting = list.filter(t => t.status === 'Pending' || t.status === 'Flagged');
  const decide = t => (t.status === 'Pending' || t.status === 'Flagged') && t.emp !== S.me ? btn('Approve', 'tix-decide', t.id + '|1', 'sm pri') + btn('Reject', 'tix-decide', t.id + '|0', 'sm') : '';
  return `<div class="toolbar">${btn('+ Upload ticket', 'tix-new', '', 'pri')}</div>
    <div class="grid g3">${stat('Waiting for approval', waiting.length)}${stat('Flagged', list.filter(t => t.status === 'Flagged').length, 'Outside the entitlement')}${stat('Approved this year', rupees(list.filter(t => (t.status === 'Approved' || t.status === 'Paid') && String(t.date).slice(0, 4) === String(new Date().getFullYear())).reduce((s, t) => s + t.fare, 0)))}</div>`
    + card('Tickets', list.length ? table(['Traveller', 'Route', 'Class', 'Fare', 'Ticket file', 'Entitlement', 'Status', ''], list.map(t => `<tr><td>${who(t.empName, t.designation || t.emp)}</td><td><b>${esc(t.from)} → ${esc(t.to)}</b><br><small class="muted">${fmt(t.date)}</small></td><td>${esc(t.mode)} · ${esc(t.cls)}</td><td>${rupees(t.fare)}</td>
      <td>${t.file ? `<a href="/api/v1/tickets/${encodeURIComponent(t.id)}/file" target="_blank" rel="noopener">${esc(t.file)}</a>` : '<span class="muted">None</span>'}</td>
      <td>${t.status === 'Rejected' ? '—' : t.issues.length ? t.issues.map(i => `<small style="display:block;color:var(--bad)">⚠ ${esc(i)}</small>`).join('') : `<small style="color:var(--good)">✓ Within ${esc(t.rule)}</small>`}</td>
      <td>${pill(t.status, STATE[t.status])}</td><td style="white-space:nowrap">${decide(t)}</td></tr>`)) : '<div class="empty">No tickets yet.</div>', 'Saved as Travel expense claims, paid with other approved claims', 'mb')
    + card('Entitlement rules', (rules.length ? table(['Rule', 'Designations', 'Air', 'Train', 'Bus', 'Fare limit', 'Trips a year', ''], rules.map(r => `<tr><td><b>${esc(r.name)}</b></td><td>${r.designations.length ? esc(r.designations.join(', ')) : pill('Default')}</td><td>${esc(r.air || '—')}</td><td>${esc(r.train || '—')}</td><td>${esc(r.bus || '—')}</td><td>${r.maxFare ? rupees(r.maxFare) : 'No limit'}</td><td>${r.tripsPerYear || 'No limit'}</td>
      <td>${author() ? btn('Edit', 'tix-rule', r.id, 'sm') + btn('Remove', 'tix-rule-remove', r.id, 'sm') : ''}</td></tr>`)) : '<div class="empty">No rules yet. Add a default rule so every ticket can be checked.</div>')
      + (author() ? `<div class="foot">${btn('+ Rule', 'tix-rule', '', 'sm')}</div>` : ''), 'By designation; the default rule covers everyone else');
};
})();
