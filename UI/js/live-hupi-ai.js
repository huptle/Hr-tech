/* eslint-disable -- static UI scripts, not part of the Next.js app */
/* NUI-32: Hupi answers questions with Huptle's own model (self-hosted on our server, no outside AI service).
   - When the server has the model switched on, the chat in Hupi and in HR helpdesk > HAi sends questions that are
     not quick commands to /api/v1/hupi. The answer appears word by word, followed by the policy sections it used.
   - Answers come only from the signed-in user's own company's published policies; the server picks the company.
   - If the model is off or busy, the chat says so; the quick commands ("apply leave tomorrow" ...) keep working. */
(() => {
const {S, actions: A} = HX;
const api = () => window.HuptleAPI;
let on = false;

async function loadStatus() {
  try {
    const r = await api().get('/api/v1/hupi'); on = !!r.enabled; S.hupiAI = on ? r : null;
    /* NUI-45: with the AI on, HR helpdesk > HAi is live, not a scripted demo */
    const svc = on && (HX.modules || []).find(m => m.id === 'service');
    if (svc && !svc.__hupi) { svc.__hupi = true; const draw = svc.tabs[0][1]; svc.tabs[0][1] = () => draw().replace('Scripted demo, no AI model connected', "Huptle's own AI · answers name the policy section"); api().LIVE.add('service:0'); }
    if (on) document.querySelectorAll('header small').forEach(el => { if (/Scripted demo/.test(el.textContent)) el.textContent = "Huptle's own AI"; });
  }
  catch (e) { on = false; S.hupiAI = null; }
}
api().register(loadStatus);

/* NUI-33: while the answer streams, only the text of the last message changes (no full redraw, so nothing
   flickers); the panel is redrawn fully only when a message is added and when the answer is complete */
const repaint = (msg, partial) => {
  document.dispatchEvent(new CustomEvent('hupi:chat', { detail: { partial: !!partial, text: msg ? msg.t : '' } }));
  const helpdesk = /^#\/?service(\/0)?$/.test(location.hash);
  if (!helpdesk) return;
  const last = document.querySelector('#view .chat .msg:last-child');
  if (partial && last) { last.textContent = msg.t; const c = last.parentElement; c.scrollTop = c.scrollHeight; }
  else if (HX.refresh) HX.refresh();
};

async function askModel(q) {
  const chat = (S.chat = S.chat || []);
  const history = chat.slice(-4).map(m => ({ me: !!m.me, t: String(m.t || '').slice(0, 600) }));
  const msg = { me: false, t: '…' };
  chat.push({ me: true, t: q }, msg);
  repaint(msg, false);
  let r;
  try {
    r = await fetch('/api/v1/hupi', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q, history }) });
  } catch (e) { msg.t = 'I cannot reach the server right now. Please check your connection.'; repaint(msg, false); return; }
  if (r.status === 401) { location.replace('login.html'); return; }
  if (!r.ok) { const j = await r.json().catch(() => ({})); msg.t = j.error || 'I could not answer that right now.'; repaint(msg, false); return; }
  let sources = [], ticket = null;
  try { sources = JSON.parse(decodeURIComponent(r.headers.get('X-Hupi-Sources') || '%5B%5D')); } catch (e) {}
  try { const tk = r.headers.get('X-Hupi-Ticket'); if (tk) ticket = JSON.parse(decodeURIComponent(tk)); } catch (e) {}
  const guarded = r.headers.get('X-Hupi-Guard');
  const reader = r.body.getReader(), dec = new TextDecoder();
  let text = '', last = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += dec.decode(value, { stream: true });
      if (Date.now() - last > 80) { msg.t = text; repaint(msg, true); last = Date.now(); }
    }
  } catch (e) { text += text ? ' …(the answer was cut off)' : 'The answer was cut off. Please ask again.'; }
  const used = [...new Map(sources.map(s => [s.policy + s.section, s])).values()];
  const cited = /section\s+\d/i.test(text) ? [] : used.filter(s => text.includes(s.section)); /* NUI-35: the answer already names its source */
  /* NUI-41: drop odd labels the model sometimes adds after answers from records, e.g. (N/A) or (my_profile) */
  text = text.trim().replace(/\s*\((?![^)]*section)[^)]{2,60}\)\.?$/i, ''); text = text.replace(/\s*\((no|none)\b[^)]{0,80}\)?\.?$/i, ''); /* NUI-46: "(No relevant policy section)" */ /* NUI-42: any closing note in brackets that is not a policy section */
  msg.t = text + (cited.length ? '\n\nSource: ' + cited.map(s => `${s.policy}, section ${s.section}`).join('; ') : '');
  /* NUI-41: hand-off. When Hupi can't answer (or it's a sensitive matter), offer an HR ticket with the question filled in */
  if (ticket) msg.act = { subject: ticket.subject, category: ticket.category, description: '' };
  else if (!guarded && /couldn'?t find|could not find|hr ticket|contact hr/i.test(text)) msg.act = { subject: q.slice(0, 140), category: '', description: `I asked Hupi: ${q}\nHupi's answer: ${text}` };
  repaint(msg, false);
}

/* NUI-33: admin check of Hupi's search: which policy sections a question finds, and why */
const {open, esc, toast} = HX;
A['hupi-search'] = () => {
  open(`<h2>Test Hupi's search</h2><p class="muted">Type a question the way an employee would. You'll see which policy sections Hupi would read before answering, best first.</p>
    <form id="hpsearch"><label class="f">Question<input name="q" required maxlength="500" placeholder="Can I take two weeks off?"></label>
    <div class="foot"><button type="button" class="btn" data-act="close">Close</button><button class="btn pri">Search</button></div></form><div id="hpsearch-out"></div>`);
  const f = document.getElementById('hpsearch');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const out = document.getElementById('hpsearch-out'), q = f.q.value.trim();
    out.innerHTML = '<p class="muted">Searching…</p>';
    try {
      const r = await api().post('/api/v1/hupi', { action: 'search', question: q });
      const pos = l => l.map(n => n ? '#' + n : '–').join(' / ');
      out.innerHTML = `<p><b>Searched as:</b> ${esc(r.query)}${r.rewritten ? `<br><b>Rewritten in policy words:</b> ${esc(r.rewritten)}` : ''}</p>`
        + (r.results.length ? r.results.map((x, i) => `<div class="card" style="margin:8px 0;padding:10px"><b>${i + 1}. ${esc(x.policy)}, section ${esc(x.section)}</b>
          <small class="muted"> · meaning rank ${pos(x.meaning)} · word rank ${pos(x.words)} · score ${x.score}</small>
          <div style="margin-top:4px">${esc(x.text.slice(0, 260))}${x.text.length > 260 ? '…' : ''}</div>
          ${x.questions ? `<small class="muted">Example questions: ${esc(x.questions.replace(/\n/g, ' · '))}</small>` : ''}</div>`).join('')
          : '<p class="muted">No published policy text to search yet.</p>');
    } catch (err) { out.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
  });
};

/* questions that are not quick commands go to the model when it is on; otherwise the scripted answers stay */
const scripted = A.ask;
A.ask = q => { q = String(q || '').trim(); if (!q) return; if (on) askModel(q); else if (scripted) scripted(q); };
})();
