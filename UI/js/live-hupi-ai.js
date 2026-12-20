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
  try { const r = await api().get('/api/v1/hupi'); on = !!r.enabled; S.hupiAI = on ? r : null; }
  catch (e) { on = false; S.hupiAI = null; }
}
api().register(loadStatus);

const repaint = () => {
  document.dispatchEvent(new Event('hupi:chat'));                     /* Hupi's panel */
  if (/^#\/?service(\/0)?$/.test(location.hash) || location.hash === '#service') HX.refresh && HX.refresh(); /* HR helpdesk > HAi */
};

async function askModel(q) {
  const chat = (S.chat = S.chat || []);
  const history = chat.slice(-4).map(m => ({ me: !!m.me, t: String(m.t || '').slice(0, 600) }));
  const msg = { me: false, t: '…' };
  chat.push({ me: true, t: q }, msg);
  repaint();
  let r;
  try {
    r = await fetch('/api/v1/hupi', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q, history }) });
  } catch (e) { msg.t = 'I cannot reach the server right now. Please check your connection.'; repaint(); return; }
  if (r.status === 401) { location.replace('login.html'); return; }
  if (!r.ok) { const j = await r.json().catch(() => ({})); msg.t = j.error || 'I could not answer that right now.'; repaint(); return; }
  let sources = [];
  try { sources = JSON.parse(decodeURIComponent(r.headers.get('X-Hupi-Sources') || '%5B%5D')); } catch (e) {}
  const reader = r.body.getReader(), dec = new TextDecoder();
  let text = '', last = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += dec.decode(value, { stream: true });
      if (Date.now() - last > 120) { msg.t = text; repaint(); last = Date.now(); }
    }
  } catch (e) { text += text ? ' …(the answer was cut off)' : 'The answer was cut off. Please ask again.'; }
  const used = [...new Map(sources.map(s => [s.policy + s.section, s])).values()];
  const cited = used.filter(s => text.includes(s.section));
  msg.t = text.trim() + (cited.length ? '\n\nSource: ' + cited.map(s => `${s.policy}, section ${s.section}`).join('; ') : '');
  repaint();
}

/* questions that are not quick commands go to the model when it is on; otherwise the scripted answers stay */
const scripted = A.ask;
A.ask = q => { q = String(q || '').trim(); if (!q) return; if (on) askModel(q); else if (scripted) scripted(q); };
})();
