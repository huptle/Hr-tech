/* NUI-20: people development on live data (kept per company on the Huptle server).
   - Performance > Goals gets a Recent feedback card; Give feedback is live
   - Performance > Calibration: 9-box grid (drag a name, or select it and choose a box)
   - Performance > Continuous feedback and one-to-ones, 360-degree and peer feedback, Performance improvement plans
   - Learning > Certifications (expiry tracker) and Training needs identification (nominate into a live course, record proof)
   - Talent and careers > Succession and Career path (career ladders and development plans)
   Loaded after live-grow.js and before enterprise.js. */
(() => {
const {S,$,esc,who,pill,stat,card,table,btn,bar,open,close,toast,refresh,actions:A,modules} = HX;
const api = () => window.HuptleAPI;
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}) : '—';
const today = () => new Date().toISOString().slice(0, 10);
const plus = days => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const D = () => S.dev;
const staff = () => S.staff || [];
const nameOf = id => (staff().find(p => p.id === id) || {}).name || id;
const BOX = [['Enigma', 'Growth star', 'Star'], ['Dilemma', 'Core player', 'High performer'], ['Risk', 'Effective', 'Trusted expert']];
const FEATURES = [
  ['performance', 'continuous-feedback-and-one-to-ones', () => oneOnOnes()],
  ['performance', '360-degree-and-peer-feedback', () => reviews360()],
  ['performance', 'performance-improvement-plans', () => pips()],
  ['learning', 'training-needs-identification', () => needs()],
];

