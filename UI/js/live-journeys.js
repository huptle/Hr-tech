/* NUI-10: Onboarding and exits on live data.
   Journeys (onboarding, probation, transfer, exit) are Projects in the HR backend and their checklist items are Tasks.
   - Journeys tab: filter by type, tick items (saved straight away), start a journey for an employee with an editable checklist
   S.journeys keeps the prototype's shape: {name, type, date, tasks:[[subject, done, taskId]]}.
   Loaded before enterprise.js. */
(() => {
const {S,$,esc,who,pill,card,btn,bar,open,close,toast,refresh,actions:A,modules} = HX;
const api = () => window.HuptleAPI;
const fmt = d => d ? new Date(d + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', timeZone:'UTC'}) : '';
const CHECKLIST = {
  Onboarding: ['Collect ID, address and bank documents', 'Sign offer letter and NDA', 'Create email and system access', 'Assign laptop and equipment', 'Induction and buddy introduction', 'Set 30-day goals'],
  Probation: ['Manager review', 'Self review', 'Decide: confirm or extend', 'Issue confirmation letter'],
  Transfer: ['Approve transfer', 'Update employee record', 'Handover of work', 'Update access and equipment'],
  Exit: ['Accept resignation', 'Knowledge transfer', 'Return laptop and ID card', 'Revoke system access', 'Exit interview', 'Final settlement to payroll'],
};
let jf = 'All', busy = false;

async function loadJourneys() {
  try {
    const r = await api().get('/api/v1/journeys');
    S.journeys = r.journeys.map(j => ({ ...j, date: fmt(j.due), tasks: j.tasks.map(t => [t.subject, t.done ? 1 : 0, t.id]) }));
    S.jrnError = null;
  } catch (e) { S.journeys = []; S.jrnError = e.message; }
}
api().register(loadJourneys);
api().LIVE.add('transitions:0');
const reload = async () => { await loadJourneys(); refresh(); };

A['j-filter'] = t => { jf = t; refresh(); };
A['task-tick'] = async a => {
  if (busy) return;
  const [j, t] = a.split(':').map(Number), jr = S.journeys[j], task = jr && jr.tasks[t];
  if (!task) return;
  busy = true;
  try {
    const r = await api().post(`/api/v1/journeys/tasks/${encodeURIComponent(task[2])}`, { done: !task[1] });
    if (r.journeyDone) toast(`${jr.name}: all tasks complete`);
  } catch (e) { toast(e.message); }
  busy = false; await reload();
};

const checklistFor = type => CHECKLIST[type].join('\n');
A['journey-new'] = () => {
  if (S.jrnError) return toast('Journeys are not available: ' + S.jrnError);
  const staff = S.staff || [], due = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  open(`<h2>Start a journey</h2><form id="jform">
    <label class="f">Employee<select name="employee">${staff.map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.id)})</option>`).join('')}</select></label>
    <label class="f">Type<select name="type">${Object.keys(CHECKLIST).map(t => `<option>${t}</option>`).join('')}</select></label>
    <label class="f">Target date<input name="due" type="date" required value="${due}"></label>
    <label class="f">Checklist (one item per line)<textarea name="tasks" rows="7" required>${esc(checklistFor('Onboarding'))}</textarea></label>
    <p class="muted">Saved in the HR backend as a project with one task per item.</p>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Start</button></div></form>`);
  const f = $('#jform');
  f.elements.type.addEventListener('change', () => { f.elements.tasks.value = checklistFor(f.elements.type.value); });
  f.onsubmit = async e => {
    e.preventDefault(); const b = f.querySelector('.btn.pri'); b.disabled = true;
    const v = Object.fromEntries(new FormData(f));
    try { await api().post('/api/v1/journeys', { ...v, tasks: v.tasks.split('\n').map(s => s.trim()).filter(Boolean) }); close(); await reload(); toast(`${v.type} journey started`); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};

const journeys = () => {
  if (S.jrnError) return card('Journeys', `<p class="muted">Could not load journeys: ${esc(S.jrnError)}</p>`);
  const list = S.journeys.map((j, ji) => [j, ji]).filter(([j]) => jf === 'All' || j.type === jf);
  return `<div class="toolbar">${['All', ...Object.keys(CHECKLIST)].map(t => `<button class="chip ${t === jf ? 'on' : ''}" data-act="j-filter" data-arg="${t}">${t}</button>`).join('')}<span class="muted">Ticks are saved straight away</span></div>
    <div class="grid g2">${list.map(([j, ji]) => { const n = j.tasks.length, d = j.tasks.filter(t => t[1]).length, pct = n ? Math.round(d / n * 100) : 0;
      return card(who(j.name, `${j.type} · due ${j.date || '—'}`), `${bar(pct)}${j.tasks.map((t, ti) => `<label class="row"><input type="checkbox" ${t[1] ? 'checked' : ''} data-act="task-tick" data-arg="${ji}:${ti}"><span class="grow ${t[1] ? 'done' : ''}">${esc(t[0])}</span></label>`).join('')}<small class="muted">${esc(j.id)} · ${esc(j.emp)}</small>`, pct === 100 ? pill('Complete', 'good') : pct + '%'); }).join('')
      || '<div class="empty">No journeys yet. Start one for a new joiner or a leaver.</div>'}</div>`;
};

const mod = modules.find(m => m.id === 'transitions');
if (mod) mod.tabs[0][1] = journeys;
})();
