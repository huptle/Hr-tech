/* NUI-6: Time and attendance on live Frappe HR data.
   - Clock in / out = Employee Checkin for your own employee record (Home and My attendance)
   - My attendance: punches and attendance status for the last 14 days, your correction requests
   - Shift roster: weekly view of Shift Assignments; select a cell to assign a shift
   - Attendance regularisation: correction requests (Attendance Request), approve or reject
   Loaded before enterprise.js. */
(() => {
const {S,$,esc,who,pill,card,table,btn,open,close,toast,refresh,actions:A,modules} = HX;
const api = () => window.HuptleAPI;
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const SH = ['M','E','N'];  /* colour classes from the prototype, reused in order of shift start time */
const fmt = d => new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', timeZone:'UTC'});
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0,10); };
const isEmployee = () => !!(S.att && S.att.meId);
let week = null;

async function loadTime() {
  try {
    const r = await api().get('/api/v1/attendance' + (week ? '?week=' + week : ''));
    S.att = r; S.attError = null; week = r.roster.weekStart;
    /* HR backend times are Indian Standard Time */
    S.clockedAt = r.clockedInAt ? new Date(r.clockedInAt.replace(' ', 'T') + '+05:30').getTime() : null;
  } catch (e) { S.att = null; S.attError = e.message; S.clockedAt = null; }
  const f = HX.fx && HX.fx.time && HX.fx.time.find(x => x.slug === 'attendance-regularisation');
  if (f) { f.kind = 'custom'; f.add = null; f.render = regularisation; }
}
api().register(loadTime);
['time:0', 'time:1', 'time:attendance-regularisation'].forEach(k => api().LIVE.add(k));

/* ---------- clock in / out ---------- */
/* NUI-51: clock-in is only for employees HR has marked Remote; office attendance comes from the office */
HX.canClock = () => !S.att || S.att.workMode === 'Remote';
A.punch = async () => {
  if (S.attError) return toast('Attendance is not available: ' + S.attError);
  if (!HX.canClock()) return toast('Clock-in is for remote employees. Your attendance is recorded at the office.');
  if (!isEmployee()) return toast('Your sign-in email is not on an employee record, so you cannot clock in.');
  const type = S.clockedAt ? 'OUT' : 'IN';
  try { const r = await api().post('/api/v1/attendance/checkin', { log_type: type }); await loadTime(); refresh(); toast(`Clocked ${type === 'IN' ? 'in' : 'out'} at ${String(r.time).slice(11,16)}`); }
  catch (e) { toast(e.message); }
};