async function loadDevelop() {
  try { S.dev = await api().get('/api/v1/develop'); S.devError = null; }
  catch (e) { S.dev = null; S.devError = e.message; }
  for (const [mod, slug, render] of FEATURES) {
    const f = HX.fx && HX.fx[mod] && HX.fx[mod].find(x => x.slug === slug);
    if (f) { f.kind = 'custom'; f.add = null; f.render = render; }
  }
}
api().register(loadDevelop);
['performance:1', 'learning:1', 'careers:1', 'careers:2', ...FEATURES.map(([m, s]) => m + ':' + s)].forEach(k => api().LIVE.add(k));
const reload = async () => { await loadDevelop(); refresh(); };
const errorCard = () => S.devError ? card('Not available', `<p class="muted">Could not load: ${esc(S.devError)}</p>`) : '';
const post = body => api().post('/api/v1/develop', body);
const run = async (body, done) => { try { await post(body); if (done) toast(done); } catch (e) { toast(e.message); } await reload(); };
const save = (kind, rec, done) => run({ action: 'save', kind, ...rec }, done);
const formSend = (id, shape, done) => {
  $('#' + id).onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { await post({ action: 'save', ...shape(Object.fromEntries(new FormData(e.target))) }); close(); await reload(); toast(done); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
const foot = label => `<div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">${label}</button></div>`;
const staffSelect = (name, sel = '', blank = 'Choose an employee', skipMe = false) => `<select name="${name}" ${blank ? 'required' : ''}><option value="">${esc(blank || '— None —')}</option>${staff().filter(p => !skipMe || p.id !== S.me).map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
const opts = (list, sel) => list.map(v => `<option ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
const lines = list => (list || []).map(x => x.t || x).join('\n');
const toItems = (txt, old = []) => String(txt || '').split('\n').map(t => t.trim()).filter(Boolean).map(t => ({ t, done: !!(old.find(o => o.t === t) || {}).done }));
const find = (kind, id) => (D() ? D()[kind] : []).find(r => r.id === id);
const remove = (id, what) => { if (confirm(`Remove this ${what}?`)) run({ action: 'remove', id }, 'Removed'); };
const setStatus = (id, status, done) => run({ action: 'status', id, status }, done);
A['dev-remove'] = a => { const [id, what] = a.split('|'); remove(id, what || 'record'); };
A['dev-status'] = a => { const [id, status] = a.split('|'); setStatus(id, status, status); };
const editBtns = (r, act, what) => (r.editable ? btn('Edit', act, r.id, 'sm') : '') + (r.mine ? btn('Remove', 'dev-remove', `${r.id}|${what}`, 'sm') : '');

/* ---------- feedback ---------- */
A['fb-new'] = (emp = '') => {
  if (S.devError) return toast(S.devError);
  open(`<h2>Give feedback</h2><form id="fbform">
    <label class="f">About${staffSelect('emp', emp, 'Choose a colleague', true)}</label>
    <label class="f">Feedback<textarea name="text" rows="4" required maxlength="4000" placeholder="What went well, and what could be even better"></textarea></label>
    <label class="f"><input type="checkbox" name="private" value="1"> Private (only you and admins can see it)</label>
    ${foot('Share')}</form>`);
  formSend('fbform', v => ({ kind: 'feedback', emp: v.emp, empName: nameOf(v.emp), data: { text: v.text, private: v.private === '1' } }), 'Feedback shared');
};
const feedbackList = (list = D().feedback) => list.map(f => `<div class="kudos"><b>${esc(f.empName)}</b> <span class="muted">from ${esc(f.by)} · ${fmt(f.created)}</span>${f.private ? ' ' + pill('Private') : ''}<div>${esc(f.text)}</div>${f.mine ? `<div class="toolbar">${btn('Remove', 'dev-remove', `${f.id}|feedback`, 'sm')}</div>` : ''}</div>`).join('')
  || `<div class="empty">No feedback yet. ${btn('Give feedback', 'fb-new', '', 'sm pri')}</div>`;
const feedbackCard = () => S.dev ? card('Recent feedback', feedbackList(D().feedback.slice(0, 5)), D().feedback.length > 5 ? `${D().feedback.length} in all` : '') : '';

/* ---------- one-to-ones ---------- */
A['oneonone-new'] = (id = '') => {
  const r = find('oneonone', id) || {};
  open(`<h2>${r.id ? 'Edit one-to-one' : 'New one-to-one'}</h2><form id="ooform">
    <label class="f">With${staffSelect('emp', r.emp, 'Choose a colleague', true)}</label>
    <label class="f">Topic<input name="topic" required maxlength="200" value="${esc(r.topic || '')}"></label>
    <label class="f">Date<input name="date" type="date" required value="${esc(r.date || plus(7))}"></label>
    <label class="f">Talking points and notes<textarea name="notes" rows="3" maxlength="4000">${esc(r.notes || '')}</textarea></label>
    <label class="f">Action item<input name="action" maxlength="200" value="${esc(r.action || '')}"></label>
    ${foot(r.id ? 'Save' : 'Schedule')}</form>`);
  formSend('ooform', v => ({ kind: 'oneonone', id: r.id, status: r.status, emp: v.emp, empName: nameOf(v.emp), data: { topic: v.topic, date: v.date, notes: v.notes, action: v.action } }), r.id ? 'Saved' : 'One-to-one scheduled');
};
const oneOnOnes = () => {
  if (errorCard()) return errorCard();
  const list = [...D().oneonone].sort((a, b) => (a.status === 'Scheduled' ? 0 : 1) - (b.status === 'Scheduled' ? 0 : 1) || String(b.date).localeCompare(a.date));
  return `<div class="toolbar">${btn('+ New one-to-one', 'oneonone-new', '', 'pri')}${btn('Give feedback', 'fb-new')}</div>`
    + card('One-to-ones', list.length ? table(['With', 'Topic', 'Date', 'Action item', 'Status', ''], list.map(r => `<tr><td>${who(r.empName, 'with ' + r.by)}</td><td>${esc(r.topic)}${r.notes ? `<br><small class="muted">${esc(r.notes.slice(0, 120))}</small>` : ''}</td><td>${fmt(r.date)}</td><td>${esc(r.action || '—')}</td>
      <td>${pill(r.status, r.status === 'Completed' ? 'good' : r.status === 'Cancelled' ? 'bad' : 'warn')}</td><td>${r.status === 'Scheduled' && r.editable ? btn('Done', 'dev-status', r.id + '|Completed', 'sm pri') : ''}${editBtns(r, 'oneonone-new', 'one-to-one')}</td></tr>`)) : '<div class="empty">No one-to-ones yet.</div>', '', 'mb')
    + card('Feedback', feedbackList());
};

/* ---------- 360 feedback ---------- */
const RELS = ['Peer', 'Direct report', 'Manager', 'Other'];
A['review360-new'] = (id = '') => {
  const r = find('review360', id) || {};
  open(`<h2>${r.id ? 'Edit request' : 'Request feedback'}</h2><form id="r3form">
    <label class="f">Feedback about${staffSelect('emp', r.emp)}</label>
    <label class="f">Reviewer${staffSelect('reviewer', r.reviewer)}</label>
    <label class="f">Relationship<select name="relationship">${opts(RELS, r.relationship || 'Peer')}</select></label>
    <label class="f">Due date<input name="due" type="date" value="${esc(r.due || plus(14))}"></label>
    ${foot(r.id ? 'Save' : 'Request')}</form>`);
  formSend('r3form', v => ({ kind: 'review360', id: r.id, status: r.status, emp: v.emp, empName: nameOf(v.emp), data: { reviewer: v.reviewer, reviewerName: nameOf(v.reviewer), relationship: v.relationship, due: v.due, text: r.text || '' } }), r.id ? 'Saved' : 'Feedback requested');
};
A['review360-answer'] = id => {
  const r = find('review360', id); if (!r) return;
  open(`<h2>Feedback about ${esc(r.empName)}</h2><p class="muted">From ${esc(r.reviewerName)} (${esc(r.relationship)})</p><form id="r3a">
    <label class="f">Feedback<textarea name="text" rows="5" required maxlength="4000">${esc(r.text || '')}</textarea></label>${foot('Save')}</form>`);
  formSend('r3a', v => ({ kind: 'review360', id: r.id, status: 'Completed', emp: r.emp, empName: r.empName, data: { reviewer: r.reviewer, reviewerName: r.reviewerName, relationship: r.relationship, due: r.due, text: v.text } }), 'Feedback recorded');
};
A['review360-read'] = id => { const r = find('review360', id); if (r) open(`<h2>Feedback about ${esc(r.empName)}</h2><p class="muted">From ${esc(r.reviewerName)} (${esc(r.relationship)})</p><div style="white-space:pre-wrap">${esc(r.text)}</div><div class="foot"><button type="button" class="btn" data-act="close">Close</button></div>`); };
const reviews360 = () => {
  if (errorCard()) return errorCard();
  const list = D().review360, late = r => r.status === 'Pending' && r.due && r.due < today();
  return `<div class="toolbar">${btn('+ Request feedback', 'review360-new', '', 'pri')}</div>
    <div class="grid g3">${stat('Requested', list.length)}${stat('Completed', list.filter(r => r.status === 'Completed').length)}${stat('Overdue', list.filter(late).length)}</div>`
    + card('360-degree feedback', list.length ? table(['About', 'Reviewer', 'Relationship', 'Due date', 'Status', ''], list.map(r => `<tr><td>${who(r.empName)}</td><td>${esc(r.reviewerName)}</td><td>${esc(r.relationship)}</td><td>${fmt(r.due)}</td>
      <td>${late(r) ? pill('Overdue', 'bad') : pill(r.status, r.status === 'Completed' ? 'good' : 'warn')}</td><td>${r.mine ? (r.status === 'Pending' ? btn('Add response', 'review360-answer', r.id, 'sm pri') : btn('Read', 'review360-read', r.id, 'sm')) : ''}${editBtns(r, 'review360-new', 'request')}</td></tr>`)) : '<div class="empty">No feedback requests yet.</div>',
      'Responses are only visible to the person who asked and admins');
};

/* ---------- improvement plans ---------- */
A['pip-new'] = (id = '') => {
  if (S.devError) return toast(S.devError);
  const r = find('pip', id) || {};
  open(`<h2>${r.id ? 'Edit improvement plan' : 'New improvement plan'}</h2><form id="pipform">
    <label class="f">Employee${staffSelect('emp', r.emp)}</label>
    <label class="f">Focus area<input name="focus" required maxlength="200" value="${esc(r.focus || '')}" placeholder="For example: Pipeline hygiene"></label>
    <label class="f">Start<input name="start" type="date" required value="${esc(r.start || today())}"></label>
    <label class="f">Review on<input name="review" type="date" required value="${esc(r.review || plus(60))}"></label>
    <label class="f">Checkpoints (one per line)<textarea name="checkpoints" rows="4" maxlength="3000">${esc(lines(r.checkpoints))}</textarea></label>
    ${foot(r.id ? 'Save' : 'Start plan')}</form>`);
  formSend('pipform', v => ({ kind: 'pip', id: r.id, status: r.status, emp: v.emp, empName: nameOf(v.emp), data: { focus: v.focus, start: v.start, review: v.review, checkpoints: toItems(v.checkpoints, r.checkpoints), outcome: r.outcome || '' } }), r.id ? 'Saved' : 'Improvement plan started');
};
const pipData = r => ({ focus: r.focus, start: r.start, review: r.review, checkpoints: r.checkpoints, outcome: r.outcome || '' });
A['pip-check'] = a => { const [id, i] = a.split('|'), r = find('pip', id); if (!r) return; r.checkpoints[+i].done = !r.checkpoints[+i].done; save('pip', { id, status: r.status, emp: r.emp, empName: r.empName, data: pipData(r) }); };
A['pip-close'] = a => {
  const [id, status] = a.split('|'), r = find('pip', id); if (!r) return;
  open(`<h2>${status === 'Extended' ? 'Extend' : 'Close'} the plan for ${esc(r.empName)}</h2><form id="pipclose">
    ${status === 'Extended' ? `<label class="f">New review date<input name="review" type="date" required value="${esc(plus(30))}"></label>` : ''}
    <label class="f">Outcome<textarea name="outcome" rows="3" maxlength="4000" required>${esc(r.outcome || '')}</textarea></label>${foot(status === 'Extended' ? 'Extend' : 'Mark ' + status.toLowerCase())}</form>`);
  formSend('pipclose', v => ({ kind: 'pip', id, status, emp: r.emp, empName: r.empName, data: { ...pipData(r), review: v.review || r.review, outcome: v.outcome } }), 'Plan updated');
};
const pips = () => {
  if (errorCard()) return errorCard();
  const list = D().pip, live = s => s === 'Active' || s === 'Extended';
  const cards = list.map(r => { const done = r.checkpoints.filter(c => c.done).length, n = r.checkpoints.length;
    return card(`${esc(r.empName)} · ${esc(r.focus)}`, `<p class="muted">${fmt(r.start)} to ${fmt(r.review)} · by ${esc(r.by)}</p>${n ? bar(done / n * 100) : ''}
      ${r.checkpoints.map((c, i) => `<div class="row"><label class="grow"><input type="checkbox" ${c.done ? 'checked' : ''} ${live(r.status) && r.editable ? `data-act="pip-check" data-arg="${esc(r.id)}|${i}"` : 'disabled'}> ${esc(c.t)}</label></div>`).join('')}
      ${r.outcome ? `<p><b>Outcome:</b> ${esc(r.outcome)}</p>` : ''}
      <div class="foot">${live(r.status) && r.editable ? btn('Passed', 'pip-close', r.id + '|Passed', 'sm pri') + btn('Extend', 'pip-close', r.id + '|Extended', 'sm') + btn('Close', 'pip-close', r.id + '|Closed', 'sm') : ''}${editBtns(r, 'pip-new', 'improvement plan')}</div>`,
      pill(r.status, r.status === 'Passed' ? 'good' : live(r.status) ? 'warn' : ''), 'mb'); }).join('');
  return `<div class="toolbar">${btn('+ New plan', 'pip-new', '', 'pri')}</div><div class="grid g3">${stat('Active', list.filter(r => live(r.status)).length)}${stat('Passed', list.filter(r => r.status === 'Passed').length)}${stat('Closed', list.filter(r => r.status === 'Closed').length)}</div>`
    + (cards || '<div class="empty">No improvement plans.</div>');
};

/* ---------- 9-box calibration ---------- */
const placement = () => Object.fromEntries(D().ninebox.map(r => [r.emp, r]));
A['drop-nine'] = (emp, cell) => {
  const r = placement()[emp];
  if (cell === 'none') return r ? run({ action: 'remove', id: r.id }, nameOf(emp) + ' removed from the grid') : refresh();
  if (r && r.cell === cell) return refresh();
  save('ninebox', { emp, empName: nameOf(emp), data: { cell, note: r ? r.note : '' } }, nameOf(emp) + ' placed');
};
A['nine-pick'] = emp => open(`<h2>Place ${esc(nameOf(emp))}</h2><p class="muted">Up is more potential, right is better performance.</p>
  <div class="nine">${[0, 1, 2].map(r => [0, 1, 2].map(c => `<button class="btn" data-act="nine-set" data-arg="${esc(emp)}|${2 - r}-${c}">${BOX[r][c]}</button>`).join('')).join('')}</div>
  <div class="foot">${placement()[emp] ? btn('Remove from grid', 'nine-set', emp + '|none', 'sm') : ''}<button type="button" class="btn" data-act="close">Cancel</button></div>`);
A['nine-set'] = a => { const [emp, cell] = a.split('|'); close(); A['drop-nine'](emp, cell); };
const goalPct = emp => { const g = (S.grow && S.grow.goals || []).filter(x => x.emp === emp); return g.length ? Math.round(g.reduce((s, x) => s + x.p, 0) / g.length) : null; };
const tile = p => { const g = goalPct(p.id); return `<span class="tile" draggable="true" data-drag="${esc(p.id)}" data-kind="nine" data-act="nine-pick" data-arg="${esc(p.id)}" title="Drag to a box, or select to choose">${esc(p.name)}${g != null ? ` <small class="muted">goals ${g}%</small>` : ''}</span>`; };
const calibration = () => {
  if (errorCard()) return errorCard();
  const at = placement(), people = staff();
  const grid = `<div class="nine">${[0, 1, 2].map(r => [0, 1, 2].map(c => { const cell = `${2 - r}-${c}`;
    return `<div class="col" data-drop="${cell}" data-kind="nine"><h4 class="muted">${BOX[r][c]}</h4>${people.filter(p => at[p.id] && at[p.id].cell === cell).map(tile).join('')}</div>`; }).join('')).join('')}</div>`;
  const rest = people.filter(p => !at[p.id]);
  return `<div class="grid g21">${card('9-box grid', `<p class="muted">Up is more potential, right is better performance. Drag a name, or select it and choose a box.</p>${grid}`, `${people.length - rest.length} of ${people.length} placed`)}
    ${card('Not placed yet', `<div class="col" data-drop="none" data-kind="nine" style="min-height:120px">${rest.map(tile).join('') || '<p class="muted">Everyone is placed.</p>'}</div>`, 'Drop here to remove')}</div>`;
};

/* ---------- certifications ---------- */
A['cert-new'] = (id = '') => {
  if (S.devError) return toast(S.devError);
  const r = find('cert', id) || {};
  open(`<h2>${r.id ? 'Edit certification' : 'Add a certification'}</h2><form id="certform">
    <label class="f">Employee${staffSelect('emp', r.emp || S.me)}</label>
    <label class="f">Certification<input name="name" required maxlength="200" value="${esc(r.name || '')}"></label>
    <label class="f">Issued by<input name="issuer" maxlength="200" value="${esc(r.issuer || '')}"></label>
    <label class="f">Issued on<input name="issued" type="date" value="${esc(r.issued || '')}"></label>
    <label class="f">Expires on (leave empty if it does not expire)<input name="expires" type="date" value="${esc(r.expires || '')}"></label>
    <label class="f">Certificate number or link<input name="ref" maxlength="200" value="${esc(r.ref || '')}"></label>
    ${foot('Save')}</form>`);
  formSend('certform', v => ({ kind: 'cert', id: r.id, emp: v.emp, empName: nameOf(v.emp), data: { name: v.name, issuer: v.issuer, issued: v.issued, expires: v.expires, ref: v.ref } }), 'Certification saved');
};
const daysLeft = d => d ? Math.ceil((new Date(d + 'T00:00Z') - new Date(today() + 'T00:00Z')) / 864e5) : null;
const certState = r => { const n = daysLeft(r.expires); return n == null ? pill('No expiry', 'good') : n < 0 ? pill('✕ Expired', 'bad') : n < 60 ? pill(`⚠ ${n} days left`, 'warn') : pill('✓ Valid', 'good'); };
const certs = () => {
  if (errorCard()) return errorCard();
  const list = [...D().cert].sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));
  const n = r => daysLeft(r.expires);
  return `<div class="toolbar">${btn('+ Certification', 'cert-new', '', 'pri')}</div><div class="grid g3">${stat('Certifications', list.length)}${stat('Expiring in 60 days', list.filter(r => n(r) != null && n(r) >= 0 && n(r) < 60).length)}${stat('Expired', list.filter(r => n(r) != null && n(r) < 0).length)}</div>`
    + card('Expiry tracker', list.length ? table(['Employee', 'Certification', 'Issued by', 'Expires', 'Status', ''], list.map(r => `<tr><td>${who(r.empName)}</td><td><b>${esc(r.name)}</b>${r.ref ? `<br><small class="muted">${esc(r.ref)}</small>` : ''}</td><td>${esc(r.issuer || '—')}</td><td>${fmt(r.expires)}</td><td>${certState(r)}</td><td>${editBtns(r, 'cert-new', 'certification')}</td></tr>`)) : '<div class="empty">No certifications yet.</div>');
};

