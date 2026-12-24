/* NUI-4: Leave and absence on live Frappe HR data.
   Replaces the sample leave data (S.leaves, S.leaveBal, S.holidays) with data from /api/v1/leave and
   connects Apply, Approve and Reject. Loaded before enterprise.js so approvals keep their permission
   check and audit-log entry. */
(() => {
const {S,$,esc,person,who,pill,bar,card,table,btn,open,close,toast,refresh,actions:A,modules} = HX;
const api = () => window.HuptleAPI;
const M = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const name = l => l.empName || person(l.emp).name;
const fmt = d => { const x = new Date(d + 'T00:00Z'); return `${x.getUTCDate()} ${M[x.getUTCMonth()].slice(0,3)} ${x.getUTCFullYear()}`; };
const meIsEmployee = () => (S.staff || []).some(p => p.id === S.leaveMe);
/* NUI-48: days you can still apply for = allocated - taken - waiting for approval */
const leftOf = b => Math.max(0, b.total - b.used - (b.pending || 0));
const NOTE = { 'Leave Without Pay': 'Unpaid, no fixed limit. Attach your manager\'s approval for long leave.', 'Compensatory Off': 'Earned by working on a weekly off or holiday with approval.', 'Sick Leave': 'A medical certificate may be needed for longer sick leave. You can attach it below.' };
/* NUI-60: a one-day leave shows one date, not "31 Dec 2026 to 31 Dec 2026" */
const span = l => l.from === l.to ? fmt(l.from) : `${fmt(l.from)} to ${fmt(l.to)}`;
const noAlloc = t => /without pay/i.test(t) ? 'Unpaid · no limit' : /compensatory/i.test(t) ? 'Earned when you work an off day' : 'Not allocated';
const fileLink = l => l.file ? ` <a href="/api/v1/leave/${encodeURIComponent(l.id)}/file" target="_blank" rel="noopener" title="${esc(l.file)}">📎</a>` : '';
const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('Could not read the file.')); r.readAsDataURL(f); });

/* ---------- load ---------- */
async function loadLeave() {
  try {
    const r = await api().get('/api/v1/leave');
    S.leaves = r.leaves; S.leaveBal = r.balance; S.holidays = r.holidays; S.leaveTypes = r.types; S.leaveMe = r.meId; S.leaveError = null;
    if (r.meId) S.me = r.meId;
  } catch (e) {
    S.leaves = []; S.leaveBal = {}; S.holidays = {}; S.leaveTypes = []; S.leaveError = e.message;
  }
  /* Holiday calendars feature screen: show the live holiday list, read-only */
  const f = HX.fx && HX.fx.leave && HX.fx.leave.find(x => x.slug === 'holiday-calendars');
  if (f) { f.rows = Object.keys(S.holidays).sort().map(d => [S.holidays[d], fmt(d), 'All', 'Public']); f.add = null; if (S.fx) delete S.fx['leave/holiday-calendars']; }
}
api().register(loadLeave);
['leave:0', 'leave:1', 'leave:2', 'leave:holiday-calendars'].forEach(k => api().LIVE.add(k));
api().PARTIAL['home:0'] = 'Approvals, leave, pay, goals and tickets are live. Announcements are sample data.'; /* NUI-11/12: updated as modules went live */

/* ---------- working days preview (Frappe calculates the final number) ---------- */
const dayCount = (a, b) => { let n = 0; if (!a || !b) return 0; for (let d = new Date(a + 'T00:00Z'), end = new Date(b + 'T00:00Z'); d <= end; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6 && !S.holidays[d.toISOString().slice(0,10)]) n++; return n; };

