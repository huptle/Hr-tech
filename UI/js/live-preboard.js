/* NUI-22: Employee journeys > Pre-boarding on live data.
   HR sends a new joiner a one-time link (emailed when email is set up, otherwise copied and shared by hand).
   The joiner fills contact, address, emergency contact and bank details on preboard.html; the details go
   straight to their employee record in Frappe HR. This screen shows who has been sent a link and what came back. */
(() => {
const {S,$,esc,who,pill,stat,card,table,btn,open,toast,refresh,actions:A} = HX;
const api = () => window.HuptleAPI;
const fmt = d => d ? new Date(d).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'}) : '—';
const day = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}) : '';

async function loadPreboard() {
  try { S.pre = (await api().get('/api/v1/preboard')).links; S.preError = null; }
  catch (e) { S.pre = []; S.preError = e.message; }
  const f = HX.fx && HX.fx.transitions && HX.fx.transitions.find(x => x.slug === 'pre-boarding');
  if (f) { f.kind = 'custom'; f.add = null; f.render = () => screen(); }
}
api().register(loadPreboard);
api().LIVE.add('transitions:pre-boarding');
const reload = async () => { await loadPreboard(); refresh(); };

const linkDone = r => {
  const head = r.emailed ? `<p>Email sent to <b>${esc(r.email)}</b>. You can also share the link yourself:</p>`
    : `<p>${r.emailError ? esc(r.emailError) : r.email ? 'Email is not set up on this server yet.' : 'No personal email was given.'} Send this link to the new joiner yourself (WhatsApp or mail). It works once and expires in 14 days.</p>`;
  open(`<h2>${r.emailed ? 'Pre-boarding link sent' : 'Pre-boarding link ready'}</h2>${head}<div class="letter" id="pre-link" style="word-break:break-all;font-size:13px">${esc(r.link)}</div>
    <div class="foot"><button class="btn" data-act="close">Done</button><button class="btn pri" data-act="pre-copy">Copy link</button></div>`);
};
A['pre-copy'] = () => navigator.clipboard?.writeText($('#pre-link').textContent).then(() => toast('Link copied'), () => toast('Could not copy'));
A['pre-new'] = (emp = '') => {
  if (S.preError) return toast(S.preError);
  const soon = d => d && d >= new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const people = [...(S.staff || [])].sort((a, b) => (soon(b.joined) ? 1 : 0) - (soon(a.joined) ? 1 : 0) || String(b.joined).localeCompare(a.joined));
  open(`<h2>Send a pre-boarding link</h2><form id="preform">
    <label class="f">New joiner<select name="emp" required><option value="">Choose the employee</option>${people.map(p => `<option value="${esc(p.id)}" ${p.id === emp ? 'selected' : ''}>${esc(p.name)}${p.joined ? ' · joins ' + day(p.joined) : ''}</option>`).join('')}</select></label>
    <label class="f">Personal email (optional)<input name="email" type="email" maxlength="160" placeholder="Where to send the link"></label>
    <p class="muted">Add the new joiner as an employee first (Core HR). They fill in contact, address, emergency contact and bank details, which go straight to their record.</p>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Create link</button></div></form>`);
  $('#preform').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { const v = Object.fromEntries(new FormData(e.target)); const r = await api().post('/api/v1/preboard', { action: 'send', ...v }); await reload(); linkDone(r); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
A['pre-again'] = async emp => { try { const r = await api().post('/api/v1/preboard', { action: 'send', emp }); await reload(); linkDone(r); } catch (e) { toast(e.message); } };
A['pre-cancel'] = async id => { if (!confirm('Cancel this link? It will stop working.')) return; try { await api().post('/api/v1/preboard', { action: 'cancel', id }); toast('Link cancelled'); } catch (e) { toast(e.message); } await reload(); };

const STATE = { Submitted: 'good', Waiting: 'warn', Expired: 'bad', Cancelled: '' };
const screen = () => {
  if (S.preError) return card('Not available', `<p class="muted">Could not load: ${esc(S.preError)}</p>`);
  const list = S.pre;
  return `<div class="toolbar">${btn('+ Send pre-boarding link', 'pre-new', '', 'pri')}</div>
    <div class="grid g3">${stat('Waiting for details', list.filter(l => l.status === 'Waiting').length)}${stat('Details received', list.filter(l => l.status === 'Submitted').length)}${stat('Expired', list.filter(l => l.status === 'Expired').length)}</div>`
    + card('New joiners', list.length ? table(['Employee', 'Sent to', 'Sent', 'Status', 'Details received', ''], list.map(l => `<tr><td>${who(l.empName, l.emp)}</td><td>${esc(l.email || 'Shared by hand')}</td><td>${fmt(l.sent)}<br><small class="muted">by ${esc(l.by)}</small></td>
      <td>${pill(l.status, STATE[l.status])}</td><td>${l.status === 'Submitted' ? `${fmt(l.submitted)}<br><small class="muted">${esc(l.filled.join(', '))}</small>` : '—'}</td>
      <td style="white-space:nowrap">${l.status !== 'Submitted' ? btn(l.status === 'Waiting' ? 'New link' : 'Send again', 'pre-again', l.emp, 'sm') : ''}${l.status === 'Waiting' ? ' ' + btn('Cancel', 'pre-cancel', l.id, 'sm danger') : ''}</td></tr>`)) : '<div class="empty">No pre-boarding links yet.</div>', 'Details go straight to the employee record')
    + card('What the new joiner is asked for', '<div class="row"><span class="grow">Contact, current and permanent address, emergency contact, blood group, bank account for salary and PAN. ID, address proof and education certificates are brought on day one.</span></div>');
};
})();