/* ---------- training needs ---------- */
const SOURCES = ['Quarterly review', 'Manager', 'Self', 'Skills matrix', 'Improvement plan'];
const openCourses = () => (S.grow && S.grow.courses || []).filter(c => c.status === 'Scheduled');
A.nominate = (id = '') => {
  if (S.devError) return toast(S.devError);
  const r = find('need', typeof id === 'string' ? id : '') || {};
  open(`<h2>${r.id ? 'Edit training need' : 'New training need'}</h2><form id="needform">
    <label class="f">Employee${staffSelect('emp', r.emp)}</label>
    <label class="f">Gap<input name="gap" required maxlength="200" value="${esc(r.gap || '')}" placeholder="For example: Stakeholder communication"></label>
    <label class="f">Found through<select name="source">${opts(SOURCES, r.source || 'Quarterly review')}</select></label>
    <label class="f">Suggested course<select name="courseId"><option value="">— None yet —</option>${openCourses().map(c => `<option value="${esc(c.id)}" ${c.id === r.courseId ? 'selected' : ''}>${esc(c.t)} · ${fmt(c.start)}</option>`).join('')}</select></label>
    <p class="muted">Nominating enrols the employee in the course.</p>
    ${foot('Save')}</form>`);
  formSend('needform', v => ({ kind: 'need', id: r.id, status: r.status, emp: v.emp, empName: nameOf(v.emp), data: { gap: v.gap, source: v.source, courseId: v.courseId, course: (openCourses().find(c => c.id === v.courseId) || {}).t || r.course || '', proof: r.proof || '' } }), 'Training need saved');
};
const needData = r => ({ gap: r.gap, source: r.source, course: r.course, courseId: r.courseId, proof: r.proof || '' });
A['need-nominate'] = async id => {
  const r = find('need', id); if (!r) return;
  if (r.courseId) { try { await api().post('/api/v1/grow', { action: 'enrol', id: r.courseId, employee: r.emp }); } catch (e) { if (!/already/i.test(e.message)) return toast(e.message); } }
  setStatus(id, 'Nominated', r.courseId ? `${r.empName} nominated and enrolled` : 'Nominated');
};
A['need-proof'] = id => {
  const r = find('need', id); if (!r) return;
  open(`<h2>Proof of training · ${esc(r.empName)}</h2><form id="proofform"><label class="f">What changed after the training?<textarea name="proof" rows="4" required maxlength="4000" placeholder="For example: Q4 review shows the gap closed; certificate attached in Certifications">${esc(r.proof || '')}</textarea></label>${foot('Verify')}</form>`);
  formSend('proofform', v => ({ kind: 'need', id, status: 'Verified', emp: r.emp, empName: r.empName, data: { ...needData(r), proof: v.proof } }), 'Verified');
};
const NEXT = { Identified: ['Nominate', 'need-nominate'], Nominated: ['Mark trained', 'dev-status'], Trained: ['Add proof', 'need-proof'] };
const needs = () => {
  if (errorCard()) return errorCard();
  const list = D().need;
  return `<div class="toolbar">${btn('+ Training need', 'nominate', '', 'pri')}</div><div class="grid g4">${['Identified', 'Nominated', 'Trained', 'Verified'].map(s => stat(s, list.filter(r => r.status === s).length)).join('')}</div>`
    + card('Training needs', list.length ? table(['Employee', 'Gap', 'Found through', 'Suggested course', 'Status', ''], list.map(r => { const nx = NEXT[r.status];
      return `<tr><td>${who(r.empName)}</td><td>${esc(r.gap)}${r.proof ? `<br><small class="muted">Proof: ${esc(r.proof.slice(0, 140))}</small>` : ''}</td><td>${esc(r.source)}</td><td>${esc(r.course || '—')}</td><td>${pill(r.status, r.status === 'Verified' ? 'good' : 'warn')}</td>
        <td>${nx && r.editable ? btn(nx[0], nx[1], nx[1] === 'dev-status' ? r.id + '|Trained' : r.id, 'sm pri') : ''}${editBtns(r, 'nominate', 'training need')}</td></tr>`; })) : '<div class="empty">No training needs yet.</div>', 'Identified → nominated → trained → verified with proof');
};

