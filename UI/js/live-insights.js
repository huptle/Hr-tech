/* NUI-12: HR helpdesk tickets, people analytics and compensation on live data.
   - HR helpdesk > Tickets: Employee Grievances in the HR backend; raise one, drag or open it to move it (Open, In progress, Resolved)
   - People analytics > Dashboard and Workforce plan: headcount, hires and exits from the employee records; Export CSV of live employees
   - Compensation > Increment planner (admins) and Total rewards (your own): current salary from the latest salary structure assignment
   Benefits, risk and benchmarks have no backend yet. S.tickets keeps the prototype's shape so Home keeps working.
   Loaded before enterprise.js. */
(() => {
const {S,$,esc,money,who,pill,bar,stat,card,table,btn,open,close,toast,refresh,actions:A,inputs:I,modules} = HX;
const api = () => window.HuptleAPI;
const isAdmin = () => !!(S.live && S.live.user && S.live.user.isAdmin);
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}) : '';
const errorCard = (key, what) => S[key] ? card(what, `<p class="muted">Could not load: ${esc(S[key])}</p>`) : '';

/* ---------- loaders ---------- */
async function loadService() {
  try { const r = await api().get('/api/v1/service'); S.svc = r; S.tickets = r.tickets; S.svcError = null; }
  catch (e) { S.svc = null; S.tickets = []; S.svcError = e.message; }
}
async function loadAnalytics() {
  try { S.an = await api().get('/api/v1/analytics'); S.anError = null; } catch (e) { S.an = null; S.anError = e.message; }
}
async function loadComp() {
  try { S.comp = await api().get('/api/v1/comp'); S.compError = null; } catch (e) { S.comp = null; S.compError = e.message; }
}
[loadService, loadAnalytics, loadComp].forEach(f => api().register(f));
['service:1', 'analytics:0', 'analytics:1', 'comp:0', 'comp:2', 'comp:3'] /* NUI-59: comp:3 salary assignments */.forEach(k => api().LIVE.add(k));

/* ---------- helpdesk ---------- */
const COLS = ['Open', 'In progress', 'Resolved'];
const moveTicket = async (id, status) => {
  const t = S.tickets.find(x => x.id === id); if (!t) return;
  if (t.status === status) return refresh();
  try { await api().post('/api/v1/service', { action: 'move', id, status }); toast(`${id} moved to ${status}`); } catch (e) { toast(e.message); }
  await loadService(); refresh();
};
A['drop-ticket'] = moveTicket;
A.advance = id => { const t = S.tickets.find(x => x.id === id); if (!t) return;
  open(`<h2>${esc(t.s)}</h2><p class="muted">${esc(t.id)} · ${esc(t.cat)} · raised by ${esc(t.empName)} on ${fmt(t.date)}</p>
    <p style="white-space:pre-wrap">${esc(t.note)}</p>${t.resolution ? `<p class="muted">${esc(t.resolution)}</p>` : ''}
    <div class="foot">${COLS.filter(s => s !== t.status).map(s => btn('Move to ' + s, 'ticket-move', `${t.id}|${s}`, s === 'Resolved' ? 'pri' : '')).join('')}</div>`, 'drawer'); };
