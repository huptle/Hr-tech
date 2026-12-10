/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* Bottom dock (module navigation) and the floating HR assistant. */
(() => {
const {S,$,esc,icon,actions:A,modules,hooks} = HX;

/* ---------- dock ---------- */
const GROUPS = [
  ['Overview','Home','home'], ['People','People','users'], ['Time and pay','Pay','wallet'],
  ['Grow','Grow','chart'], ['Culture and service','Culture','heart'], ['Insights and admin','Insights','pie'],
];
const QUICK = [['Apply for leave','leave-new','calendar'],['Claim an expense','claim-new','plane'],['Raise an HR ticket','ticket-new','help'],['Give recognition','kudos-new','heart']];
const dock = document.createElement('nav'); dock.id = 'dock'; dock.setAttribute('aria-label','Main'); document.body.append(dock);
let tray = null; /* name of the open group, or 'new' */

const here = () => modules.find(m => m.id === location.hash.slice(2).split('/')[0]) || modules[0];
const trayHtml = () => {
  if (!tray) return '';
  const tiles = tray === 'new'
    ? QUICK.map(([l,a,i]) => `<button data-act="${a}" data-close>${icon(i)}<span><b>${l}</b></span></button>`)
    : modules.filter(m => m.group === tray).map(m => { const n = m.badge?.(); return `<a href="#/${m.id}" data-close>${icon(m.icon)}<span><b>${m.title}${n ? ` · ${n}` : ''}</b><small>${m.desc}</small></span></a>`; });
  return `<div class="tray"><span class="eyebrow">${tray === 'new' ? 'Create' : tray}</span><div class="tiles">${tiles.join('')}</div></div>`;
};
function draw() {
  const m = here();
  const item = (key, label, ic, on, count) => `<button data-dock="${key}" class="${tray === key ? 'open' : on ? 'on' : ''}" ${key === 'Overview' ? '' : `aria-expanded="${tray === key}"`}>${icon(ic)}${label}${count ? `<em>${count}</em>` : ''}</button>`;
  dock.innerHTML = trayHtml() + `<div class="dockbar">${GROUPS.map(([g,label,ic]) => item(g, label, ic, m.group === g,
    modules.filter(x => x.group === g).reduce((a,x) => a + (x.badge?.() || 0), 0))).join('')}<i></i>${item('new','New','plus')}</div>`;
}
const setTray = key => { if (tray === key) return; tray = key; draw(); };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-dock]');
  if (b) {
    const key = b.dataset.dock;
    if (key === 'Overview') { setTray(null); return HX.go('home'); }
    setTray(tray === key ? null : key);
    return void dock.querySelector(`[data-dock="${key}"]`).focus();
  }
  /* the click target may already be detached if the screen re-rendered */
  if (e.target.closest('[data-close]') || (e.target.isConnected && !e.target.closest('#dock'))) setTray(null);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { setTray(null); setBot(false); } });

/* ---------- HR assistant ---------- */
/* the Huptle mark: a white square with the H cut out */
const MARK = '<svg class="mark" viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" rx="3" fill="#fff"/><path fill="#3d507b" d="M8 6h4.500v7h5V6H22v18h-4.500v-7.500h-5V24H8z"/></svg>';
const fab = document.createElement('button'); fab.id = 'botbtn'; fab.innerHTML = MARK + '<b class="ai" aria-hidden="true">Ai<svg class="spark" viewBox="0 0 24 24"><path d="M12 1l2.600 8.400L23 12l-8.400 2.600L12 23l-2.600-8.400L1 12l8.400-2.600z"/></svg></b>'; fab.setAttribute('aria-label','Open HAi, Huptle AI'); fab.title = 'HAi · Huptle AI'; fab.setAttribute('aria-expanded','false');
const bot = document.createElement('section'); bot.id = 'bot'; bot.hidden = true; bot.setAttribute('aria-label','HAi, Huptle AI');
bot.innerHTML = `<header>${MARK}<span><b>HAi · Huptle AI</b><small>Scripted demo, no AI model connected yet</small></span><button type="button" aria-label="Close assistant">×</button></header>
  <div class="chat" aria-live="polite"></div>
  <div class="chips">${['My leave balance','Where is my payslip?','Next holiday'].map(q => `<button type="button" class="chip">${q}</button>`).join('')}</div>
  <form><input id="botq" placeholder="Ask HAi" aria-label="Ask HAi" autocomplete="off"><button class="btn pri">Send</button></form>`;
document.body.append(bot, fab);

function messages() {
  const box = $('.chat', bot);
  box.innerHTML = S.chat.map(m => `<div class="msg ${m.me ? 'me' : ''}">${esc(m.t)}</div>`).join('');
  box.scrollTop = box.scrollHeight;
}
function setBot(open) {
  if (bot.hidden === !open) return;
  bot.hidden = !open; fab.setAttribute('aria-expanded', open);
  if (open) { messages(); $('#botq').focus(); } else fab.focus();
}
const ask = q => { if (q.trim()) A.ask(q); };
fab.onclick = () => setBot(bot.hidden);
$('header button', bot).onclick = () => setBot(false);
bot.querySelectorAll('.chip').forEach(c => c.onclick = () => ask(c.textContent));
$('form', bot).onsubmit = e => { e.preventDefault(); ask($('#botq').value); $('#botq').value = ''; $('#botq').focus(); };

hooks.push(() => { draw(); if (!bot.hidden) messages(); });
window.addEventListener('hashchange', () => setTray(null));
})();