/* ---------- apply ---------- */
A['leave-new'] = () => {
  if (S.leaveError) return toast('Leave is not available: ' + S.leaveError);
  const staff = S.staff || [];
  if (!staff.length) return toast('No employees found in the HR backend');
  if (!S.leaveTypes.length) return toast('No leave types are set up in the HR backend yet');
  /* NUI-45: start on the next working day (today may be a weekend, which the HR backend refuses) */
  const nd = new Date(); while ([0, 6].includes(nd.getDay()) || (S.holidays || {})[nd.toISOString().slice(0,10)]) nd.setDate(nd.getDate() + 1);
  const today = nd.toISOString().slice(0,10);
  /* NUI-45: balances are known for the signed-in person only, so they show only when applying for yourself */
  const typeOpts = emp => S.leaveTypes.map(t => opt(t, t + (emp === S.me && S.leaveBal[t] ? ` · ${leftOf(S.leaveBal[t])} left` : ''))).join('');
  /* NUI-48: your balances at the top of the form, and who you can apply for */
  const balLine = () => { const b = Object.entries(S.leaveBal); return b.length ? `<p class="muted" id="leave-bal">Your balance: ${b.map(([k, v]) => `<b>${esc(k.replace(/ Leave$/, ''))}</b> ${leftOf(v)} of ${v.total}${v.pending ? ` (${v.pending} pending)` : ''}`).join(' · ')}</p>` : ''; };
  const people = HX.can && !HX.can('edit') ? staff.filter(p => p.id === S.me) : staff;
  const opt = (v, label, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(label)}</option>`;
  open(`<h2>Apply for leave</h2><form id="leaveform">
    ${balLine()}
    <label class="f">Employee<select name="employee">${(people.length ? people : staff).map(p => opt(p.id, `${p.name} (${p.id})`, p.id === S.me)).join('')}</select></label>
    <label class="f">Leave type<select name="leave_type">${typeOpts(S.me)}</select></label>
    <label class="f">From<input name="from_date" type="date" required value="${today}"></label>
    <label class="f">To<input name="to_date" type="date" required value="${today}"></label>
    <label class="f" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="half_day" style="width:auto"> Half day</label>
    <p class="muted" id="leave-note"></p>
    <label class="f">Reason<textarea name="reason" rows="3" maxlength="1000"></textarea></label>
    <label class="f">Supporting document (optional)<input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg"><small class="muted">Medical certificate, or your manager's approval email for long leave. PDF or image, up to 5 MB.</small></label>
    <p class="muted" id="leave-days"></p>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Submit request</button></div></form>`);
  const f = $('#leaveform');
  const calc = () => { const d = new FormData(f), n = dayCount(d.get('from_date'), d.get('to_date')); $('#leave-days').textContent = `About ${d.get('half_day') ? 0.5 : n} working day(s). Weekends and holidays are excluded.`; $('#leave-note').textContent = NOTE[d.get('leave_type')] || ''; };
  f.addEventListener('input', calc); calc();
  f.employee.addEventListener('change', () => { const t = f.leave_type.value; f.leave_type.innerHTML = typeOpts(f.employee.value); f.leave_type.value = t; });
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector('.btn.pri'); b.disabled = true;
    const v = Object.fromEntries(new FormData(f)); v.half_day = !!v.half_day;
    const doc = f.file.files[0]; delete v.file;
    if (doc && doc.size > 5 * 1024 * 1024) { b.disabled = false; return toast('The document must be under 5 MB'); }
    try { if (doc) v.file = { name: doc.name, data: await readFile(doc) };
      const r = await api().post('/api/v1/leave', v); await loadLeave(); close(); refresh(); toast(r.fileError || `Request ${r.leave.id} for ${r.leave.days} day(s) submitted${doc ? ' with the document' : ''}`); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};

/* ---------- approve / reject (enterprise.js wraps this with the permission check and audit log) ---------- */
A['leave-set'] = async a => {
  const i = a.lastIndexOf(':'), id = a.slice(0, i), status = a.slice(i + 1);
  try { await api().post(`/api/v1/leave/${encodeURIComponent(id)}/decision`, { status }); toast(`${id}: ${status.toLowerCase()}`); }
  catch (e) { toast(e.message); }
  await loadLeave(); refresh();
};

/* ---------- screens ---------- */
let monthOffset = 0;
A['leave-month'] = d => { monthOffset += +d; refresh(); };
const calendar = () => {
  const base = new Date(); base.setUTCDate(1); base.setUTCMonth(base.getUTCMonth() + monthOffset);
  const y = base.getUTCFullYear(), m = base.getUTCMonth(), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  let cells = DAYS.map(d => `<b>${d}</b>`).join('') + '<span></span>'.repeat((new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7);
  for (let d = 1; d <= last; d++) {
    const iso = `${y}-${String(m + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`, wd = new Date(iso + 'T00:00Z').getUTCDay(), hol = S.holidays[iso];
    const off = wd % 6 && !hol ? S.leaves.filter(l => l.status !== 'Rejected' && l.status !== 'Cancelled' && l.from <= iso && l.to >= iso) : [];
    cells += `<div class="day ${wd % 6 ? '' : 'we'} ${hol ? 'hol' : ''}"><strong>${d}</strong>${hol ? `<span>${esc(hol)}</span>` : ''}${off.map(l => `<span data-tip="${esc(name(l))}: ${esc(l.type)}, ${esc(l.status)}">${esc(name(l).split(' ')[0])}${l.status === 'Pending' ? ' ?' : ''}</span>`).join('')}</div>`;
  }
  return { title: `${M[m]} ${y}`, html: `<div class="toolbar">${btn('← Previous','leave-month','-1','sm')}${btn('Next →','leave-month','1','sm')}</div><div class="tablewrap"><div class="cal" style="min-width:520px">${cells}</div></div>` };
};
const errorCard = () => S.leaveError ? card('Leave', `<p class="muted">Could not load leave: ${esc(S.leaveError)}</p>`) : '';
const myLeave = () => {
  if (errorCard()) return errorCard();
  const bal = Object.entries(S.leaveBal);
  const stats = !meIsEmployee()
    ? card('Your balances', '<p class="muted">Your sign-in email is not on an employee record in the HR backend, so there are no personal balances. Ask HR to set it as the employee\'s user or work email.</p>')
    : (bal.length ? `<div class="grid g4">${bal.map(([k,b]) => `<div class="card stat"><div class="k">${esc(k)}</div><div class="v">${leftOf(b)}</div><div class="d">of ${b.total} days left${b.pending ? ` · ${b.pending} pending` : ''}</div>${bar(b.total ? leftOf(b) / b.total * 100 : 0)}</div>`).join('')}</div>` : '')
      /* NUI-48: every leave type, including the ones not allocated (comp-off, leave without pay) */
      + card('Leave balance by type', table(['Leave type','Entitled','Used','Pending approval','Left'], S.leaveTypes.map(t => { const b = S.leaveBal[t];
          return b ? `<tr><td><b>${esc(t)}</b></td><td>${b.total}</td><td>${b.used}</td><td>${b.pending || 0}</td><td><b>${leftOf(b)}</b></td></tr>` : `<tr><td><b>${esc(t)}</b></td><td colspan="4" class="muted">${noAlloc(t)}</td></tr>`; })), 'From the HR system, for this leave year');
  const mine = S.leaves.filter(l => l.emp === S.me);
  return stats + card('My requests', table(['Request','Type','Dates','Days','Status'], mine.map(l => `<tr><td class="muted">${esc(l.id)}${fileLink(l)}</td><td>${esc(l.type)}</td><td data-dates="${esc(l.from)} ${esc(l.to)}">${span(l)}</td><td>${l.days}</td><td>${pill(l.status)}</td></tr>`)), `${mine.length} request(s)`);
};
const approvals = () => {
  if (errorCard()) return errorCard();
  const list = S.leaves.filter(l => l.emp !== S.me).sort((a, b) => (a.status === 'Pending' ? 0 : 1) - (b.status === 'Pending' ? 0 : 1) || b.from.localeCompare(a.from));
  return card('Team requests', table(['Employee','Type','Dates','Days','Reason','Decision'], list.map(l => `<tr><td>${who(name(l), person(l.emp).dept)}</td><td>${esc(l.type)}</td><td data-dates="${esc(l.from)} ${esc(l.to)}">${span(l)}</td><td>${l.days}</td><td>${esc(l.reason)}${fileLink(l)}</td><td style="white-space:nowrap">${l.status === 'Pending' ? btn('Approve','leave-set',l.id + ':Approved','sm pri') + ' ' + btn('Reject','leave-set',l.id + ':Rejected','sm danger') : pill(l.status)}</td></tr>`)), 'Pending first, then the last 4 months');
};
const teamCal = () => { if (errorCard()) return errorCard(); const c = calendar(); return card(c.title, c.html, '? marks a pending request'); };

const leave = modules.find(m => m.id === 'leave');
if (leave) { leave.tabs[0][1] = myLeave; leave.tabs[1][1] = approvals; leave.tabs[2][1] = teamCal; }
})();