A['ticket-move'] = a => { const [id, s] = a.split('|'); close(); moveTicket(id, s); };
A['ticket-new'] = pre => {
  if (S.svcError) return toast('The helpdesk is not available: ' + S.svcError);
  if (!S.svc.categories.length) return toast('Add ticket categories in the HR backend first (Grievance Type)');
  const p = pre && typeof pre === 'object' ? pre : {}; /* NUI-41: Hupi hands off with the question already filled in */
  const cat = p.category && S.svc.categories.find(c => c.toLowerCase().includes(String(p.category).toLowerCase()));
  open(`<h2>Raise an HR ticket</h2><form id="tform">
    <label class="f">Subject<input name="subject" required maxlength="140" value="${esc(p.subject || '')}"></label>
    <label class="f">Category<select name="category">${S.svc.categories.map(c => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="f">Raised by<select name="employee">${(S.staff || []).map(p => `<option value="${esc(p.id)}" ${p.id === S.me ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('')}</select></label>
    <label class="f">Details<textarea name="description" rows="4" required maxlength="4000">${esc(p.description || '')}</textarea></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Raise ticket</button></div></form>`);
  $('#tform').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { const r = await api().post('/api/v1/service', { action: 'new', ...Object.fromEntries(new FormData(e.target)) }); close(); await loadService(); refresh(); toast(`Ticket ${r.id} raised`); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
const tickets = () => errorCard('svcError', 'Tickets') || `<div class="kanban">${COLS.map(s => { const list = S.tickets.filter(t => t.status === s);
  return `<div class="col" data-drop="${s}" data-kind="ticket"><h4>${s}<span class="pill">${list.length}</span></h4>${list.map(t => `<button class="tile" draggable="true" data-drag="${esc(t.id)}" data-kind="ticket" data-act="advance" data-arg="${esc(t.id)}" data-tip="Drag, or select to open"><small class="muted">${esc(t.id)} · ${esc(t.cat)}</small><div><b>${esc(t.s)}</b></div><small class="muted">${esc(t.empName)}</small></button>`).join('')}</div>`; }).join('')}</div>`
  + (S.tickets.length ? '' : '<div class="empty">No tickets in the last 6 months.</div>');

/* ---------- analytics ---------- */
let hires = 1, leavers = 0;
A.export = () => {
  const list = S.staff || [];
  const csv = 'ID,Name,Designation,Department,Location\n' + list.map(p => [p.id, p.name, p.role, p.dept, p.loc].map(v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'})); a.download = 'huptle-headcount.csv'; a.click(); URL.revokeObjectURL(a.href);
  HX.log && HX.log('Headcount exported');
};
const dashboard = () => {
  if (errorCard('anError', 'People analytics')) return errorCard('anError', 'People analytics');
  const a = S.an, open = (S.reqs || []).filter(r => r.status === 'Open').length;
  const pay = isAdmin() && S.comp && S.comp.people.length ? money(S.comp.people.reduce((s, p) => s + p.base, 0) / S.comp.people.length) : null;
  return `<div class="grid g4">${stat('Headcount', a.headcount, 'Active employees')}${stat('Attrition', a.attrition + '%', `${a.exitsYear} leaver(s) in 12 months`)}${stat('Open positions', open, 'From Talent')}${stat('Avg monthly salary', pay || '—', pay ? 'From salary assignments' : 'Admins only')}</div>
    <div class="grid g2">${card('Headcount by department', HX.bars(a.byDept))}${card('Hires and exits', HX.lines(a.months, [['Hires', a.hires], ['Exits', a.exits]]), 'Last 6 months')}</div>
    ${card('Headcount by location', HX.bars(a.byLocation))}`;
};
const forecast = () => { const base = S.an ? S.an.headcount : 0, months = []; const d = new Date();
  for (let i = 0; i < 7; i++) { months.push(new Date(d.getFullYear(), d.getMonth() + i, 1).toLocaleDateString('en-GB', {month:'short'})); }
  const data = months.map((_, i) => Math.max(0, base + (hires - leavers) * i));
  return HX.lines(months, [['Headcount', data]]) + `<p style="margin-top:8px">Projected in ${months[6]}: <b>${data[6]}</b> people</p>`; };
I.plan = (v, el) => { if (el.dataset.k === 'h') hires = +v; else leavers = +v; $('#p-' + el.dataset.k).textContent = v; $('#fc').innerHTML = forecast(); };
const plan = () => errorCard('anError', 'Workforce plan') || card('Headcount scenario', `<div class="row"><span style="width:130px">Hires a month</span><span class="grow"><input type="range" min="0" max="20" value="${hires}" data-in="plan" data-k="h" aria-label="Hires a month"></span><b id="p-h">${hires}</b></div><div class="row"><span style="width:130px">Leavers a month</span><span class="grow"><input type="range" min="0" max="20" value="${leavers}" data-in="plan" data-k="l" aria-label="Leavers a month"></span><b id="p-l">${leavers}</b></div><div id="fc" style="max-width:720px">${forecast()}</div>`, `Starts from today's headcount of ${S.an.headcount}`);

/* ---------- compensation ---------- */
const pct = {}; let budget = 8;
const deptPay = () => (S.comp ? S.comp.people : []).reduce((m, p) => (m[p.dept] = (m[p.dept] || 0) + p.base * 12, m), {});
const simBox = () => { const d = deptPay(), base = Object.values(d).reduce((a, b) => a + b, 0), cost = Object.entries(d).reduce((a, [k, v]) => a + v * (pct[k] || 0) / 100, 0), cap = base * budget / 100, over = cost > cap;
  return `<p>Increment cost <b>${money(cost)}</b> a year, of <b>${money(cap)}</b> budget (${budget}% of the annual salary bill ${money(base)}) ${pill(over ? '⚠ Over by ' + money(cost - cap) : '✓ ' + money(cap - cost) + ' left', over ? 'bad' : 'good')}</p>${bar(cap ? cost / cap * 100 : 0)}`; };
I.raise = (v, el) => { pct[el.dataset.k] = +v; $('#o-' + CSS.escape(el.dataset.k)).textContent = v + '%'; $('#sim').innerHTML = simBox(); };
I['raise-budget'] = v => { budget = +v || 0; $('#sim').innerHTML = simBox(); };
const planner = () => {
  if (errorCard('compError', 'Increment planner')) return errorCard('compError', 'Increment planner');
  if (!(HX.can ? HX.can('salary') : isAdmin())) return card('Increment planner', '<p class="muted">Only HR and admins can see the salary bill.</p>'); /* NUI-59 */
  const d = deptPay(); if (!Object.keys(d).length) return card('Increment planner', '<div class="empty">No salary structures are assigned yet.</div>');
  return card('Model increments by department', `<label class="f" style="max-width:220px">Budget (% of salary bill)<input type="number" min="0" max="50" step="0.5" value="${budget}" data-in="raise-budget"></label><div id="sim">${simBox()}</div>${Object.keys(d).map(k => `<div class="row"><span style="width:140px">${esc(k)}</span><span class="grow"><input type="range" min="0" max="20" value="${pct[k] || 0}" data-in="raise" data-k="${esc(k)}" aria-label="${esc(k)} increment"></span><b id="o-${esc(k)}" style="width:40px">${pct[k] || 0}%</b></div>`).join('')}`, 'A model only: nothing is changed');
};
const rewards = () => {
  if (errorCard('compError', 'Total rewards')) return errorCard('compError', 'Total rewards');
  const me = S.comp.people.find(p => p.emp === S.comp.meId);
  if (!me) return card('Total rewards', '<p class="muted">No salary structure is assigned to you yet.</p>');
  const slip = S.pay && S.pay.slips ? S.pay.slips.find(s => s.emp === me.emp) : null;
  return `<div class="grid g3">${stat('Monthly base', money(me.base), me.structure)}${stat('Annual base', money(me.base * 12), 'Before deductions')}${stat('Effective from', fmt(me.from), 'Latest salary assignment')}</div>`
    + (slip ? card('This month\'s payslip', HX.hbars([['Gross', slip.gross], ['Deductions', slip.deductions], ['Net pay', slip.net]], money), slip.status) : '');
};

/* NUI-59: who has a salary assigned, who does not yet, and a button to assign or revise it */
const salaries = () => {
  if (errorCard('compError', 'Salary assignments')) return errorCard('compError', 'Salary assignments');
  const c = S.comp || {people: [], unassigned: [], structures: []}, missing = c.unassigned || [];
  const none = missing.length ? card(`Waiting for a salary (${missing.length})`, table(['Employee', 'Department', ''], missing.map(p => `<tr><td>${who(p.name)}<small class="muted"> ${esc(p.emp)}</small></td><td>${pill(p.dept)}</td><td>${btn('Assign salary', 'sal-assign', p.emp, 'sm pri')}</td></tr>`)), 'Active employees with no salary structure yet') : '';
  const done = card('Current salaries', c.people.length ? table(['Employee', 'Department', 'Salary structure', 'Monthly base', 'Annual base', 'From', ''], [...c.people].sort((a, b) => a.name.localeCompare(b.name)).map(p => `<tr><td>${who(p.name)}<small class="muted"> ${esc(p.emp)}</small></td><td>${pill(p.dept)}</td><td>${esc(p.structure)}</td><td>${money(p.base)}</td><td><b>${money(p.base * 12)}</b></td><td>${fmt(p.from)}</td><td>${btn('Revise', 'sal-assign', p.emp, 'sm')}</td></tr>`)) : '<div class="empty">No salaries assigned yet.</div>', `${c.people.length} employee${c.people.length === 1 ? '' : 's'}`);
  const tip = (c.structures || []).length ? '' : card('Salary structures', '<p class="muted">This company has no active salary structure yet. Create and submit one in the HR backend (Payroll, Salary Structure), then assign it here.</p>');
  return tip + none + done;
};

const mod = id => modules.find(m => m.id === id);
if (mod('service')) mod('service').tabs[1][1] = tickets;
if (mod('analytics')) { mod('analytics').tabs[0][1] = dashboard; mod('analytics').tabs[1][1] = plan; }
if (mod('comp')) { mod('comp').tabs[0][1] = planner; mod('comp').tabs[2][1] = rewards; mod('comp').tabs.push(['Salary assignments', salaries]); }
})();