/* ---------- correction requests ---------- */
const reqForm = () => {
  const staff = S.staff || [], today = S.att ? S.att.today : new Date().toISOString().slice(0,10);
  open(`<h2>Request attendance correction</h2><form id="attform">
    <label class="f">Employee<select name="employee">${staff.map(p => `<option value="${esc(p.id)}" ${p.id === S.me ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('')}</select></label>
    <label class="f">From<input name="from_date" type="date" required value="${today}"></label>
    <label class="f">To<input name="to_date" type="date" required value="${today}"></label>
    <label class="f">Reason<select name="reason"><option>On Duty</option><option>Work From Home</option></select></label>
    <label class="f">Explanation<textarea name="explanation" rows="3" maxlength="1000" placeholder="For example: forgot to clock out, client visit"></textarea></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Send request</button></div></form>`);
  $('#attform').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { const r = await api().post('/api/v1/attendance/requests', Object.fromEntries(new FormData(e.target))); await loadTime(); close(); refresh(); toast(`Request ${r.id} sent`); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
A['att-req-new'] = reqForm;
A['att-req-set'] = async a => {
  const i = a.lastIndexOf(':'), id = a.slice(0, i), status = a.slice(i + 1);
  if (status === 'Rejected' && !confirm(`Reject ${id}? The request will be removed.`)) return;
  try { await api().post(`/api/v1/attendance/requests/${encodeURIComponent(id)}/decision`, { status }); toast(`${id}: ${status.toLowerCase()}`); }
  catch (e) { toast(e.message); }
  await loadTime(); refresh();
};
const reqRows = list => list.map(r => `<tr><td>${who(r.empName, r.reason)}</td><td>${fmt(r.from)}${r.to !== r.from ? ' to ' + fmt(r.to) : ''}</td><td>${esc(r.explanation)}</td><td style="white-space:nowrap">${r.status === 'Pending' && r.emp !== S.me ? btn('Approve','att-req-set',r.id + ':Approved','sm pri') + ' ' + btn('Reject','att-req-set',r.id + ':Rejected','sm danger') : pill(r.status)}</td></tr>`);
function regularisation() {
  if (S.attError) return card('Attendance', `<p class="muted">Could not load attendance: ${esc(S.attError)}</p>`);
  const list = [...S.att.requests].sort((a, b) => (a.status === 'Pending' ? 0 : 1) - (b.status === 'Pending' ? 0 : 1));
  return `<div class="toolbar">${btn('+ Request correction','att-req-new','','pri')}<span class="muted">Approving marks the attendance in the HR backend.</span></div>`
    + card('Correction requests', table(['Employee','Dates','Explanation','Decision'], reqRows(list)), 'Pending first, last 90 days');
}

/* ---------- screens ---------- */
const errorCard = () => S.attError ? card('Attendance', `<p class="muted">Could not load attendance: ${esc(S.attError)}</p>`) : '';
const myAttendance = () => {
  if (errorCard()) return errorCard();
  const hero = !HX.canClock() ? `<div class="card hero"><div><h2>Office attendance</h2><p>You work ${esc(S.att.workMode || 'On-site')}, so your attendance is recorded at the office. Clock-in here is for remote employees; ask HR if you work remotely.</p></div></div>` /* NUI-51 */
    : `<div class="card hero"><div><h2>${S.clockedAt ? 'You are clocked in' : 'Not clocked in'}</h2><p>${isEmployee() ? 'Remote work: punches are saved to the HR backend.' : 'Your sign-in email is not on an employee record, so clock-in is off.'}</p></div><div class="clock"><span class="time js-timer">${HX.home.elapsed()}</span>${btn(S.clockedAt ? 'Clock out' : 'Clock in','punch')}</div></div>`;
  const days = card('Last 14 days', table(['Day','In','Out','Worked','Status'], S.att.days.map(d => `<tr><td>${fmt(d.date)}</td><td>${esc(d.in) || '—'}</td><td>${esc(d.out) || '—'}</td><td><b>${esc(d.worked) || '—'}</b></td><td>${d.status ? pill(d.status, /present|work from home|on duty/i.test(d.status) ? 'good' : /absent/i.test(d.status) ? 'bad' : 'warn') : ''}</td></tr>`)));
  const mine = S.att.requests.filter(r => r.emp === S.me);
  const reqs = card('My correction requests', table(['Request','Dates','Status'], mine.map(r => `<tr><td>${esc(r.reason)}</td><td>${fmt(r.from)}${r.to !== r.from ? ' to ' + fmt(r.to) : ''}</td><td>${pill(r.status)}</td></tr>`)) + `<div class="foot">${btn('+ Request correction','att-req-new','','sm')}</div>`);
  return hero + `<div class="grid g21">${days}${reqs}</div>`;
};

/* roster: one row per employee, a cell per day of the week */
A['roster-week'] = async d => { week = addDays(week, 7 * +d); await loadTime(); refresh(); };
A['roster-cell'] = a => {
  const [emp, day] = a.split('|'), types = S.att.roster.shiftTypes;
  if (!types.length) return toast('Create shift types in the HR backend first (Shift Type)');
  open(`<h2>Assign shift</h2><p class="muted">${esc(HX.person(emp).name)}</p><form id="shiftform">
    <input type="hidden" name="employee" value="${esc(emp)}">
    <label class="f">Shift<select name="shift_type">${types.map(t => `<option value="${esc(t.name)}">${esc(t.name)} (${esc(String(t.start_time).slice(0,5))}–${esc(String(t.end_time).slice(0,5))})</option>`).join('')}</select></label>
    <label class="f">From<input name="start_date" type="date" required value="${day}"></label>
    <label class="f">To (optional)<input name="end_date" type="date" value="${day}"></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Assign</button></div></form>`);
  $('#shiftform').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { await api().post('/api/v1/attendance/shifts', Object.fromEntries(new FormData(e.target))); await loadTime(); close(); refresh(); toast('Shift assigned'); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
const roster = () => {
  if (errorCard()) return errorCard();
  const r = S.att.roster, dates = DAYS.map((_, i) => addDays(r.weekStart, i));
  const cls = name => { const i = r.shiftTypes.findIndex(t => t.name === name); return 'sh-' + (i < 0 ? 'O' : SH[i % SH.length]); };
  const code = name => name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const on = (emp, d) => r.assignments.find(a => a.emp === emp && a.from <= d && (!a.to || a.to >= d));
  const staff = S.staff || [];
  const rows = staff.map(p => `<tr><td>${who(p.name, p.dept)}</td>${dates.map(d => { const a = on(p.id, d);
    return `<td><button class="shift ${a ? cls(a.shift) : 'sh-O'}" data-act="roster-cell" data-arg="${esc(p.id)}|${d}" data-tip="${a ? esc(a.shift) : 'No shift'}: select to assign" aria-label="${esc(p.name)} ${d} ${a ? esc(a.shift) : 'no shift'}">${a ? esc(code(a.shift)) : '–'}</button></td>`; }).join('')}</tr>`).join('');
  const legend = r.shiftTypes.length ? r.shiftTypes.map(t => `<span><span class="pill ${cls(t.name)}">${esc(code(t.name))}</span> ${esc(t.name)}</span>`).join('') : '<span class="muted">No shift types yet. Create them in the HR backend (Shift Type).</span>';
  return card(`Week of ${fmt(r.weekStart)}`, `<div class="toolbar">${btn('← Previous week','roster-week','-1','sm')}${btn('Next week →','roster-week','1','sm')}</div>
    <div class="tablewrap"><table class="roster"><thead><tr><th>Employee</th>${dates.map((d, i) => `<th>${DAYS[i]} ${new Date(d + 'T00:00Z').getUTCDate()}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    <div class="toolbar" style="margin-top:14px">${legend}</div>
    <h3 style="margin-top:8px">Coverage (people on shift)</h3>${HX.bars(dates.map((d, i) => [DAYS[i], staff.filter(p => on(p.id, d)).length]))}`, 'Select a cell to assign a shift');
};

const time = modules.find(m => m.id === 'time');
if (time) { time.tabs[0][1] = myAttendance; time.tabs[1][1] = roster; }
/* NUI-51: work mode on the employee's profile; HR and Admin can change it */
const profile = A.profile;
A.profile = id => {
  profile(id);
  const d = document.querySelector('.drawer'); if (!d || !S.att) return;
  const mode = (S.att.workModes || {})[id] || (id === S.me ? S.att.workMode : '') || 'On-site';
  const edit = HX.can && HX.can('edit');
  d.querySelector('.nui-wm')?.remove();
  /* NUI-59: label and value on one line like the other rows, the note on its own line underneath */
  const html = `<div class="row nui-wm"><span class="grow muted">Work mode</span>${edit
    ? `<select data-in="work-mode" data-id="${esc(id)}" aria-label="Work mode">${['On-site','Hybrid','Remote'].map(m => `<option ${m === mode ? 'selected' : ''}>${m}</option>`).join('')}</select>` : `<b>${esc(mode)}</b>`}<small class="muted nui-wm-note">Only Remote employees clock in on Huptle</small></div>`;
  const anchor = d.querySelector('.row'); if (anchor) anchor.insertAdjacentHTML('beforebegin', html); else d.insertAdjacentHTML('beforeend', html);
};
HX.inputs['work-mode'] = async (v, el, type) => {
  if (type !== 'change') return;
  try { await api().post('/api/v1/attendance/workmode', { employee: el.dataset.id, mode: v }); toast(`Work mode set to ${v}`); await loadTime(); }
  catch (e) { toast(e.message); }
};
})();
