/* NUI-19: Engagement and the policy library on live data (kept per company on the Huptle server).
   - Engagement > Wall: recognition with endorsements, the open pulse survey, birthdays and work anniversaries (from Frappe HR)
   - Engagement > Survey results: pulse surveys with scores by driver, participation and anonymous comments
   - Engagement > Announcements and internal communication: draft, publish, archive, and who has read them
   - Core HR > Policies and SOPs (also Company policy studio and SOP definition): write or upload, version, acknowledge
   Home's Announcements card and the "Give recognition" quick action use the same live data.
   Survey answers are anonymous: the server keeps no name with an answer. Loaded before enterprise.js. */
(() => {
const {S,$,esc,pill,stat,card,table,btn,open,close,toast,refresh,actions:A,modules} = HX;
const api = () => window.HuptleAPI;
const fmt = d => d ? new Date(d).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'}) : '';
const short = d => d ? new Date(d).toLocaleDateString('en-GB', {day:'numeric', month:'short'}) : '';
const author = () => !HX.can || HX.can('edit'); /* Admin and HR views can write; Manager and Employee views only read and react */
const VALUES = ['Teamwork', 'Customer first', 'Ownership', 'Going the extra mile', 'Celebration'];
const DRIVERS = ['Manager', 'Growth', 'Wellbeing', 'Recognition', 'Workload', 'Belonging', 'General'];
(() => { const st = document.createElement('style'); st.textContent = '.nui-link{background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer;text-align:left}.nui-link:hover b{text-decoration:underline}'; document.head.appendChild(st); })();
const PULSE = [['I would recommend Huptle as a good place to work', 'Belonging'], ['My manager supports me', 'Manager'], ['I have a manageable workload', 'Workload'], ['I am learning and growing here', 'Growth'], ['I feel recognised for my work', 'Recognition']];

async function loadEngage() {
  try {
    const r = await api().get('/api/v1/engage'); S.eng = r; S.engError = null;
    /* Home, the announcement email helper and the dock read S.announcements */
    S.announcements = r.announcements.filter(a => a.status === 'Published').map(a => ({ ...a, d: short(a.d) }));
  } catch (e) { S.eng = null; S.engError = e.message; S.announcements = []; }
  for (const [mod, slug, render] of [['engage', 'announcements-and-internal-communication', () => announcements()], ['core', 'company-policy-studio', () => policies('Policy')], ['core', 'sop-definition', () => policies('SOP')]]) {
    const f = HX.fx && HX.fx[mod] && HX.fx[mod].find(x => x.slug === slug);
    if (f) { f.kind = 'custom'; f.add = null; f.render = render; }
  }
}
api().register(loadEngage);
['engage:0', 'engage:1', 'engage:announcements-and-internal-communication', 'core:3', 'core:company-policy-studio', 'core:sop-definition'].forEach(k => api().LIVE.add(k));
/* with announcements live, everything on Home is live */
delete api().PARTIAL['home:0']; api().LIVE.add('home:0');
const reload = async () => { await loadEngage(); refresh(); };
const errorCard = () => S.engError ? card('Not available', `<p class="muted">Could not load: ${esc(S.engError)}</p>`) : '';
const send = async (body, done) => {
  try { await api().post('/api/v1/engage', body); if (done) toast(done); } catch (e) { toast(e.message); }
  await reload();
};
const formSend = (id, shape, done) => {
  $('#' + id).onsubmit = async e => {
    e.preventDefault(); const b = e.submitter && e.submitter.classList.contains('btn') ? e.submitter : e.target.querySelector('.btn.pri');
    e.target.querySelectorAll('.btn').forEach(x => x.disabled = true);
    try { await api().post('/api/v1/engage', await shape(Object.fromEntries(new FormData(e.target)), b)); close(); await reload(); toast(typeof done === 'function' ? done(b) : done); }
    catch (err) { e.target.querySelectorAll('.btn').forEach(x => x.disabled = false); toast(err.message); }
  };
};
const foot = (label, extra = '') => `<div class="foot"><button type="button" class="btn" data-act="close">Cancel</button>${extra}<button class="btn pri" value="publish">${label}</button></div>`;
const opts = (list, sel) => list.map(v => `<option ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');

/* ---------- recognition ---------- */
A['kudos-new'] = (pre = '') => {
  if (S.engError) return toast(S.engError);
  const [emp, value, msg] = String(pre || '').split('|');
  const staff = (S.staff || []).filter(p => p.id !== S.me);
  open(`<h2>Recognise a colleague</h2><form id="kudosform">
    <label class="f">Who?<select name="toEmployee" required><option value="">Choose a colleague</option>${staff.map(p => `<option value="${esc(p.id)}" ${p.id === emp ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label class="f">Value<select name="value">${opts(VALUES, value || 'Teamwork')}</select></label>
    <label class="f">What did they do?<textarea name="message" rows="3" required maxlength="1000">${esc(msg || '')}</textarea></label>
    ${foot('Post')}</form>`);
  formSend('kudosform', v => ({ action: 'kudos-new', ...v, toName: (staff.find(p => p.id === v.toEmployee) || {}).name || '' }), 'Recognition posted');
};
A.like = id => send({ action: 'kudos-like', id });
A['kudos-remove'] = id => { if (confirm('Remove this recognition from the wall?')) send({ action: 'kudos-remove', id }, 'Removed'); };
A.wish = a => A['kudos-new'](a);
const kudosList = () => S.eng.kudos.map(k => `<div class="kudos"><b>${esc(k.to)}</b> <span class="muted">from ${esc(k.from)} · ${short(k.d)}</span>${k.value ? ' ' + pill(k.value) : ''}<div>${esc(k.txt)}</div>
  <div class="toolbar">${btn((k.liked ? '✓ Endorsed' : 'Endorse') + ' · ' + k.likes, 'like', k.id, 'sm' + (k.liked ? ' pri' : ''))}${k.mine ? btn('Remove', 'kudos-remove', k.id, 'sm') : ''}</div></div>`).join('')
  || `<div class="empty">No recognition yet. ${btn('+ Recognise', 'kudos-new', '', 'sm pri')}</div>`;

/* ---------- celebrations ---------- */
const when = c => c.inDays === 0 ? 'Today' : c.inDays === 1 ? 'Tomorrow' : short(c.date + 'T00:00:00');
const ord = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
const celebrations = () => {
  const list = S.eng.celebrate;
  if (!list) return '<p class="muted">Birthdays and anniversaries are not available right now.</p>';
  return list.slice(0, 8).map(c => {
    const what = c.kind === 'Birthday' ? 'Birthday' : `${ord(c.years)} work anniversary`;
    const msg = c.kind === 'Birthday' ? 'Happy birthday! Wishing you a wonderful year ahead.' : `Congratulations on ${c.years} year${c.years > 1 ? 's' : ''} at Huptle. Thank you for everything you do.`;
    return `<div class="row"><span class="grow"><b>${esc(c.empName)}</b><small>${what} · ${when(c)}</small></span>${c.emp !== S.me ? btn('Send wishes', 'wish', `${c.emp}|Celebration|${msg}`, 'sm') : pill('You', 'good')}</div>`;
  }).join('') || '<div class="empty">No birthdays or anniversaries in the next 30 days.</div>';
};

/* ---------- pulse surveys ---------- */
A['survey-answer'] = id => {
  const s = S.eng.surveys.find(x => x.id === id); if (!s) return;
  open(`<h2>${esc(s.title)}</h2><p class="muted">Anonymous. Your name is not stored with your answers.</p><form id="pulseform">
    ${s.questions.map((q, i) => `<fieldset class="f"><legend>${esc(q.q)}</legend><div class="moods">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="q${i}" value="${n}" required> ${n}</label>`).join(' ')}</div></fieldset>`).join('')}
    <p class="muted">1 strongly disagree, 5 strongly agree</p>
    <label class="f">Anything else? (optional)<textarea name="comment" rows="2" maxlength="1000"></textarea></label>
    ${foot('Send')}</form>`);
  formSend('pulseform', v => ({ action: 'survey-answer', id, scores: s.questions.map((_, i) => +v['q' + i]), comment: v.comment || '' }), 'Thanks. Your answers are anonymous.');
};
A.mood = () => { const s = S.eng && S.eng.surveys.find(x => x.status === 'Open' && !x.answered); if (s) A['survey-answer'](s.id); };
A['survey-new'] = () => {
  open(`<h2>New pulse survey</h2><form id="surveyform">
    <label class="f">Title<input name="title" required maxlength="140" value="Pulse check · ${new Date().toLocaleDateString('en-GB', {month:'long', year:'numeric'})}"></label>
    ${PULSE.map(([q, d], i) => `<div class="grid g21"><label class="f">Question ${i + 1}<input name="q${i}" maxlength="200" value="${esc(q)}"></label><label class="f">Driver<select name="d${i}">${opts(DRIVERS, d)}</select></label></div>`).join('')}
    <label class="f">Closes on (optional)<input name="closes" type="date"></label>
    <p class="muted">Leave a question empty to drop it. Answers are on a 1 to 5 scale and anonymous.</p>
    ${foot('Launch')}</form>`);
  formSend('surveyform', v => ({ action: 'survey-new', title: v.title, closes: v.closes, questions: PULSE.map((_, i) => ({ q: v['q' + i], driver: v['d' + i] })).filter(q => q.q && q.q.trim()) }), 'Survey launched');
};
A['survey-set'] = a => { const [id, o] = a.split(':'); send({ action: 'survey-status', id, open: o === '1' }, o === '1' ? 'Survey reopened' : 'Survey closed'); };
const pulseCard = () => {
  const s = S.eng.surveys.find(x => x.status === 'Open');
  if (!s) return card('Pulse survey', `<p class="muted">No survey is open.</p>${author() ? btn('+ Pulse survey', 'survey-new', '', 'sm') : ''}`, 'Anonymous', 'mb');
  return card('Pulse survey', `<p><b>${esc(s.title)}</b></p><p class="muted">${s.questions.length} questions · ${s.responses} answered${s.closes ? ' · closes ' + short(s.closes + 'T00:00:00') : ''}</p>
    ${s.answered ? pill('✓ You have answered', 'good') : btn('Answer now', 'survey-answer', s.id, 'pri')}`, 'Anonymous', 'mb');
};
const score = v => v == null ? '—' : `${v} / 5`;
const surveyResults = () => {
  if (errorCard()) return errorCard();
  const list = S.eng.surveys, n = Math.max(1, S.eng.headcount);
  const tools = `<div class="toolbar">${author() ? btn('+ Pulse survey', 'survey-new', '', 'pri') : ''}</div>`;
  if (!list.length) return tools + '<div class="empty">No surveys yet.</div>';
  const latest = list[0], drivers = {};
  latest.questions.forEach(q => { if (q.avg != null) (drivers[q.driver] = drivers[q.driver] || []).push(q.avg); });
  const overall = latest.questions.filter(q => q.avg != null);
  const avg = overall.length ? Math.round(overall.reduce((s, q) => s + q.avg, 0) / overall.length * 10) / 10 : null;
  const trend = list.slice(0, 6).reverse().map(s => { const v = s.questions.filter(q => q.avg != null); return [short(s.d), v.length ? Math.round(v.reduce((a, q) => a + q.avg, 0) / v.length * 20) : 0]; });
  return tools + `<div class="grid g3">${stat('Average score', score(avg), esc(latest.title))}${stat('Participation', Math.min(100, Math.round(latest.responses / n * 100)) + '%', `${latest.responses} of ${S.eng.headcount} people`)}${stat('Surveys run', list.length)}</div>
    <div class="grid g2">${card('By driver', Object.keys(drivers).length ? HX.hbars(Object.entries(drivers).map(([d, v]) => [d, Math.round(v.reduce((a, b) => a + b, 0) / v.length * 20)])) : '<p class="muted">No answers yet.</p>', 'Score out of 100, latest survey')}
    ${card('Over time', trend.length > 1 ? HX.lines(trend.map(t => t[0]), [['Score', trend.map(t => t[1])]], '') : '<p class="muted">Run more than one survey to see a trend.</p>', 'Score out of 100')}</div>`
    + list.map(s => card(esc(s.title), table(['Question', 'Driver', 'Average'], s.questions.map(q => `<tr><td>${esc(q.q)}</td><td>${pill(q.driver)}</td><td><b>${score(q.avg)}</b></td></tr>`))
      + (s.comments.length ? `<h3 style="margin-top:12px">Comments</h3>${s.comments.map(c => `<div class="row"><span class="grow">“${esc(c)}”</span></div>`).join('')}` : s.responses && s.responses < 3 ? '<p class="muted">Comments are shown once 3 people have answered.</p>' : '')
      + `<div class="foot"><span class="muted grow">${s.responses} answered · started ${fmt(s.d)} by ${esc(s.by)}</span>${s.status === 'Open' && !s.answered ? btn('Answer', 'survey-answer', s.id, 'sm pri') : ''}${s.mine ? btn(s.status === 'Open' ? 'Close survey' : 'Reopen', 'survey-set', `${s.id}:${s.status === 'Open' ? 0 : 1}`, 'sm') : ''}</div>`,
      pill(s.status, s.status === 'Open' ? 'good' : ''), 'mb')).join('');
};

/* ---------- announcements ---------- */
A['ann-new'] = () => {
  if (S.engError) return toast(S.engError);
  open(`<h2>New announcement</h2><form id="annform">
    <label class="f">Title<input name="title" required maxlength="140"></label>
    <label class="f">Message<textarea name="body" rows="5" required maxlength="4000"></textarea></label>
    <label class="f">Audience<input name="audience" maxlength="80" value="Everyone"></label>
    ${foot('Publish', '<button class="btn" value="draft">Save as draft</button>')}</form>`);
  formSend('annform', (v, b) => ({ action: 'ann-new', ...v, draft: b && b.value === 'draft' }), b => b && b.value === 'draft' ? 'Draft saved' : 'Announcement published');
};
/* Home passes the index in S.announcements; the announcements screen passes the id */
A['ann-ack'] = i => { const a = S.announcements[i] || S.eng.announcements.find(x => x.id === i); if (a) send({ action: 'ann-read', id: a.id }); };
A['ann-set'] = a => { const [id, status] = a.split(':'); send({ action: 'ann-status', id, status }, status === 'Published' ? 'Published' : 'Archived'); };
A['ann-open'] = id => {
  const a = S.eng.announcements.find(x => x.id === id); if (!a) return;
  open(`<h2>${esc(a.t)}</h2><p class="muted">${esc(a.audience)} · ${fmt(a.d)} · ${esc(a.by)}</p><div style="white-space:pre-wrap">${esc(a.b)}</div>
    <div class="foot"><button type="button" class="btn" data-act="close">Close</button>${a.status === 'Published' && !a.ack ? btn('Mark read', 'ann-ack', a.id, 'pri') : ''}</div>`);
};
const announcements = () => {
  if (errorCard()) return errorCard();
  const n = Math.max(1, S.eng.headcount), list = S.eng.announcements;
  return `<div class="toolbar">${author() ? btn('+ New announcement', 'ann-new', '', 'pri') : ''}</div>`
    + card('Announcements', list.length ? table(['Announcement', 'Audience', 'Sent date', 'Read', 'Status', ''], list.map(a => `<tr><td><button class="nui-link" data-act="ann-open" data-arg="${esc(a.id)}"><b>${esc(a.t)}</b></button><br><small class="muted">by ${esc(a.by)}</small></td><td>${esc(a.audience)}</td><td>${a.status === 'Draft' ? '—' : fmt(a.d)}</td><td>${a.status === 'Draft' ? '—' : Math.min(100, Math.round(a.read / n * 100)) + '%'}</td>
      <td>${pill(a.status, a.status === 'Published' ? 'good' : a.status === 'Draft' ? 'warn' : '')}</td><td>${a.status === 'Published' && !a.ack ? btn('Mark read', 'ann-ack', a.id, 'sm') : ''}${a.mine && a.status !== 'Published' ? btn('Publish', 'ann-set', a.id + ':Published', 'sm pri') : ''}${a.mine && a.status === 'Published' ? btn('Archive', 'ann-set', a.id + ':Archived', 'sm') : ''}</td></tr>`)) : '<div class="empty">No announcements yet.</div>',
      `Read rate is out of ${S.eng.headcount} people with a Huptle sign-in`);
};

/* ---------- policies and SOPs ---------- */
const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('Could not read the file.')); r.readAsDataURL(f); });
A['policy-new'] = (arg = '') => {
  if (S.engError) return toast(S.engError);
  const p = S.eng.policies.find(x => x.id === arg), kind = p ? p.kind : arg === 'SOP' ? 'SOP' : 'Policy';
  const bump = v => { const m = String(v || '1.0').match(/^(\d+)\.(\d+)$/); return m ? `${m[1]}.${+m[2] + 1}` : v; };
  open(`<h2>${p ? 'Update ' + esc(p.title) : 'New document'}</h2><form id="polform">
    <label class="f">Title<input name="title" required maxlength="140" value="${esc(p ? p.title : '')}"></label>
    <label class="f">Type<select name="kind">${opts(['Policy', 'SOP'], kind)}</select></label>
    <label class="f">Version<input name="version" maxlength="20" value="${esc(p ? bump(p.version) : '1.0')}"></label>
    <label class="f">Summary (optional)<input name="summary" maxlength="300" value="${esc(p ? p.summary : '')}"></label>
    <label class="f">Content<textarea name="body" rows="8" maxlength="50000" placeholder="Write the policy or the steps here, or upload a file below">${esc(p ? p.body : '')}</textarea></label>
    <label class="f">File (optional, PDF, Word, image or text, up to 5 MB)<input name="upload" type="file" accept=".pdf,.docx,.png,.jpg,.jpeg,.txt"></label>
    ${p && p.file ? `<p class="muted">Current file: ${esc(p.file)}. Upload a new one to replace it.</p>` : ''}
    <p class="muted">A new version number asks everyone to acknowledge it again.</p>
    ${foot('Publish', '<button class="btn" value="draft">Save as draft</button>')}</form>`);
  formSend('polform', async (v, b) => {
    const f = $('#polform [name=upload]').files[0];
    if (f && f.size > 5 * 1024 * 1024) throw new Error('The file is larger than 5 MB.');
    return { action: 'policy-save', id: p ? p.id : '', title: v.title, kind: v.kind, version: v.version, summary: v.summary, body: v.body, draft: b && b.value === 'draft', file: f ? { name: f.name, data: await readFile(f) } : null };
  }, b => b && b.value === 'draft' ? 'Draft saved' : 'Published');
};
A['policy-ack'] = id => { const p = S.eng && S.eng.policies.find(x => x.id === id); if (!p) return; send({ action: 'policy-ack', id }, 'Acknowledgement recorded'); };
A['policy-retire'] = id => { if (confirm('Retire this document? It will no longer be shown to everyone.')) send({ action: 'policy-retire', id }, 'Retired'); };
A['policy-open'] = id => {
  const p = S.eng.policies.find(x => x.id === id); if (!p) return;
  open(`<h2>${esc(p.title)}</h2><p class="muted">${esc(p.kind)} · version ${esc(p.version)} · updated ${fmt(p.updated)} by ${esc(p.by)}</p>
    ${p.summary ? `<p><b>${esc(p.summary)}</b></p>` : ''}${p.body ? `<div style="white-space:pre-wrap;max-height:50vh;overflow:auto">${esc(p.body)}</div>` : ''}
    ${p.file ? `<p><a class="btn sm" href="/api/v1/engage/policy/${encodeURIComponent(p.id)}" target="_blank" rel="noopener">Open ${esc(p.file)}</a></p>` : ''}
    <div class="foot"><button type="button" class="btn" data-act="close">Close</button>${p.mine ? btn('Who acknowledged', 'policy-acks', p.id) : ''}${p.status === 'Published' && !p.acked ? btn('I have read and accept this', 'policy-ack', p.id, 'pri') : ''}</div>`);
};
A['policy-acks'] = async id => {
  const p = S.eng.policies.find(x => x.id === id);
  try { const r = await api().get(`/api/v1/engage/policy/${encodeURIComponent(id)}?acks=1`);
    open(`<h2>${esc(p.title)} · version ${esc(p.version)}</h2>${r.acks.length ? table(['Name', 'Acknowledged on'], r.acks.map(a => `<tr><td>${esc(a.name)}</td><td>${fmt(a.at)}</td></tr>`)) : '<div class="empty">Nobody has acknowledged this version yet.</div>'}
      <div class="foot"><button type="button" class="btn" data-act="close">Close</button></div>`); }
  catch (e) { toast(e.message); }
};
const policies = kind => {
  if (errorCard()) return errorCard();
  const n = Math.max(1, S.eng.headcount), list = S.eng.policies.filter(p => !kind || p.kind === kind);
  const rows = list.map(p => `<tr><td><button class="nui-link" data-act="policy-open" data-arg="${esc(p.id)}"><b>${esc(p.title)}</b></button>${p.summary ? `<br><small class="muted">${esc(p.summary)}</small>` : ''}${S.hupiAI && p.ai ? `<br><small class="muted" title="${esc(p.aiNote || '')}">Hupi: ${esc(p.ai === 'Ready' ? 'can answer from this' : p.ai === 'Indexing' ? 'reading it…' : p.ai === 'No text' ? 'no text to read (paste the text into Content)' : 'could not read it')}</small>` : ''}</td><td>${pill(p.kind)}</td><td>v${esc(p.version)}${p.file ? ' · 📎' : ''}</td>
    <td>${p.status === 'Published' ? Math.min(100, Math.round(p.ackCount / n * 100)) + '%' : '—'}</td>
    <td>${p.status !== 'Published' ? pill(p.status, p.status === 'Draft' ? 'warn' : '') : p.acked ? pill('Acknowledged', 'good') : btn('Acknowledge', 'policy-open', p.id, 'sm pri')}</td>
    <td>${p.mine ? btn('Update', 'policy-new', p.id, 'sm') + (p.status !== 'Retired' ? btn('Retire', 'policy-retire', p.id, 'sm') : '') : ''}</td></tr>`);
  return `<div class="toolbar">${author() ? btn(kind === 'SOP' ? '+ New SOP' : '+ New document', 'policy-new', kind || 'Policy', 'pri') : ''}${S.hupiAI && author() && HX.actions['hupi-search'] ? btn("Test Hupi's search", 'hupi-search') : ''}</div>`
    + card(kind === 'SOP' ? 'Standard procedures' : kind === 'Policy' ? 'Policies' : 'Documents', rows.length ? table(['Document', 'Type', 'Version', 'Acknowledged', 'Your status', ''], rows) : '<div class="empty">No documents yet.</div>', 'Open a document to read and acknowledge it');
};

/* ---------- wall and module wiring ---------- */
const wall = () => errorCard() || `<div class="grid g21">${card('Recognition', kudosList())}<div>${pulseCard()}${card('Celebrations', celebrations(), 'Next 30 days')}</div></div>`;
const engage = modules.find(m => m.id === 'engage');
if (engage) {
  engage.tabs[0][1] = wall; engage.tabs[1][1] = surveyResults;
  engage.actions = () => (author() ? btn('Announce', 'ann-new') : '') + btn('+ Recognise', 'kudos-new', '', 'pri');
}
const core = modules.find(m => m.id === 'core');
if (core) { const t = core.tabs.find(x => x[0] === 'Policies and SOPs'); if (t) t[1] = () => policies(''); }
})();
