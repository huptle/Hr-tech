/* NUI-18: employee changes and extra pay on live Frappe HR data.
   - Employee journeys > Transfers, promotions and job changes: Employee Transfer and Employee Promotion
     (approve applies the new department, designation or branch to the employee on the effective date)
   - Employee journeys > Final settlement hand-off: Full and Final Statement for employees with a last working day
   - Time > Overtime and compensatory off: Compensatory Leave Request (approve adds the comp-off leave) and Overtime Slip
   - Leave > Leave encashment and leave salary: Leave Encashment
   - Compensation > Bonus, incentive and variable pay: Additional Salary, Employee Incentive and Retention Bonus
   Approve submits the record in the HR backend, reject removes the draft. Nobody decides on their own request.
   Loaded before enterprise.js. */
(() => {
const {S,$,esc,money,who,pill,stat,card,table,btn,open,close,toast,refresh,actions:A} = HX;
const api = () => window.HuptleAPI;
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}) : '—';
const today = () => new Date().toISOString().slice(0, 10);
const SCREENS = {
  transitions: { 'transfers-promotions-and-job-changes': () => moves(), 'final-settlement-hand-off': () => settlements() },
  time: { 'overtime-and-compensatory-off': () => compoff() },
  leave: { 'leave-encashment-and-leave-salary': () => encash() },
  comp: { 'bonus-incentive-and-variable-pay': () => pay() },
};