/* ---------- succession ---------- */
const READY = ['Ready now', '1–2 years', '2–3 years'];
A['succession-new'] = (id = '') => {
  const r = find('succession', id) || { candidates: [] };
  const row = i => { const c = r.candidates[i] || {}; return `<div class="grid g21"><label class="f">Successor ${i + 1}${staffSelect('c' + i, c.emp, '', false).replace('required', '')}</label><label class="f">Readiness<select name="r${i}">${opts(READY, c.readiness || '1–2 years')}</select></label></div>`; };
  open(`<h2>${r.id ? 'Edit key role' : 'Add a key role'}</h2><form id="sucform">
    <label class="f">Role<input name="role" required maxlength="200" value="${esc(r.role || '')}" placeholder="For example: Engineering Head"></label>
    <label class="f">Held by${staffSelect('holder', r.holder, '', false).replace('required', '')}</label>
    ${[0, 1, 2].map(row).join('')}${foot('Save')}</form>`);
  formSend('sucform', v => ({ kind: 'succession', id: r.id, data: { role: v.role, holder: v.holder, holderName: v.holder ? nameOf(v.holder) : '', candidates: [0, 1, 2].filter(i => v['c' + i]).map(i => ({ emp: v['c' + i], name: nameOf(v['c' + i]), readiness: v['r' + i] })) } }), 'Saved');
};
const succession = () => {
  if (errorCard()) return errorCard();
  const list = D().succession;
  return `<div class="toolbar">${btn('+ Key role', 'succession-new', '', 'pri')}</div>`
    + (list.length ? `<div class="grid g3">${list.map(r => card(esc(r.role), `<p class="muted">Now: ${esc(r.holderName || 'Vacant')}</p>${r.candidates.map(c => `<div class="row"><span class="grow">${who(c.name)}</span>${pill(c.readiness, c.readiness === 'Ready now' ? 'good' : 'warn')}</div>`).join('') || `<div class="empty">${pill('⚠ No successor named', 'bad')}</div>`}<div class="foot">${editBtns(r, 'succession-new', 'key role')}</div>`)).join('')}</div>`
      : '<div class="empty">No key roles yet. Add the roles the company cannot afford to leave empty, and who could step in.</div>');
};

