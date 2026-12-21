/* NUI-7: Payroll on live Frappe HR data.
   - Run payroll: this month's Payroll Entry in 5 steps (lock = create and get employees, review, calculate slips, approve = submit slips)
   - Payslips: this month's salary slips; open one for earnings, deductions and the PDF
   - Salary structures and components: the salary components set up in the HR backend
   Loaded before enterprise.js so payslip access keeps its permission check. */
(() => {
const {S,esc,money,who,pill,stat,card,table,btn,open,toast,refresh,actions:A,modules,hooks} = HX;
const api = () => window.HuptleAPI;
const STEPS = ['Lock attendance','Review variances','Calculate','Approve','Pay and publish'];
const monthName = d => new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'});
const isAdmin = () => !!(S.live && S.live.user && S.live.user.isAdmin);
let reviewed = false, busy = false;

async function loadPayroll() {
  try { S.pay = await api().get('/api/v1/payroll'); S.payError = null; }
  catch (e) { S.pay = null; S.payError = e.message; }
  const f = HX.fx && HX.fx.payroll && HX.fx.payroll.find(x => x.slug === 'salary-structures-and-components');
  if (f) { f.kind = 'custom'; f.add = null; f.render = components; }
}
api().register(loadPayroll);
['payroll:0', 'payroll:1', 'payroll:salary-structures-and-components'].forEach(k => api().LIVE.add(k));

const errorCard = () => S.payError ? card('Payroll', `<p class="muted">Could not load payroll: ${esc(S.payError)}</p>`) : '';

/* ---------- run ---------- */
A['pay-step'] = async action => {
  if (busy) return;
  if (action === 'review') { reviewed = true; return refresh(); }
  if (!isAdmin()) return toast('Only an admin can run payroll');
  busy = true; refresh(); toast(action === 'create' ? 'Getting employees…' : action === 'calculate' ? 'Calculating salary slips…' : 'Submitting salary slips…');
  try { S.pay = await api().post('/api/v1/payroll/run', { action }); toast(action === 'create' ? 'Attendance locked and employees added' : action === 'calculate' ? 'Salary slips calculated' : 'Salary slips approved and published'); }
  catch (e) { toast(e.message); }
  busy = false; refresh();
};
const run = () => {
  if (errorCard()) return errorCard();
  const p = S.pay, slips = p.slips, t = slips.reduce((a, s) => ({ g: a.g + s.gross, d: a.d + s.deductions, n: a.n + s.net }), { g: 0, d: 0, n: 0 });
  const n = p.step === 1 && reviewed ? 2 : p.step;
  const label = monthName(p.period.start);
  const missing = p.missingStructure.length ? `<p class="muted">${p.missingStructure.length} active employee(s) have no salary structure and will be left out: ${p.missingStructure.slice(0,6).map(e => esc(e.name)).join(', ')}${p.missingStructure.length > 6 ? '…' : ''}</p>` : '<p class="muted">Every active employee has a salary structure.</p>';
  const NOTES = [
    'Create this month\'s payroll and add every employee with a salary structure.',
    `${p.entry ? p.entry.employees : 0} employee(s) in this run.` + missing,
    'Calculate earnings and deductions for every employee (draft salary slips).',
    `${slips.length} draft salary slip(s). Approving submits them, and employees can then see their payslips.`,
    '',
  ];
  const ACTION = ['create', 'review', 'calculate', 'submit'];
  const body = n < 4
    ? `<p style="margin-bottom:12px">${NOTES[n]}</p>${busy ? '<p class="muted">Working…</p>' : isAdmin() ? btn(STEPS[n] + ' →', 'pay-step', ACTION[n], 'pri') : '<p class="muted">Only an admin can run payroll.</p>'}`
    : `<p style="margin-bottom:12px">Payroll for ${label} is approved and payslips are published. The bank payment file is made in accounts (not connected yet).</p>`;
  return `<div class="grid g3">${stat('Gross', money(t.g), slips.length + ' payslip(s)')}${stat('Deductions', money(t.d), 'Tax, fund, insurance')}${stat('Net payable', money(t.n), label)}</div>
    ${card(label + ' run', `<div class="steps">${STEPS.map((s, i) => `<div class="step ${i < n ? 'ok' : i === n ? 'now' : ''}"><i>${i < n ? '✓' : i + 1}</i>${s}</div>`).join('')}</div><div class="empty">${body}</div>`,
      pill(n >= 4 ? 'Completed' : `Step ${n + 1} of ${STEPS.length}`, n >= 4 ? 'good' : ''))}`;
};

/* ---------- payslips ---------- */
/* people without salary access (role view) see only their own payslip */
const visibleSlips = () => (HX.can && !HX.can('salary')) ? S.pay.slips.filter(s => s.emp === S.me) : S.pay.slips;
/* ---------- NUI-49: my pay: profile, every payslip with download, promotions and salary changes ---------- */
let hist = null, histErr = '', histFor = null;
async function loadHistory() {
  try { hist = await api().get('/api/v1/payroll/history'); histErr = ''; } catch (e) { hist = null; histErr = e.message; }
  histFor = S.me; refresh();
}
const fmtDay = d => d ? new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}) : '—';
const myPay = () => {
  if (histFor !== S.me) return card('My pay', '<div class="empty">Loading…</div>');
  if (!hist) return card('My pay', `<p class="muted">${esc(histErr || 'No pay history yet.')}</p>`);
  const p = hist.profile;
  const head = `<div class="grid g4">${stat('Joined', fmtDay(p.joined), p.department || '')}${stat('Designation', esc(p.designation || '—'), p.grade ? 'Grade ' + esc(p.grade) : '')}${stat('Payslips', hist.slips.length, hist.slips[0] ? 'Latest: ' + monthName(hist.slips[0].from) : 'None published yet')}${stat('Last net pay', hist.slips[0] ? money(hist.slips[0].net) : '—', hist.slips[0] ? monthName(hist.slips[0].from) : '')}</div>`;
  const list = card('My payslips', hist.slips.length ? table(['Month','Gross','Deductions','Net',''], hist.slips.map(x => `<tr><td><b>${esc(monthName(x.from))}</b></td><td>${money(x.gross)}</td><td>${money(x.deductions)}</td><td><b>${money(x.net)}</b></td><td class="num" style="white-space:nowrap">${btn('View','payslip-id',x.id,'sm')} <a class="btn sm" href="/api/v1/payroll/payslip/pdf?id=${encodeURIComponent(x.id)}" target="_blank" rel="noopener">PDF</a></td></tr>`)) : '<div class="empty">No payslips are published for you yet. They appear here after each month\'s payroll is approved.</div>', 'From your first month to the latest');
  const promos = card('Promotions', hist.promotions.length ? table(['Date','Change'], hist.promotions.map(x => `<tr><td>${fmtDay(x.date)}</td><td>${x.changes.map(c => `${esc(c.what)}: ${esc(c.from || '—')} → <b>${esc(c.to)}</b>`).join('<br>') || '—'}</td></tr>`)) : '<div class="empty">No promotions recorded yet.</div>');
  const incs = card('Salary revisions', hist.increments.length ? table(['From','Base salary','Change','Structure'], hist.increments.map(x => `<tr><td>${fmtDay(x.from)}</td><td><b>${money(x.base)}</b></td><td>${x.change === null ? '<span class="muted">Starting salary</span>' : `${x.change >= 0 ? '+' : ''}${money(x.change)}${x.pct !== null ? ` (${x.pct >= 0 ? '+' : ''}${x.pct}%)` : ''}`}</td><td class="muted">${esc(x.structure)}</td></tr>`)) : '<div class="empty">No salary revisions recorded yet.</div>');
  return head + list + `<div class="grid g2">${promos}${incs}</div>`;
};
A['payslip-id'] = id => openSlip(id);
hooks.push((animate, view, key) => { if (key === 'payroll:1' && histFor !== S.me) loadHistory(); });