async function loadChanges() {
  try { S.chg = await api().get('/api/v1/changes'); S.chgError = null; }
  catch (e) { S.chg = null; S.chgError = e.message; }
  for (const [mod, list] of Object.entries(SCREENS)) for (const [slug, render] of Object.entries(list)) {
    const f = HX.fx && HX.fx[mod] && HX.fx[mod].find(x => x.slug === slug);
    if (f) { f.kind = 'custom'; f.add = null; f.render = render; }
  }
}
api().register(loadChanges);
Object.entries(SCREENS).forEach(([mod, list]) => Object.keys(list).forEach(slug => api().LIVE.add(mod + ':' + slug)));
const reload = async () => { await loadChanges(); refresh(); };
const errorCard = () => S.chgError ? card('Not available', `<p class="muted">Could not load: ${esc(S.chgError)}</p>`) : '';
const post = body => api().post('/api/v1/changes', body);
const formSend = (id, action, done, shape = v => v) => {
  $('#' + id).onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { await post({ action, ...shape(Object.fromEntries(new FormData(e.target))) }); close(); await reload(); toast(done); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
const opts = (list, sel, blank) => (blank ? `<option value="">${esc(blank)}</option>` : '') + (list || []).map(v => `<option ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
const staffSelect = (sel = '') => `<select name="employee" required><option value="">Choose an employee</option>${(S.staff || []).map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('')}</select>`;
const foot = label => `<div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">${label}</button></div>`;
const statusPill = s => pill(s, ['Approved', 'Paid', 'Submitted'].includes(s) ? 'good' : s === 'Pending' || s === 'Unpaid' ? 'warn' : s === 'Cancelled' ? 'bad' : '');

/* approve or reject: arg is "doctype|id|1" (approve) or "doctype|id|0" (reject) */
A['chg-decide'] = async a => {
  const [dt, id, yes] = a.split('|');
  if (yes !== '1' && !confirm('Reject and remove this request?')) return;
  try { await post({ action: 'decide', dt, id, approve: yes === '1' }); await reload(); toast(yes === '1' ? 'Approved' : 'Rejected'); }
  catch (e) { toast(e.message); }
};
const decideBtns = r => r.status !== 'Pending' ? statusPill(r.status)
  : r.emp === (S.chg && S.chg.meId) ? pill('Waiting for another approver', 'warn')
  : btn('Approve', 'chg-decide', `${r.dt}|${r.id}|1`, 'sm pri') + btn('Reject', 'chg-decide', `${r.dt}|${r.id}|0`, 'sm');
const pending = list => list.filter(r => r.status === 'Pending').length;

/* ---------- transfers and promotions ---------- */
A['move-new'] = () => {
  if (S.chgError) return toast(S.chgError);
  const o = S.chg.options;
  open(`<h2>Transfer or promotion</h2><form id="moveform">
    <label class="f">Employee${staffSelect()}</label>
    <label class="f">Type of change<select name="kind"><option>Transfer</option><option>Promotion</option></select></label>
    <label class="f">Effective date<input name="date" type="date" required value="${today()}"></label>
    <label class="f">New department<select name="department">${opts(o.departments, '', 'No change')}</select></label>
    <label class="f">New designation<select name="designation">${opts(o.designations, '', 'No change')}</select></label>
    ${o.branches.length ? `<label class="f">New branch<select name="branch">${opts(o.branches, '', 'No change')}</select></label>` : ''}
    <p class="muted">The change is applied to the employee record when it is approved, on or after the effective date.</p>
    ${foot('Create')}</form>`);
  formSend('moveform', 'move-new', 'Change created and waiting for approval', v => ({ employee: v.employee, kind: v.kind, date: v.date, changes: { department: v.department, designation: v.designation, branch: v.branch } }));
};
const moves = () => {
  if (errorCard()) return errorCard();
  const list = S.chg.moves;
  const rows = list.map(m => `<tr><td>${who(m.empName, m.emp)}</td><td>${pill(m.kind)}</td><td>${m.changes.map(c => `${esc(c.what)}: ${esc(c.from || '—')} → <b>${esc(c.to)}</b>`).join('<br>') || '—'}</td><td>${fmt(m.date)}</td><td>${decideBtns(m)}</td></tr>`);
  return `<div class="toolbar">${btn('+ Transfer or promotion', 'move-new', '', 'pri')}</div>
    <div class="grid g3">${stat('Waiting for approval', pending(list))}${stat('Transfers this year', list.filter(m => m.kind === 'Transfer' && m.status === 'Approved').length)}${stat('Promotions this year', list.filter(m => m.kind === 'Promotion' && m.status === 'Approved').length)}</div>`
    + card('Changes', rows.length ? table(['Employee', 'Change', 'From → to', 'Effective date', 'Status'], rows) : '<div class="empty">No transfers or promotions yet.</div>');
};

/* ---------- final settlement ---------- */
A['ffs-new'] = () => {
  if (S.chgError) return toast(S.chgError);
  open(`<h2>Start a final settlement</h2><form id="ffsform">
    <label class="f">Employee${staffSelect()}</label>
    <p class="muted">The employee needs a last working day (relieving date) on their record. Pending salary, leave encashment, advances, loans and assets are collected from the HR backend.</p>
    ${foot('Start')}</form>`);
  formSend('ffsform', 'settlement-new', 'Final settlement started');
};
const settlements = () => {
  if (errorCard()) return errorCard();
  const list = S.chg.ffs;
  const rows = list.map(f => `<tr><td>${who(f.empName, f.emp)}</td><td>${fmt(f.lastDay)}</td><td>${money(f.payable)}</td><td>${money(f.receivable)}</td><td><b>${money(f.payable - f.receivable)}</b></td><td>${decideBtns(f)}</td></tr>`);
  return `<div class="toolbar">${btn('+ Start settlement', 'ffs-new', '', 'pri')}</div>`
    + card('Final settlements', rows.length ? table(['Employee', 'Last day', 'Payable', 'Recoverable', 'Net', 'Status'], rows) : '<div class="empty">No final settlements yet.</div>',
      'Approve once every payable and recoverable item is settled');
};

/* ---------- overtime and comp-off ---------- */
A['compoff-new'] = () => {
  if (S.chgError) return toast(S.chgError);
  const o = S.chg.options;
  open(`<h2>Request compensatory off</h2><form id="compform">
    <label class="f">Employee${staffSelect(S.chg.meId || '')}</label>
    <label class="f">Worked from<input name="from" type="date" required value="${today()}"></label>
    <label class="f">Worked to<input name="to" type="date" required value="${today()}"></label>
    ${o.compensatory.length ? `<label class="f">Leave type<select name="leaveType">${opts(o.compensatory)}</select></label>` : ''}
    <label class="f">Reason<textarea name="reason" rows="2" required maxlength="500" placeholder="For example: Release weekend support"></textarea></label>
    <p class="muted">The days must be holidays or weekly offs, with attendance marked.</p>
    ${foot('Request')}</form>`);
  formSend('compform', 'compoff-new', 'Comp-off requested');
};
const compoff = () => {
  if (errorCard()) return errorCard();
  const c = S.chg.compoff, o = S.chg.overtime;
  const days = r => Math.round((new Date(r.to) - new Date(r.from)) / 864e5) + 1;
  return `<div class="toolbar">${btn('+ Request comp-off', 'compoff-new', '', 'pri')}</div>`
    + card('Compensatory off', c.length ? table(['Employee', 'Worked', 'Days', 'Reason', 'Status'], c.map(r => `<tr><td>${who(r.empName, r.emp)}</td><td>${fmt(r.from)}${r.to !== r.from ? ' to ' + fmt(r.to) : ''}</td><td>${days(r)}</td><td>${esc(r.reason || '')}</td><td>${decideBtns(r)}</td></tr>`)) : '<div class="empty">No comp-off requests yet.</div>', 'Approve adds the days to the leave balance', 'mb')
    + card('Overtime', o.length ? table(['Employee', 'Period', 'Hours', 'Status'], o.map(r => `<tr><td>${who(r.empName, r.emp)}</td><td>${fmt(r.from)} to ${fmt(r.to)}</td><td>${r.hours}</td><td>${decideBtns(r)}</td></tr>`)) : '<div class="empty">No overtime slips yet. Overtime is worked out from attendance once overtime types are set up.</div>', 'Approved overtime is paid in payroll');
};

/* ---------- leave encashment ---------- */
A['encash-new'] = () => {
  if (S.chgError) return toast(S.chgError);
  const o = S.chg.options;
  if (!o.encashable.length) return toast('No leave type allows encashment yet. Turn it on for a leave type in the HR backend.');
  open(`<h2>Encash leave</h2><form id="encform">
    <label class="f">Employee${staffSelect()}</label>
    <label class="f">Leave type<select name="leaveType">${opts(o.encashable)}</select></label>
    <p class="muted">Days and amount are worked out from the unused balance and the encashment rules of the leave type.</p>
    ${foot('Create')}</form>`);
  formSend('encform', 'encash-new', 'Encashment created and waiting for approval');
};
const encash = () => {
  if (errorCard()) return errorCard();
  const list = S.chg.encash;
  return `<div class="toolbar">${btn('+ Encash leave', 'encash-new', '', 'pri')}</div>`
    + card('Leave encashment', list.length ? table(['Employee', 'Leave type', 'Days', 'Amount', 'Date', 'Status'], list.map(r => `<tr><td>${who(r.empName, r.emp)}</td><td>${esc(r.leaveType)}</td><td>${r.days || 0}</td><td>${money(r.amount || 0)}</td><td>${fmt(r.date)}</td><td>${decideBtns(r)}</td></tr>`)) : '<div class="empty">No encashments yet.</div>', 'Approved amounts are paid in payroll');
};

/* ---------- bonuses and incentives ---------- */
A['pay-new'] = () => {
  if (S.chgError) return toast(S.chgError);
  const o = S.chg.options;
  open(`<h2>Bonus or incentive</h2><form id="payform">
    <label class="f">Employee${staffSelect()}</label>
    <label class="f">Type<select name="kind"><option>Incentive</option><option>Retention bonus</option><option>Additional pay</option></select></label>
    <label class="f">Pay component<select name="component">${opts(o.earnings, o.earnings.find(c => /bonus|incentive/i.test(c)))}</select></label>
    <label class="f">Amount (₹)<input name="amount" type="number" min="1" step="1" required></label>
    <label class="f">Pay in the payroll of<input name="date" type="date" required value="${today()}"></label>
    ${foot('Create')}</form>`);
  formSend('payform', 'pay-new', 'Created and waiting for approval', v => ({ ...v, amount: +v.amount }));
};
const pay = () => {
  if (errorCard()) return errorCard();
  const list = S.chg.pay, sum = k => list.filter(r => r.status === 'Approved' && (!k || r.kind === k)).reduce((s, r) => s + (r.amount || 0), 0);
  return `<div class="toolbar">${btn('+ Bonus or incentive', 'pay-new', '', 'pri')}</div>
    <div class="grid g3">${stat('Waiting for approval', pending(list))}${stat('Incentives approved', money(sum('Incentive')))}${stat('Bonuses approved', money(sum('Retention bonus')))}</div>`
    + card('Payouts', list.length ? table(['Employee', 'Type', 'Component', 'Amount', 'Payroll date', 'Status'], list.map(r => `<tr><td>${who(r.empName, r.emp)}</td><td>${pill(r.kind)}</td><td>${esc(r.component)}</td><td>${money(r.amount)}</td><td>${fmt(r.date)}</td><td>${decideBtns(r)}</td></tr>`)) : '<div class="empty">No bonuses or incentives yet.</div>', 'Approved payouts are added to that month’s payroll');
};
})();
