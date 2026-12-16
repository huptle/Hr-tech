/* NUI-9: Travel and expenses on live Frappe HR data.
   - Claims: Expense Claims of the last 6 months; new claim, approve or reject (not your own), mark paid (admin, cash payment)
   - Travel: Travel Requests with an optional advance (Employee Advance); approve submits both, reject removes the drafts
   - Advances and settlement: Employee Advances and how much is paid, claimed and returned
   - Reimbursement through payroll or accounts: approved claims still to be paid
   S.claims and S.trips keep the prototype's names so Home, the approval centre and the audit log keep working.
   Loaded before enterprise.js. */
(() => {
const {S,$,esc,money,who,pill,stat,card,table,btn,open,close,toast,refresh,actions:A,modules} = HX;
const api = () => window.HuptleAPI;
const isAdmin = () => !!(S.live && S.live.user && S.live.user.isAdmin);
const fmt = d => d ? new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', timeZone:'UTC'}) : '';
const today = () => new Date().toISOString().slice(0, 10);

async function loadExpenses() {
  try { const r = await api().get('/api/v1/expenses'); S.exp = r; S.claims = r.claims; S.expError = null;
    /* Home and the approval centre show trip.when */
    S.trips = r.trips.map(t => ({ ...t, when: fmt(t.depart) + (t.back && t.back !== t.depart ? ' to ' + fmt(t.back) : '') })); }
  catch (e) { S.exp = null; S.claims = []; S.trips = []; S.expError = e.message; }
  for (const [slug, render] of [['advances-and-settlement', advances], ['reimbursement-through-payroll-or-accounts', toPay]]) {
    const f = HX.fx && HX.fx.expenses && HX.fx.expenses.find(x => x.slug === slug);
    if (f) { f.kind = 'custom'; f.add = null; f.render = render; }
  }
}
api().register(loadExpenses);
['expenses:0', 'expenses:1', 'expenses:advances-and-settlement', 'expenses:reimbursement-through-payroll-or-accounts'].forEach(k => api().LIVE.add(k));
const reload = async () => { await loadExpenses(); refresh(); };
const errorCard = () => S.expError ? card('Travel and expenses', `<p class="muted">Could not load travel and expenses: ${esc(S.expError)}</p>`) : '';
const staffSelect = () => `<select name="employee">${(S.staff || []).map(p => `<option value="${esc(p.id)}" ${p.id === S.me ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('')}</select>`;
const submitForm = (id, url, done, body = v => v) => {
  $('#' + id).onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { const r = await api().post(url, body(Object.fromEntries(new FormData(e.target)))); close(); await reload(); toast(done(r)); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};

/* ---------- claims ---------- */
A['claim-new'] = () => {
  if (S.expError) return toast('Travel and expenses is not available: ' + S.expError);
  open(`<h2>Claim an expense</h2><form id="claimform">
    <label class="f">Employee${staffSelect()}</label>
    <label class="f">Category<select name="expense_type">${S.exp.types.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
    <label class="f">Date of the expense<input name="date" type="date" required value="${today()}"></label>
    <label class="f">Amount (₹)<input name="amount" type="number" min="1" step="any" required></label>
    <label class="f">What was it for?<textarea name="description" rows="3" maxlength="1000" required></textarea></label>
    <p class="muted">Keep the bill; attaching it is coming soon.</p>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Submit claim</button></div></form>`);
  submitForm('claimform', '/api/v1/expenses/claims', r => `Claim ${r.id} submitted`, v => ({ ...v, amount: +v.amount }));
};
A['claim-set'] = async a => {
  const i = a.lastIndexOf(':'), id = a.slice(0, i), status = a.slice(i + 1);
  try {
    if (status === 'Reimbursed') { const r = await api().post(`/api/v1/expenses/claims/${encodeURIComponent(id)}/pay`, {}); toast(`${id} paid (${r.payment})`); }
    else { await api().post(`/api/v1/expenses/claims/${encodeURIComponent(id)}/decision`, { status }); toast(`${id}: ${status.toLowerCase()}`); }
  } catch (e) { toast(e.message); }
  await reload();
};
const claimAction = c => c.status === 'Pending' && c.emp !== S.me ? btn('Approve','claim-set',c.id + ':Approved','sm pri') + ' ' + btn('Reject','claim-set',c.id + ':Rejected','sm danger')
  : c.status === 'Approved' && isAdmin() ? btn('Mark paid','claim-set',c.id + ':Reimbursed','sm') : pill(c.status, c.status === 'Reimbursed' || c.status === 'Approved' ? 'good' : c.status === 'Rejected' ? 'bad' : '');
const claims = () => {
  if (errorCard()) return errorCard();
  const sum = s => S.claims.filter(c => c.status === s).reduce((a, c) => a + c.amt, 0);
  return `<div class="grid g3">${stat('Awaiting approval', money(sum('Pending')))}${stat('Approved', money(sum('Approved')), 'To be paid')}${stat('Reimbursed', money(sum('Reimbursed')))}</div>
    ${card('Expense claims', table(['Employee','Category','Note','Date','Amount','Action'], S.claims.map(c => `<tr><td>${who(c.empName, c.id)}</td><td>${pill(c.cat)}</td><td>${esc(c.note)}</td><td>${fmt(c.date)}</td><td><b>${money(c.amt)}</b></td><td style="white-space:nowrap">${claimAction(c)}</td></tr>`)), 'Last 6 months · you cannot approve your own claims')}`;
};

/* ---------- travel ---------- */
A['trip-new'] = () => {
  if (S.expError) return toast('Travel and expenses is not available: ' + S.expError);
  if (!S.exp.purposes.length) return toast('Add travel purposes in the HR backend first (Purpose of Travel)');
  open(`<h2>Request travel</h2><form id="tripform">
    <label class="f">Traveller${staffSelect()}</label>
    <label class="f">Type<select name="travel_type"><option>Domestic</option><option>International</option></select></label>
    <label class="f">Purpose<select name="purpose">${S.exp.purposes.map(p => `<option>${esc(p)}</option>`).join('')}</select></label>
    <label class="f">From<input name="from" required maxlength="140"></label>
    <label class="f">To<input name="to" required maxlength="140"></label>
    <label class="f">Travel by<select name="mode"><option>Flight</option><option>Train</option><option>Taxi</option><option>Rented Car</option></select></label>
    <label class="f">Departure<input name="depart" type="date" required value="${today()}"></label>
    <label class="f">Return<input name="back" type="date"></label>
    <label class="f">Advance needed (₹, 0 if none)<input name="advance" type="number" min="0" step="any" value="0"></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Send request</button></div></form>`);
  submitForm('tripform', '/api/v1/expenses/trips', r => `Travel request ${r.id} sent`, v => ({ ...v, advance: +v.advance || 0 }));
};
/* argument is the row number, as in the prototype (Home and the audit log read S.trips[i]) */
const decideTrip = async (i, status) => {
  const t = S.trips[i]; if (!t) return;
  try { await api().post(`/api/v1/expenses/trips/${encodeURIComponent(t.id)}/decision`, { status }); toast(`Trip to ${t.to}: ${status.toLowerCase()}`); }
  catch (e) { toast(e.message); }
  await reload();
};
A['trip-ok'] = i => decideTrip(i, 'Approved');
A['trip-no'] = i => { if (confirm(`Reject the trip to ${S.trips[i].to}? The request will be removed.`)) decideTrip(i, 'Rejected'); };
const tripAction = (t, i) => t.status === 'Pending' && t.emp !== S.me ? btn('Approve','trip-ok',i,'sm pri') + ' ' + btn('Reject','trip-no',i,'sm danger') : pill(t.status, t.status === 'Approved' ? 'good' : '');
const travel = () => {
  if (errorCard()) return errorCard();
  const openAdv = S.exp.advances.filter(a => !['Claimed','Returned','Cancelled','Pending'].includes(a.status)).reduce((s, a) => s + a.amount - a.claimed - a.returned, 0);
  return `<div class="grid g3">${stat('Waiting for approval', String(S.trips.filter(t => t.status === 'Pending').length), 'travel requests')}${stat('Approved trips', String(S.trips.filter(t => t.status === 'Approved').length), 'last 6 months')}${stat('Open advances', money(openAdv), 'Not yet claimed or returned')}</div>
    ${card('Travel requests', table(['Traveller','Route','Dates','Purpose','Advance','Status'], S.trips.map((t, i) => `<tr><td>${who(t.who, t.type)}</td><td>${esc(t.from)} → ${esc(t.to)}${t.mode ? ` <small class="muted">${esc(t.mode)}</small>` : ''}</td><td>${fmt(t.depart)}${t.back && t.back !== t.depart ? ' to ' + fmt(t.back) : ''}</td><td>${esc(t.purpose)}</td><td>${t.advance ? money(t.advance) : '—'}</td><td style="white-space:nowrap">${tripAction(t, i)}</td></tr>`)), 'You cannot approve your own trips')}`;
};

/* ---------- feature screens ---------- */
function advances() {
  if (errorCard()) return errorCard();
  return card('Travel advances', table(['Employee','Purpose','Advance','Paid','Claimed','Returned','Status'], S.exp.advances.map(a => `<tr><td>${who(a.empName, a.id)}</td><td>${esc(a.purpose)}</td><td><b>${money(a.amount)}</b></td><td>${money(a.paid)}</td><td>${money(a.claimed)}</td><td>${money(a.returned)}</td><td>${pill(a.status, a.status === 'Claimed' || a.status === 'Returned' ? 'good' : a.status === 'Unpaid' ? 'warn' : '')}</td></tr>`)),
    'Advances are paid and settled in accounts');
}
function toPay() {
  if (errorCard()) return errorCard();
  const list = S.claims.filter(c => c.status === 'Approved');
  return card('Approved claims to be paid', table(['Employee','Claim','Amount',''], list.map(c => `<tr><td>${who(c.empName, c.id)}</td><td>${esc(c.cat)} · ${esc(c.note)}</td><td><b>${money(c.amt)}</b></td><td>${isAdmin() ? btn('Mark paid','claim-set',c.id + ':Reimbursed','sm') : pill('Approved','good')}</td></tr>`)),
    `${money(list.reduce((s, c) => s + c.amt, 0))} in total · paid in cash from the company's cash account`);
}

const mod = modules.find(m => m.id === 'expenses');
if (mod) { mod.tabs[0][1] = claims; mod.tabs[1][1] = travel; }
})();