/* ---------- career paths and development plans ---------- */
A['career-new'] = (id = '') => {
  const r = find('career', id) || {};
  open(`<h2>${r.id ? 'Edit career path' : 'New career path'}</h2><form id="carform">
    <label class="f">Name<input name="name" required maxlength="200" value="${esc(r.name || '')}" placeholder="For example: People team"></label>
    <label class="f">Steps, first to last (one per line, use the designation names)<textarea name="steps" rows="5" required>${esc((r.steps || []).join('\n'))}</textarea></label>${foot('Save')}</form>`);
  formSend('carform', v => ({ kind: 'career', id: r.id, data: { name: v.name, steps: String(v.steps).split('\n').map(s => s.trim()).filter(Boolean) } }), 'Career path saved');
};
A['devplan-new'] = (emp = '') => {
  const r = D().devplan.find(x => x.emp === (emp || S.me)) || {};
  open(`<h2>Development plan</h2><form id="dpform">
    <label class="f">Employee${staffSelect('emp', r.emp || emp || S.me)}</label>
    <label class="f">Career path<select name="path"><option value="">— None —</option>${opts(D().career.map(c => c.name), r.path)}</select></label>
    <label class="f">Next role or goal<input name="target" required maxlength="200" value="${esc(r.target || '')}"></label>
    <label class="f">Development actions (one per line)<textarea name="actions" rows="4">${esc(lines(r.actions))}</textarea></label>${foot('Save')}</form>`);
  formSend('dpform', v => ({ kind: 'devplan', emp: v.emp, empName: nameOf(v.emp), data: { path: v.path, target: v.target, actions: toItems(v.actions, r.actions) } }), 'Development plan saved');
};
A['devplan-check'] = a => { const [id, i] = a.split('|'), r = D().devplan.find(x => x.id === id); if (!r) return; r.actions[+i].done = !r.actions[+i].done; save('devplan', { id, emp: r.emp, empName: r.empName, data: { path: r.path, target: r.target, actions: r.actions } }); };
const ladder = (path, role) => { const at = path.steps.findIndex(s => s.toLowerCase() === String(role || '').toLowerCase());
  return `<div class="steps">${path.steps.map((s, i) => `<div class="step ${at >= 0 && i < at ? 'ok' : i === at ? 'now' : ''}"><i>${at >= 0 && i < at ? '✓' : i + 1}</i>${esc(s)}</div>`).join('')}</div>`; };
