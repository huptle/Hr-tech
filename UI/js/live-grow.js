/* NUI-11: Performance, Learning and Skills on live Frappe HR data.
   - Performance > Goals: your goals (drag the slider to save progress) and the team's goals (Frappe Goal)
   - Performance > Review cycle: appraisal cycles; create one, start it, close it (Frappe Appraisal Cycle)
   - Learning > Courses: training events by type; create, enrol yourself, mark completed (Frappe Training Event)
   - Talent and careers > Skills matrix: levels 1 to 4 per employee and skill (Frappe Skill, Employee Skill Map)
   Feedback and improvement plans, calibration, certifications, succession and career paths have no backend yet.
   S.goals holds your own goals ({t, p}) so Home keeps working. Loaded before enterprise.js. */
(() => {
const {S,$,esc,who,pill,card,table,btn,bar,open,close,toast,refresh,actions:A,inputs:I,modules} = HX;
const api = () => window.HuptleAPI;
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}) : '';
const time = d => d ? String(d).slice(11, 16) : '';
let cat = 'All';

async function loadGrow() {
  try { const r = await api().get('/api/v1/grow'); S.grow = r; S.goals = r.goals.filter(g => g.emp === r.meId); S.growError = null; }
  catch (e) { S.grow = null; S.goals = []; S.growError = e.message; }
}
api().register(loadGrow);
['performance:0', 'performance:2', 'learning:0', 'careers:0'].forEach(k => api().LIVE.add(k));
const reload = async () => { await loadGrow(); refresh(); };
const errorCard = () => S.growError ? card('Not available', `<p class="muted">Could not load: ${esc(S.growError)}</p>`) : '';
const send = async (body, done) => {
  try { await api().post('/api/v1/grow', body); if (done) toast(done); } catch (e) { toast(e.message); }
  await reload();
};
const formSend = (id, action, done, shape = v => v) => {
  $('#' + id).onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { await api().post('/api/v1/grow', { action, ...shape(Object.fromEntries(new FormData(e.target))) }); close(); await reload(); toast(done); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
const staffOptions = sel => (S.staff || []).map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('');
const soon = what => () => toast(`${what} is coming soon. It is not saved yet.`);

/* ---------- performance ---------- */
/* NUI-50: a goal has a description, a type (team or individual), start and due dates, KPIs/targets, an OKR link
   and an improvement plan. The same form adds and edits. */
const goalForm = (g) => {
  if (S.growError) return toast(S.growError);
  const edit = !!g; g = g || { kind: 'Individual', start: new Date().toISOString().slice(0, 10) };
  /* employees set goals for themselves; managers and HR also for others */
  const people = HX.can && !HX.can('approve') ? (S.staff || []).filter(p => p.id === S.me) : (S.staff || []);
  open(`<h2>${edit ? 'Edit goal' : 'New goal'}</h2><form id="goalform">
    <label class="f">Goal<input name="name" required maxlength="140" value="${esc(g.t || '')}" placeholder="For example: Close Q1 hiring plan"></label>
    ${edit ? '' : `<label class="f">For<select name="employee">${people.map(p => `<option value="${esc(p.id)}" ${p.id === S.me ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('')}</select></label>`}
    <label class="f">Type<select name="kind"><option ${g.kind !== 'Team' ? 'selected' : ''}>Individual</option><option ${g.kind === 'Team' ? 'selected' : ''}>Team</option></select></label>
    <label class="f">Description<textarea name="about" rows="3" maxlength="4000" placeholder="What does done look like? Any details or context.">${esc(g.about || '')}</textarea></label>
    <div class="grid g2"><label class="f">Start date<input name="start" type="date" value="${esc(g.start || '')}"></label><label class="f">Due date (optional)<input name="due" type="date" value="${esc(g.due || '')}"></label></div>
    <label class="f">KPIs / targets<textarea name="kpis" rows="2" maxlength="2000" placeholder="One per line, for example: Revenue ₹1 Mn by 31 Mar">${esc(g.kpis || '')}</textarea></label>
    <label class="f">OKR (objective and key results)<textarea name="okr" rows="2" maxlength="2000" placeholder="Which company or team objective this supports">${esc(g.okr || '')}</textarea></label>
    <label class="f">Improvement plan (optional)<textarea name="plan" rows="2" maxlength="2000" placeholder="Support or actions agreed to reach this goal">${esc(g.plan || '')}</textarea></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">${edit ? 'Save' : 'Add'}</button></div></form>`);
  formSend('goalform', edit ? 'goal-edit' : 'goal-new', edit ? 'Goal saved' : 'Goal added', v => edit ? { ...v, id: g.id } : v);
};
A['goal-new'] = () => goalForm(null);
A['goal-edit'] = id => goalForm((S.grow?.goals || []).find(g => g.id === id));
/* the slider shows the value while dragging and saves when released */
I.goal = (v, el, type) => {
  const id = el.dataset.id, out = $('#g-' + CSS.escape(id)); if (out) out.textContent = v + '%';
  if (type === 'change') send({ action: 'goal-progress', id, progress: +v });
};
A['fb-new'] = soon('Feedback');
A['pip-new'] = soon('Improvement plans');
const track = p => pill(p >= 70 ? 'On track' : p >= 45 ? 'At risk' : 'Behind', p >= 70 ? 'good' : p >= 45 ? 'warn' : 'bad');
const slider = g => `<div class="row"><span class="grow"><b>${esc(g.t)}</b>${g.due ? ` <small class="muted">due ${fmt(g.due)}</small>` : ''}<input type="range" min="0" max="100" step="5" value="${g.p}" data-in="goal" data-id="${esc(g.id)}" aria-label="Progress for ${esc(g.t)}"></span><b id="g-${esc(g.id)}" style="width:44px">${g.p}%</b>${track(g.p)}</div>`;
/* NUI-50: click a goal to see everything about it */
const lines = t => t ? esc(t).replace(/\n/g, '<br>') : '<span class="muted">—</span>';
const goalDetail = g => `<details class="goal-more" style="margin:-4px 0 10px;padding:0 4px"><summary class="muted" style="cursor:pointer">Details${g.kind === 'Team' ? ' · Team goal' : ' · Individual goal'}</summary>
  <div class="grid g2" style="margin-top:8px">
    <div><small class="muted">Goal</small><div><b>${esc(g.t)}</b></div></div><div><small class="muted">Type</small><div>${esc(g.kind || 'Individual')} goal</div></div>
    <div><small class="muted">Start date</small><div>${fmt(g.start) || '—'}</div></div><div><small class="muted">Due date</small><div>${fmt(g.due) || '—'}</div></div>
  </div>
  <div style="margin-top:8px"><small class="muted">Description</small><div>${lines(g.about)}</div></div>
  <div style="margin-top:8px"><small class="muted">KPIs / targets</small><div>${lines(g.kpis)}</div></div>
  <div style="margin-top:8px"><small class="muted">OKR</small><div>${lines(g.okr)}</div></div>
  <div style="margin-top:8px"><small class="muted">Improvement plan</small><div>${lines(g.plan)}</div></div>
  ${g.cycle ? `<div style="margin-top:8px"><small class="muted">Review cycle</small><div>${esc(g.cycle)}</div></div>` : ''}
  <div style="margin-top:8px">${btn('Edit','goal-edit',g.id,'sm')}</div></details>`;
const goals = () => {
  if (errorCard()) return errorCard();
  const mine = S.goals, team = S.grow.goals.filter(g => g.emp !== S.grow.meId);
  return card('My goals', mine.map(g => slider(g) + goalDetail(g)).join('') || `<div class="empty">No goals yet. ${btn('+ Goal','goal-new','','sm pri')}</div>`, S.grow.meId ? 'Drag to update' : 'Your sign-in email is not on an employee record')
    + (team.length || (HX.can && HX.can('approve')) ? card('Team goals', table(['Employee','Goal','Progress','Status','Due'], team.map(g => `<tr><td>${who(g.empName, g.emp)}</td><td>${esc(g.t)}${goalDetail(g)}</td><td style="width:200px">${bar(g.p)} <small>${g.p}%</small></td><td>${track(g.p)}</td><td>${fmt(g.due) || '—'}</td></tr>`))) : '');
};
A['cycle-new'] = () => {
  const y = new Date().getFullYear();
  open(`<h2>New review cycle</h2><form id="cycleform">
    <label class="f">Name<input name="name" required maxlength="140" value="Annual review ${y}"></label>
    <label class="f">Start<input name="start" type="date" required value="${y}-01-01"></label>
    <label class="f">End<input name="end" type="date" required value="${y}-12-31"></label>
    <p class="muted">Goal progress feeds the review score. Appraisal forms are created in the HR backend.</p>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Create</button></div></form>`);
  formSend('cycleform', 'cycle-new', 'Review cycle created');
};
A['cycle-set'] = a => { const i = a.lastIndexOf(':'); send({ action: 'cycle-status', id: a.slice(0, i), status: a.slice(i + 1) }, 'Review cycle updated'); };
const STATES = ['Not Started', 'In Progress', 'Completed'];
const cycles = () => {
  if (errorCard()) return errorCard();
  const list = S.grow.cycles.map(c => { const n = STATES.indexOf(c.status);
    const next = c.status === 'Not Started' ? btn('Start cycle','cycle-set',c.id + ':In Progress','sm pri') : c.status === 'In Progress' ? btn('Close cycle','cycle-set',c.id + ':Completed','sm') : '';
    return card(esc(c.name), `<p class="muted">${fmt(c.start)} to ${fmt(c.end)}</p><div class="steps">${STATES.map((s, i) => `<div class="step ${i < n || c.status === 'Completed' ? 'ok' : i === n ? 'now' : ''}"><i>${i < n || c.status === 'Completed' ? '✓' : i + 1}</i>${s}</div>`).join('')}</div>
      <div class="row"><span class="grow">Appraisals submitted</span><b>${c.submitted} of ${c.appraisals}</b></div>${c.appraisals ? bar(c.submitted / c.appraisals * 100) : ''}<div class="foot">${next}</div>`, pill(c.status, c.status === 'Completed' ? 'good' : c.status === 'In Progress' ? 'warn' : '')); }).join('');
  return `<div class="toolbar">${btn('+ Review cycle','cycle-new','','pri')}</div>` + (list || '<div class="empty">No review cycles yet.</div>');
};

/* ---------- learning ---------- */
A.cat = c => { cat = c; refresh(); };
A['course-new'] = () => {
  const d = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  open(`<h2>New course</h2><form id="courseform">
    <label class="f">Name<input name="name" required maxlength="140"></label>
    <label class="f">Type<select name="type">${['Workshop','Seminar','Theory','Conference','Exam','Internet','Self-Study'].map(t => `<option>${t}</option>`).join('')}</select></label>
    <label class="f">Level<select name="level"><option value="">— Any —</option><option>Beginner</option><option>Intermediate</option><option>Advance</option></select></label>
    <label class="f">Place or link<input name="location" required maxlength="140" placeholder="Training room 2, or Online"></label>
    <label class="f">Starts<input name="start" type="datetime-local" required value="${d}T10:00"></label>
    <label class="f">Ends<input name="end" type="datetime-local" required value="${d}T13:00"></label>
    <label class="f">Trainer (optional)<input name="trainer" maxlength="140"></label>
    <label class="f">Introduction<textarea name="about" rows="3" required maxlength="4000"></textarea></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Create</button></div></form>`);
  formSend('courseform', 'course-new', 'Course created');
};
A.course = id => { if (!S.grow.meId) return toast('Your sign-in email is not on an employee record'); send({ action: 'enrol', id, employee: S.grow.meId }, 'Enrolled'); };
A['course-done'] = id => { if (confirm('Mark this course completed for everyone enrolled?')) send({ action: 'course-done', id }, 'Course completed'); };
A.nominate = soon('Training needs');
const courses = () => {
  if (errorCard()) return errorCard();
  const all = S.grow.courses, types = ['All', ...new Set(all.map(c => c.cat))];
  if (!types.includes(cat)) cat = 'All';
  const cards = all.filter(c => cat === 'All' || c.cat === cat).map(c => {
    const me = c.people.find(p => p.emp === S.grow.meId);
    const mine = me ? pill(me.status === 'Completed' ? '✓ Completed' : 'Enrolled', me.status === 'Completed' ? 'good' : '') : c.status === 'Scheduled' ? btn('Enrol','course',c.id,'sm pri') : '';
    return `<div class="card"><div class="toolbar">${pill(c.cat)}${c.level ? `<span class="muted">${esc(c.level)}</span>` : ''}${c.status !== 'Scheduled' ? pill(c.status, c.status === 'Completed' ? 'good' : '') : ''}</div>
      <h3>${esc(c.t)}</h3><p class="muted">${fmt(c.start)}, ${time(c.start)} to ${time(c.end)} · ${esc(c.location)}${c.trainer ? ' · ' + esc(c.trainer) : ''}</p>
      <div class="row"><span class="grow">${c.people.length} enrolled</span></div>
      <div class="foot">${mine}${c.status === 'Scheduled' ? btn('Mark completed','course-done',c.id,'sm') : ''}</div></div>`; }).join('');
  return `<div class="toolbar">${types.map(c => `<button class="chip ${c === cat ? 'on' : ''}" data-act="cat" data-arg="${esc(c)}">${esc(c)}</button>`).join('')}</div>`
    + (cards ? `<div class="grid g3">${cards}</div>` : `<div class="empty">No courses yet. ${btn('+ Course','course-new','','sm pri')}</div>`);
};

/* ---------- skills matrix ---------- */
A['skill-new'] = () => {
  open(`<h2>Add a skill</h2><form id="skillform"><label class="f">Skill<input name="name" required maxlength="140" placeholder="For example: SQL"></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Add</button></div></form>`);
  formSend('skillform', 'skill-new', 'Skill added');
};
/* select a cell to step through the levels: none, 1 Basic, 2 Working, 3 Strong, 4 Expert, then back to 1 */
A.skill = a => { const i = a.indexOf('|'), emp = a.slice(0, i), skill = a.slice(i + 1); const now = (S.grow.skills[emp] || {})[skill] || 0;
  send({ action: 'skill-set', employee: emp, skill, level: now % 4 + 1 }); };
const LEVEL = ['Not rated', 'Basic', 'Working', 'Strong', 'Expert'];
const matrix = () => {
  if (errorCard()) return errorCard();
  const names = S.grow.skillNames, staff = S.staff || [];
  if (!names.length) return card('Team skills', `<div class="empty">No skills yet. ${btn('+ Skill','skill-new','','sm pri')}</div>`);
  return card('Team skills', `<div class="toolbar">${btn('+ Skill','skill-new','','sm')}<span class="muted">Select a cell to change the level: ${LEVEL.slice(1).map((l, i) => `${i + 1} ${l}`).join(', ')}</span></div>
    <div class="tablewrap"><table class="matrix"><thead><tr><th>Employee</th>${names.map(s => `<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>${staff.map(p => `<tr><td>${who(p.name, p.role)}</td>${names.map(s => { const l = (S.grow.skills[p.id] || {})[s] || 0;
      return `<td><button class="lvl l${l}" data-act="skill" data-arg="${esc(p.id)}|${esc(s)}" aria-label="${esc(p.name)} ${esc(s)}: ${LEVEL[l]}" data-tip="${LEVEL[l]}">${l || '–'}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`);
};

const perf = modules.find(m => m.id === 'performance');
if (perf) { perf.tabs[0][1] = goals; perf.tabs[2][1] = cycles; }
const learning = modules.find(m => m.id === 'learning');
if (learning) { learning.tabs[0][1] = courses; learning.actions = () => btn('+ Course','course-new','','pri'); }
const careers = modules.find(m => m.id === 'careers');
if (careers) careers.tabs[0][1] = matrix;
})();