const payslips = () => {
  const mine = S.me && (S.staff || []).some(p => p.id === S.me) ? myPay() : '';
  if (errorCard()) return mine + errorCard();
  const slips = visibleSlips();
  /* people without salary access only have their own pay */
  if (HX.can && !HX.can('salary')) return mine || card('My pay', '<p class="muted">Your sign-in email is not on an employee record, so there is no pay history.</p>');
  return mine + card('Everyone · ' +monthName(S.pay.period.start), table(['Employee','<span>Gross</span>','Net','Status',''], slips.map(s => `<tr tabindex="0" data-act="payslip" data-arg="${esc(s.emp)}"><td>${who(s.empName, s.emp)}</td><td>${money(s.gross)}</td><td><b>${money(s.net)}</b></td><td>${pill(s.status, s.status === 'Submitted' ? 'good' : 'warn')}</td><td class="num">View →</td></tr>`)), slips.length ? `${slips.length} payslip(s)` : S.pay.slips.length ? 'No payslip for you this month' : 'No payslips yet: run payroll first');
};
A.payslip = async empId => {
  if (S.payError && empId !== S.me) return toast('Payroll is not available: ' + S.payError);
  const s = S.pay && visibleSlips().find(x => x.emp === empId);
  /* NUI-49: no payslip this month: open My pay (history, joining date, designation) instead of a dead end */
  if (!s) { if (empId === S.me && A.go) return A.go('payroll:1'); return toast('No payslip for this month yet'); }
  return openSlip(s.id);
};
async function openSlip(id) { /* NUI-49: any month, by payslip id */
  let d;
  try { d = await api().get('/api/v1/payroll/payslip?id=' + encodeURIComponent(id)); } catch (e) { return toast(e.message); }
  const line = ([k, v]) => `<div class="row"><span class="grow">${esc(k)}</span><b>${money(v)}</b></div>`;
  open(`<h2>Payslip · ${esc(monthName(d.from))}</h2>${who(d.empName, (d.designation ? d.designation + ' · ' : '') + d.emp)}
    <p class="muted" style="margin-top:8px">${esc(d.paymentDays)} of ${esc(d.workingDays)} working days paid · ${esc(d.status)}</p>
    <h3 style="margin-top:14px">Earnings</h3>${d.earnings.map(line).join('') || '<div class="empty">None</div>'}
    <h3 style="margin-top:14px">Deductions</h3>${d.deductions.map(line).join('') || '<div class="empty">None</div>'}
    <div class="card hero" style="margin:16px 0 0"><span>Net pay</span><span class="clock time">${money(d.net)}</span></div>
    <div class="foot"><a class="btn pri" href="/api/v1/payroll/payslip/pdf?id=${encodeURIComponent(d.id)}" target="_blank" rel="noopener">Download PDF</a></div>`, 'drawer');
}

/* ---------- salary components (feature screen) ---------- */
function components() {
  if (errorCard()) return errorCard();
  return card('Salary components', table(['Component','Type','Abbreviation','Pro-rated by days','Taxable','Status'], S.pay.components.map(c => `<tr><td><b>${esc(c.name)}</b></td><td>${pill(c.type, c.type === 'Earning' ? 'good' : '')}</td><td>${esc(c.abbr)}</td><td>${c.paymentDays ? 'Yes' : 'No'}</td><td>${c.taxable ? 'Yes' : 'No'}</td><td>${pill(c.active ? 'Active' : 'Disabled', c.active ? 'good' : '')}</td></tr>`)), 'From the HR backend; edit structures there');
}

const payroll = modules.find(m => m.id === 'payroll');
if (payroll) { payroll.tabs[0][1] = run; payroll.tabs[1][1] = payslips; }
})();