const careerPath = () => {
  if (errorCard()) return errorCard();
  const me = staff().find(p => p.id === S.me) || {}, paths = D().career, plan = D().devplan.find(x => x.emp === S.me);
  const mine = paths.find(p => plan && plan.path === p.name) || paths.find(p => p.steps.some(s => s.toLowerCase() === String(me.role || '').toLowerCase()));
  const myCard = card('Your path', (mine ? ladder(mine, me.role) : `<p class="muted">${paths.length ? 'Your designation is not on a career path yet.' : 'No career paths yet.'}</p>`)
    + (plan ? `<p><b>Next:</b> ${esc(plan.target)}</p>${plan.actions.map((x, i) => `<div class="row"><label class="grow"><input type="checkbox" ${x.done ? 'checked' : ''} data-act="devplan-check" data-arg="${esc(plan.id)}|${i}"> ${esc(x.t)}</label></div>`).join('')}${plan.actions.length ? bar(plan.actions.filter(x => x.done).length / plan.actions.length * 100) : ''}` : '<p class="muted">No development plan yet.</p>')
    + `<div class="foot">${btn(plan ? 'Edit my plan' : 'Create my plan', 'devplan-new', S.me, 'sm pri')}</div>`, esc(me.role || ''), 'mb');
  const plans = D().devplan.filter(p => p.emp !== S.me);
  return `<div class="toolbar">${btn('+ Career path', 'career-new', '', 'pri')}${btn('+ Development plan', 'devplan-new', '')}</div>${myCard}`
    + (paths.length ? `<div class="grid g2">${paths.map(p => card(esc(p.name), ladder(p, '') + `<p class="muted">${staff().filter(s => p.steps.some(x => x.toLowerCase() === String(s.role).toLowerCase())).length} people on this path</p><div class="foot">${editBtns(p, 'career-new', 'career path')}</div>`)).join('')}</div>` : '')
    + (plans.length ? card('Team development plans', table(['Employee', 'Path', 'Next role or goal', 'Progress', ''], plans.map(p => `<tr><td>${who(p.empName)}</td><td>${esc(p.path || '—')}</td><td>${esc(p.target)}</td><td style="width:180px">${p.actions.length ? bar(p.actions.filter(x => x.done).length / p.actions.length * 100) : '—'}</td><td>${btn('Edit', 'devplan-new', p.emp, 'sm')}${p.mine ? btn('Remove', 'dev-remove', p.id + '|development plan', 'sm') : ''}</td></tr>`))) : '');
};

/* ---------- module wiring ---------- */
const perf = modules.find(m => m.id === 'performance');
if (perf) { const goals = perf.tabs[0][1]; perf.tabs[0][1] = () => goals() + feedbackCard(); perf.tabs[1][1] = calibration; }
const learning = modules.find(m => m.id === 'learning');
if (learning) { learning.tabs[1][1] = certs; const a = learning.actions; learning.actions = () => btn('+ Training need', 'nominate') + (a ? a() : ''); }
const careers = modules.find(m => m.id === 'careers');
if (careers) { careers.tabs[1][1] = succession; careers.tabs[2][1] = careerPath; }
})();
