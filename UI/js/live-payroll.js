/* NUI-7: Payroll on live Frappe HR data.
   - Run payroll: this month's Payroll Entry in 5 steps (lock = create and get employees, review, calculate slips, approve = submit slips)
   - Payslips: this month's salary slips; open one for earnings, deductions and the PDF
   - Salary structures and components: the salary components set up in the HR backend
   Loaded before enterprise.js so payslip access keeps its permission check. */
(() => {
const {S,esc,money,who,pill,stat,card,table,btn,open,toast,refresh,actions:A,modules} = HX;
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
const payslips = () => {
  if (errorCard()) return errorCard();
  const slips = visibleSlips();
  return card(monthName(S.pay.period.start), table(['Employee','<span>Gross</span>','Net','Status',''], slips.map(s => `<tr tabindex="0" data-act="payslip" data-arg="${esc(s.emp)}"><td>${who(s.empName, s.emp)}</td><td>${money(s.gross)}</td><td><b>${money(s.net)}</b></td><td>${pill(s.status, s.status === 'Submitted' ? 'good' : 'warn')}</td><td class="num">View →</td></tr>`)), slips.length ? `${slips.length} payslip(s)` : S.pay.slips.length ? 'No payslip for you this month' : 'No payslips yet: run payroll first');
};
A.payslip = async empId => {
  if (S.payError) return toast('Payroll is not available: ' + S.payError);
  const s = S.pay && visibleSlips().find(x => x.emp === empId);
  if (!s) return toast('No payslip for this month yet');
  let d;
  try { d = await api().get('/api/v1/payroll/payslip?id=' + encodeURIComponent(s.id)); } catch (e) { return toast(e.message); }
  const line = ([k, v]) => `<div class="row"><span class="grow">${esc(k)}</span><b>${money(v)}</b></div>`;
  open(`<h2>Payslip · ${esc(monthName(d.from))}</h2>${who(d.empName, (d.designation ? d.designation + ' · ' : '') + d.emp)}
    <p class="muted" style="margin-top:8px">${esc(d.paymentDays)} of ${esc(d.workingDays)} working days paid · ${esc(d.status)}</p>
    <h3 style="margin-top:14px">Earnings</h3>${d.earnings.map(line).join('') || '<div class="empty">None</div>'}
    <h3 style="margin-top:14px">Deductions</h3>${d.deductions.map(line).join('') || '<div class="empty">None</div>'}
    <div class="card hero" style="margin:16px 0 0"><span>Net pay</span><span class="clock time">${money(d.net)}</span></div>
    <div class="foot"><a class="btn pri" href="/api/v1/payroll/payslip/pdf?id=${encodeURIComponent(d.id)}" target="_blank" rel="noopener">Download PDF</a></div>`, 'drawer');
};

/* ---------- salary components (feature screen) ---------- */
function components() {
  if (errorCard()) return errorCard();
  return card('Salary components', table(['Component','Type','Abbreviation','Pro-rated by days','Taxable','Status'], S.pay.components.map(c => `<tr><td><b>${esc(c.name)}</b></td><td>${pill(c.type, c.type === 'Earning' ? 'good' : '')}</td><td>${esc(c.abbr)}</td><td>${c.paymentDays ? 'Yes' : 'No'}</td><td>${c.taxable ? 'Yes' : 'No'}</td><td>${pill(c.active ? 'Active' : 'Disabled', c.active ? 'good' : '')}</td></tr>`)), 'From the HR backend; edit structures there');
}

const payroll = modules.find(m => m.id === 'payroll');
if (payroll) { payroll.tabs[0][1] = run; payroll.tabs[1][1] = payslips; }
})();
