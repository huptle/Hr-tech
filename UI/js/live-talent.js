/* NUI-8: Talent acquisition on the recruiting data the HR portal already uses (jobs, candidates, interview slots).
   - Pipeline: candidates by stage; drag a card or open it to move it (Applied, Screening, Interview, Offer, Hired; Reject in the drawer)
   - Requisitions: jobs; add one; an admin approves or rejects jobs posted by placement partners
   - Talent pool: every candidate, ranked by match score where there is one
   - Candidate drawer: details, interviews, history; schedule interview, prepare offer, reject, add a hire as an employee
   S.candidates and S.reqs keep the prototype's names so the audit log and home card keep working.
   Loaded before enterprise.js. */
(() => {
const {S,$,esc,av,who,pill,card,table,btn,bar,open,close,toast,refresh,actions:A,inputs:I,modules} = HX;
const api = () => window.HuptleAPI;
const isAdmin = () => !!(S.live && S.live.user && S.live.user.isAdmin);
const day = iso => new Date(iso).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
const when = iso => new Date(iso).toLocaleString('en-GB', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
let roleFilter = 'All';

async function loadTalent() {
  try { const r = await api().get('/api/v1/talent'); S.stages = [...r.stages]; S.reqs = r.reqs; S.candidates = r.candidates; S.talentError = null; }
  catch (e) { S.reqs = []; S.candidates = []; S.talentError = e.message; }
}
api().register(loadTalent);
['talent:0', 'talent:1', 'talent:2'].forEach(k => api().LIVE.add(k));
const reload = async () => { await loadTalent(); refresh(); };
const errorCard = () => S.talentError ? card('Talent', `<p class="muted">Could not load recruiting data: ${esc(S.talentError)}</p>`) : '';
const matchBar = s => s == null ? '<span class="muted">No match score yet</span>' : `<div data-tip="Match score ${s}%">${bar(s)}</div>`;
const submitForm = (id, url, done, body = v => v) => {
  $('#' + id).onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { const r = await api().post(url, body(Object.fromEntries(new FormData(e.target)))); close(); await reload(); toast(done(r)); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};

/* ---------- stage changes ---------- */
const move = async (id, stage) => {
  const c = S.candidates.find(x => x.id === id); if (!c) return;
  if (c.stage === stage) return refresh();
  try { await api().post(`/api/v1/talent/candidates/${encodeURIComponent(id)}/stage`, { stage }); toast(`${c.name} moved to ${stage}`); }
  catch (e) { toast(e.message); }
  await reload();
};
A['drop-cand'] = move;
A['role-filter'] = r => { roleFilter = r; refresh(); };
A['cand-reject'] = async id => {
  const c = S.candidates.find(x => x.id === id);
  if (!c || !confirm(`Reject ${c.name}?`)) return;
  close(); await move(id, 'Rejected');
};

/* ---------- candidate drawer ---------- */
A.cand = async id => {
  let c;
  try { c = await api().get(`/api/v1/talent/candidates/${encodeURIComponent(id)}`); } catch (e) { return toast(e.message); }
  const row = (k, v) => v ? `<div class="row"><span class="grow muted">${k}</span><span>${v}</span></div>` : '';
  const stages = [...S.stages, 'Rejected'];
  open(`<div class="who">${av(c.name, true)}<span><b style="font-size:18px">${esc(c.name)}</b><small>${esc(c.role)} · via ${esc(c.source)}</small></span></div>
    <p style="margin:16px 0 4px">Match score ${c.score == null ? '<span class="muted">not scored yet</span>' : `<b>${c.score}%</b>`}</p>${c.score == null ? '' : bar(c.score)}
    <label class="f" style="margin-top:16px">Stage<select data-in="cand-stage" data-id="${esc(c.id)}">${stages.map(s => `<option ${s === c.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    ${row('Email', esc(c.email))}${row('Phone', esc(c.phone))}${row('Location', esc(c.location))}${row('Joining', esc(c.joiningAvailability))}
    ${c.resumeUrl ? row('Resume', `<a href="${esc(c.resumeUrl)}" target="_blank" rel="noopener noreferrer">Open</a>`) : ''}
    ${c.aiSummary ? `<h3 style="margin-top:14px">Summary</h3><p>${esc(c.aiSummary)}</p>` : ''}
    ${c.resumeNotes ? `<h3 style="margin-top:14px">Notes</h3><p style="white-space:pre-wrap">${esc(c.resumeNotes)}</p>` : ''}
    <h3 style="margin-top:14px">Interviews</h3>${c.interviews.length ? c.interviews.map(i => `<div class="row"><span class="grow">${when(i.start)}</span>${pill(new Date(i.start) > new Date() ? 'Upcoming' : 'Done')}</div>`).join('') : '<p class="muted">None yet</p>'}
    <h3 style="margin-top:14px">History</h3>${c.activity.length ? c.activity.map(a => `<div class="row"><span class="grow">${esc(a.what)}</span><small class="muted">${day(a.at)}</small></div>`).join('') : '<p class="muted">No history yet</p>'}
    <div class="foot">${c.stage === 'Rejected' ? '' : btn('Reject','cand-reject',c.id,'danger')}${btn('Schedule interview','interview',c.id)}${c.stage === 'Hired' ? btn('Add as employee','cand-hire',c.id,'pri') : btn('Prepare offer','offer',c.id,'pri')}</div>`, 'drawer');
};
I['cand-stage'] = (v, el, type) => { if (type !== 'change') return; close(); move(el.dataset.id, v); };  /* a select fires input and change */

A.interview = id => {
  const c = S.candidates.find(x => x.id === id); if (!c) return;
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  open(`<h2>Schedule interview</h2><p class="muted">${esc(c.name)} · ${esc(c.role)}</p><form id="ivform">
    <label class="f">Date<input name="date" type="date" required value="${tomorrow}"></label>
    <label class="f">Time<input name="time" type="time" required value="11:00"></label>
    <label class="f">Length<select name="minutes"><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60" selected>1 hour</option><option value="90">90 minutes</option></select></label>
    <label class="f">Interviewer (optional)<select name="interviewer"><option value="">— Not set —</option>${(S.staff || []).map(p => `<option>${esc(p.name)}</option>`).join('')}</select></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Schedule</button></div></form>`);
  /* the time is in the browser's time zone; the server stores the exact moment */
  submitForm('ivform', `/api/v1/talent/candidates/${encodeURIComponent(id)}/interview`, () => `Interview scheduled for ${c.name}`,
    v => ({ start: new Date(`${v.date}T${v.time}`).toISOString(), minutes: +v.minutes, interviewer: v.interviewer }));
};

A.offer = id => {
  const c = S.candidates.find(x => x.id === id); if (!c) return;
  open(`<h2>Prepare offer</h2><p class="muted">${esc(c.name)} · ${esc(c.role)}</p><form id="offerform">
    <label class="f">Annual salary (₹)<input name="ctc" type="number" min="1" step="any" required></label>
    <label class="f">Joining date<input name="join" type="date" required></label>
    <p class="muted">Saved on the candidate's history and moves them to Offer. The offer letter is sent outside Huptle for now.</p>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Save offer</button></div></form>`);
  submitForm('offerform', `/api/v1/talent/candidates/${encodeURIComponent(id)}/offer`, () => `Offer saved for ${c.name}`, v => ({ ctc: +v.ctc, join: v.join }));
};

/* hired: open Core HR's Add employee form with the name filled in */
A['cand-hire'] = async id => {
  const c = S.candidates.find(x => x.id === id); if (!c) return;
  close(); await A['emp-new']();
  const f = $('#empform'); if (!f) return;
  const [first, ...rest] = c.name.split(/\s+/);
  f.elements.first_name.value = first || ''; f.elements.last_name.value = rest.join(' ');
};

/* ---------- requisitions and candidates ---------- */
A['req-new'] = () => {
  open(`<h2>New requisition</h2><p class="muted">Creates a job opening with the default screening questions.</p><form id="reqform">
    <label class="f">Role<input name="title" required maxlength="140"></label>
    <label class="f">Department<input name="dept" maxlength="140"></label>
    <label class="f">Location<input name="location" maxlength="140"></label>
    <label class="f">Work mode<select name="mode"><option>Remote</option><option>Hybrid</option><option>On-site</option></select></label>
    <label class="f">Description (optional)<textarea name="description" rows="4" maxlength="8000"></textarea></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Create</button></div></form>`);
  submitForm('reqform', '/api/v1/talent/jobs', () => 'Requisition created');
};
/* argument is the row number, as in the prototype (the audit log reads S.reqs[i]) */
const decide = async (i, decision) => {
  const r = S.reqs[i]; if (!r) return;
  try { await api().post(`/api/v1/talent/jobs/${encodeURIComponent(r.id)}/decision`, { decision }); toast(`${r.role}: ${decision}`); }
  catch (e) { toast(e.message); }
  await reload();
};
A['req-approve'] = i => decide(i, 'approved');
A['req-reject'] = i => { if (confirm(`Reject ${S.reqs[i].role}?`)) decide(i, 'rejected'); };

A['cand-new'] = () => {
  const open_ = S.reqs.filter(r => r.status === 'Open');
  if (!open_.length) return toast('Create an open requisition first');
  open(`<h2>Add candidate</h2><form id="candform">
    <label class="f">Job<select name="jobId">${open_.map(r => `<option value="${esc(r.id)}">${esc(r.role)}${r.location ? ' · ' + esc(r.location) : ''}</option>`).join('')}</select></label>
    <label class="f">Name<input name="name" required maxlength="140"></label>
    <label class="f">Email<input name="email" type="email" required maxlength="140"></label>
    <label class="f">Phone<input name="phone" maxlength="30"></label>
    <label class="f">Location<input name="location" maxlength="140"></label>
    <label class="f">Notes<textarea name="notes" rows="3" maxlength="4000" placeholder="Source, current role, notice period"></textarea></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Add</button></div></form>`);
  submitForm('candform', '/api/v1/talent/candidates', () => 'Candidate added');
};

/* ---------- screens ---------- */
const pipeline = () => {
  if (errorCard()) return errorCard();
  const active = S.candidates.filter(c => c.stage !== 'Rejected');
  const list = active.filter(c => roleFilter === 'All' || c.role === roleFilter);
  const roles = ['All', ...new Set(active.map(c => c.role))];
  if (!roles.includes(roleFilter)) roleFilter = 'All';
  const rejected = S.candidates.length - active.length;
  return `<div class="toolbar">${roles.map(r => `<button class="chip ${r === roleFilter ? 'on' : ''}" data-act="role-filter" data-arg="${esc(r)}">${esc(r)}</button>`).join('')}<span class="muted">Drag cards between stages, or open one to change it${rejected ? ` · ${rejected} rejected (in Talent pool)` : ''}</span></div>
    <div class="kanban">${S.stages.map(s => { const inStage = list.filter(c => c.stage === s);
      return `<div class="col" data-drop="${s}" data-kind="cand"><h4>${s}<span class="pill">${inStage.length}</span></h4>${inStage.map(c => `<button class="tile" draggable="true" data-drag="${esc(c.id)}" data-kind="cand" data-act="cand" data-arg="${esc(c.id)}"><b>${esc(c.name)}</b><div class="muted">${esc(c.role)}</div>${c.score == null ? '' : matchBar(c.score)}</button>`).join('')}</div>`; }).join('')}</div>`
    + (S.candidates.length ? '' : '<div class="empty">No candidates yet. Add a requisition, then add candidates or share the job\'s apply link from the HR portal.</div>');
};
const requisitions = () => {
  if (errorCard()) return errorCard();
  const rows = S.reqs.map((r, i) => `<tr><td><b>${esc(r.role)}</b>${r.byPartner ? ' <small class="muted">by partner</small>' : ''}</td><td>${esc(r.dept) || '—'}</td><td>${esc([r.location, r.mode].filter(Boolean).join(' · ')) || '—'}</td><td>${r.candidates}</td><td>${pill(r.status, r.status === 'Open' ? 'good' : r.status === 'Pending approval' ? 'warn' : '')}</td>
    <td style="white-space:nowrap">${r.status === 'Pending approval' && isAdmin() ? btn('Approve','req-approve',i,'sm pri') + ' ' + btn('Reject','req-reject',i,'sm danger') : ''}</td></tr>`);
  return card('Open positions', table(['Role','Department','Location','Candidates','Status',''], rows), `${S.reqs.length} job(s)`);
};
const pool = () => {
  if (errorCard()) return errorCard();
  const list = [...S.candidates].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  return card('All candidates', table(['Candidate','Source','Stage','Match'], list.map(c => `<tr tabindex="0" data-act="cand" data-arg="${esc(c.id)}"><td>${who(c.name, c.role)}</td><td>${esc(c.source)}</td><td>${pill(c.stage, c.stage === 'Hired' ? 'good' : c.stage === 'Rejected' ? 'bad' : '')}</td><td style="width:180px">${matchBar(c.score)}</td></tr>`)), 'Ranked by match');
};

const talent = modules.find(m => m.id === 'talent');
if (talent) { talent.tabs[0][1] = pipeline; talent.tabs[1][1] = requisitions; talent.tabs[2][1] = pool; }
})();
