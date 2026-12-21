/* App framework: state, routing, event delegation, overlays, charts. */
window.HX = (() => {
  const KEY = 'huptle-hrms-v1';
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  S = Object.assign(structuredClone(window.SEED), S || {});
  if (S.chat?.[0] && !S.chat[0].me) S.chat[0] = structuredClone(window.SEED.chat[0]);
  /* NUI-1: live data from the server (signed-in user, employees) is never saved in the browser. NUI-41: nor is the Hupi chat (it can hold payslip or leave details) */
  const LIVE_KEYS = ['chat','live','self','me','staff','liveError','leaves','leaveBal','holidays','leaveTypes','leaveMe','leaveError','att','attError','clockedAt','pay','payError','reqs','candidates','talentError','exp','expError','claims','trips','journeys','jrnError','grow','growError','goals','svc','svcError','tickets','an','anError','comp','compError','chg','chgError','eng','engError','announcements','dev','devError','rep','repError','pre','preError','tix','tixError']; /* NUI-4: leave keys; NUI-6: attendance keys; NUI-7: payroll keys; NUI-8: talent keys; NUI-9: expenses keys; NUI-10: journeys; NUI-11: grow; NUI-12: helpdesk, analytics, compensation; NUI-18: employee changes; NUI-19: engagement; NUI-20: development; NUI-21: reports; NUI-22: pre-boarding; NUI-23: tickets */
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(S).filter(([k]) => !LIVE_KEYS.includes(k))))); } catch (e) {} };

  const $ = (q, el = document) => el.querySelector(q);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => S.currency + ' ' + Math.round(n).toLocaleString(S.currency === '₹' ? 'en-IN' : 'en-US');
  /* NUI-1: also look in live employees (S.staff) and fall back to the signed-in user (S.self) */
  const person = id => (S.staff || []).find(p => p.id === id) || S.people.find(p => p.id === id) || (S.self && S.self.id === id ? S.self : null) || {id, name: String(id || 'Unknown'), role:'', dept:'', loc:'', pay:0};
  const initials = n => esc(n.split(' ').map(w => w[0]).slice(0,2).join(''));
  const av = (n, lg) => `<span class="av${lg ? ' lg' : ''}">${initials(n)}</span>`;
  const who = (n, sub) => `<span class="who">${av(n)}<span><b>${esc(n)}</b><small>${esc(sub || '')}</small></span></span>`;
  const TONE = {Approved:'good',Reimbursed:'good',Resolved:'good',Open:'warn',Pending:'warn','Pending approval':'warn','In progress':'',Rejected:'bad',High:'bad',Medium:'warn',Low:''};
  const pill = (t, tone) => `<span class="pill ${tone ?? TONE[t] ?? ''}">${esc(t)}</span>`;
  const bar = p => `<div class="bar" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100,p)}%"></i></div>`;
  const stat = (k, v, d) => `<div class="card stat"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d || ''}</div></div>`;
  const card = (title, body, sub, cls = '') => `<section class="card ${cls}"><h3>${title}${sub ? `<span class="sub">${sub}</span>` : ''}</h3>${body}</section>`;
  const table = (cols, rows) => `<div class="tablewrap"><table><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td class="empty" colspan="${cols.length}">Nothing to show</td></tr>`}</tbody></table></div>`;
  const btn = (label, act, arg = '', cls = '') => `<button class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
  const toggle = (on, act, arg, label) => `<button class="switch" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-act="${act}" data-arg="${esc(arg)}"></button>`;

  const PATHS = {
    home:'M3 11l9-7 9 7M5 10v10h14V10',users:'M16 20v-2a4 4 0 00-8 0v2M12 11a3 3 0 100-6 3 3 0 000 6M21 20v-1a3 3 0 00-3-3M3 20v-1a3 3 0 013-3',
    target:'M12 21a9 9 0 100-18 9 9 0 000 18M12 16a4 4 0 100-8 4 4 0 000 8M12 12h.01',door:'M14 4h5v16h-5M10 8l4 4-4 4M14 12H3',
    clock:'M12 21a9 9 0 100-18 9 9 0 000 18M12 7v5l3 2',calendar:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',wallet:'M4 7h15v12H4zM4 7l11-3v3M16 13h.01',
    gift:'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C9 2 5 6 12 7c7-1 3-5 0 0',plane:'M3 13l18-8-6 16-3-6-9-2z',
    chart:'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',book:'M5 4h12a2 2 0 012 2v14H7a2 2 0 01-2-2zM5 18a2 2 0 012-2h12',
    ladder:'M6 3v18M18 3v18M6 8h12M6 13h12M6 18h12',heart:'M12 20S3 14 3 8.5A4.5 4.5 0 0112 6a4.5 4.5 0 019 2.500C21 14 12 20 12 20z',
    help:'M4 5h16v11H9l-5 4zM9 9h6M9 12h4',pie:'M12 3v9h9A9 9 0 1112 3M15 3a9 9 0 016 6h-6z',shield:'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
    search:'M11 18a7 7 0 100-14 7 7 0 000 14M20 20l-4-4',bell:'M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4',plus:'M12 5v14M5 12h14',moon:'M20 14.500A8 8 0 019.500 4 8 8 0 1020 14.500z',sun:'M12 16a4 4 0 100-8 4 4 0 000 8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19',
  };
  const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`;
  const LOGO = `<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" fill="#fff"/><path fill="#3d507b" d="M8 6h4.500v7h5V6H22v18h-4.500v-7.500h-5V24H8z"/></svg>`;

  /* ---------- charts (single axis, hover tooltip on every mark) ---------- */
  const COLORS = ['var(--s1)','var(--s2)','var(--s3)','var(--s4)'];
  const legend = names => `<div class="legend">${names.map((n,i) => `<span><i style="background:${COLORS[i]}"></i>${esc(n)}</span>`).join('')}</div>`;
  function bars(data, fmt = v => v) {
    const W = 520, H = 210, max = Math.ceil(Math.max(...data.map(d => d[1]), 1) * 1.12 / 2) * 2, step = (W - 40) / data.length, bw = Math.min(34, step * .6);
    const grid = [0,.5,1].map(f => { const y = 180 - f * 170; return `<line class="grid-l" x1="36" x2="${W}" y1="${y}" y2="${y}"/><text x="30" y="${y+4}" text-anchor="end">${Math.round(max*f)}</text>`; }).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${grid}${data.map(([l,v],i) => {
      const h = v / max * 170, x = 40 + i * step + (step - bw) / 2, r = Math.min(4, h);
      return `<path fill="var(--s1)" data-tip="${esc(l)}: ${esc(fmt(v))}" d="M${x} 180v${-(h-r)}q0 ${-r} ${r} ${-r}h${bw-2*r}q${r} 0 ${r} ${r}v${h-r}z"/><text x="${x+bw/2}" y="198" text-anchor="middle">${esc(l)}</text>`;
    }).join('')}</svg>`;
  }
  function lines(labels, series, unit = '') {
    const W = 520, H = 210, all = series.flatMap(s => s[1]), max = Math.ceil(Math.max(...all, 1) * 1.15 / 2) * 2;
    const x = i => 40 + i * (W - 55) / (labels.length - 1), y = v => 180 - v / max * 170;
    const grid = [0,.5,1].map(f => `<line class="grid-l" x1="36" x2="${W}" y1="${y(max*f)}" y2="${y(max*f)}"/><text x="30" y="${y(max*f)+4}" text-anchor="end">${Math.round(max*f)}</text>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${grid}${labels.map((l,i) => `<text x="${x(i)}" y="198" text-anchor="middle">${esc(l)}</text>`).join('')}${series.map(([n,vals],k) =>
      `<polyline fill="none" stroke="${COLORS[k]}" stroke-width="2" points="${vals.map((v,i) => x(i)+','+y(v)).join(' ')}"/>` +
      vals.map((v,i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4.500" fill="${COLORS[k]}" stroke="#fff" stroke-width="2" data-tip="${esc(n)}, ${esc(labels[i])}: ${v}${unit}"/>`).join('')
    ).join('')}</svg>` + (series.length > 1 ? legend(series.map(s => s[0])) : '');
  }
  const hbars = (data, fmt = v => v) => { const max = Math.max(...data.map(d => d[1]), 1); return data.map(([l,v]) => `<div class="row" data-tip="${esc(l)}: ${esc(fmt(v))}"><span style="width:110px">${esc(l)}</span><span class="grow">${bar(v / max * 100)}</span><b>${esc(fmt(v))}</b></div>`).join(''); };

  /* ---------- overlays and feedback ---------- */
  let overlay = null, lastFocus = null;
  function open(html, kind = 'modal', cls = '') {
    close(); lastFocus = document.activeElement;
    $('#layer').innerHTML = `<div class="overlay" data-overlay><div class="${kind} ${cls}" role="dialog" aria-modal="true">${cls ? '' : '<button class="x" data-act="close" aria-label="Close">×</button>'}${html}</div></div>`;
    overlay = $('#layer .overlay');
    ($('input,select,textarea', overlay) || $('button', overlay))?.focus();
  }
  function close() { if (!overlay) return; $('#layer').innerHTML = ''; overlay = null; lastFocus?.focus?.(); }
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#toasts').append(t);
    setTimeout(() => t.remove(), 3200);
  }
  /* A form in a modal: fields = [name, label, type|options] */
  function form(title, fields, submit, label = 'Submit') {
    open(`<h2>${title}</h2><form id="mform">${fields.map(([n,l,t,v]) => `<label class="f">${l}${
      Array.isArray(t) ? `<select name="${n}">${t.map(o => `<option>${esc(o)}</option>`).join('')}</select>`
      : t === 'textarea' ? `<textarea name="${n}" rows="3" required>${esc(v || '')}</textarea>`
      : `<input name="${n}" type="${t || 'text'}" value="${esc(v || '')}" ${t === 'number' ? 'min="1"' : ''} required>`}</label>`).join('')}
      <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">${label}</button></div></form>`);
    $('#mform').onsubmit = e => {
      e.preventDefault();
      const err = submit(Object.fromEntries(new FormData(e.target)));
      if (typeof err === 'string') return toast(err);
      close(); save(); refresh();
    };
  }

  /* ---------- routing and rendering ---------- */
  const modules = [], actions = {}, inputs = {}, hooks = [];
  const ui = {tab:{}, q:'', dept:'All'};
  const register = m => modules.push(m);
  const route = () => location.hash.slice(2).split('/');
  const current = () => modules.find(m => m.id === route()[0]) || modules[0];

  const dark = () => document.documentElement.dataset.theme === 'dark';
  const setTheme = t => { document.documentElement.dataset.theme = t; chrome(); };
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  systemTheme.addEventListener?.('change', e => { if (!localStorage.getItem('huptle-theme')) setTheme(e.matches ? 'dark' : 'light'); });
  function chrome() {
    const me = person(S.me);
    $('#topbar').innerHTML = `<a class="logo" href="#/home" aria-label="Huptle home">${LOGO}<span>uptle</span></a><span class="spacer"></span>${window.HX.topExtra?.() || ''}
      <button class="searchbtn" data-act="palette" aria-label="Search">${icon('search')}<kbd>⌘K</kbd></button>
      <button class="iconbtn" data-act="theme" aria-label="${dark() ? 'Switch to light mode' : 'Switch to dark mode'}" title="${dark() ? 'Light mode' : 'Dark mode'}">${icon(dark() ? 'sun' : 'moon')}</button>
      <button class="iconbtn" data-act="notifs" aria-label="Notifications">${icon('bell')}${S.notifications.length ? `<span class="dot">${S.notifications.length}</span>` : ''}</button>
      <button class="avbtn" data-act="account" aria-haspopup="menu" aria-expanded="false" aria-label="Account menu">${av(me.name)}</button>`;
  }
  function refresh(animate) {
    const m = current(), i = m.tabs[ui.tab[m.id]] ? +ui.tab[m.id] : 0, v = $('#view'), y = window.scrollY;
    chrome();
    v.className = animate ? 'enter' : '';
    const page = route()[1] && m.sub?.(route()[1]);   /* a single feature screen: #/module/feature */
    if (page) {
      v.innerHTML = `<div class="head"><div><span class="eyebrow">${m.group} / ${m.title}</span><h1 class="fx-title">${page.title}</h1><p>${page.desc}</p></div><div class="actions">${page.actions || ''}</div></div><div>${page.body}</div>`;
      window.scrollTo(0, animate ? 0 : y);
      return hooks.forEach(h => h(!!animate, v, m.id + ':' + route()[1]));
    }
    v.innerHTML = `<div class="head"><div><span class="eyebrow">${m.group} / ${m.title}</span><h1>${m.headline?.[0] || m.title}<br><span>${m.headline?.[1] || ''}</span></h1><p>${m.desc}</p></div><div class="actions">${m.actions?.() || ''}</div></div>
      ${m.tabs.length > 1 ? `<div class="tabs" role="tablist">${m.tabs.map((t,k) => `<button role="tab" aria-selected="${k===i}" class="${k===i?'on':''}" data-act="tab" data-arg="${k}">${t[0]}</button>`).join('')}</div>` : ''}
      <div>${m.tabs[i][1]()}</div>`;
    window.scrollTo(0, animate ? 0 : y);
    m.after?.();
    hooks.forEach(h => h(!!animate, v, m.id + ':' + i));
  }

  /* ---------- global search ---------- */
  function searchItems() {
    return [
      ...modules.filter(m => window.HX.canSeeModule?.(m) !== false).flatMap(m => [[m.title, 'Module', () => go(m.id)], ...(m.tabs.length > 1 ? m.tabs.map((t,i) => [`${m.title}: ${t[0]}`, 'Screen', () => go(m.id, i)]) : [])]), /* NUI-47 */
      ...(S.staff || S.people).map(p => [p.name, p.role, () => actions.profile(p.id)]), /* NUI-2: search live employees */
      ...(window.HX.searchExtra?.() || []),
      ['Switch light or dark mode','Action',() => actions.theme()],
      ['Apply for leave','Action',() => actions['leave-new']()], ['Claim an expense','Action',() => actions['claim-new']()], ['Raise an HR ticket','Action',() => actions['ticket-new']()],
    ];
  }
  function palette() {
    open(`<input id="pq" placeholder="Type to search…" aria-label="Search" autocomplete="off"><div id="pr"></div>`, 'modal', 'palette');
    const all = searchItems(); let hits = [], sel = 0;
    const draw = () => { $('#pr').innerHTML = hits.map((h,i) => `<button class="res ${i===sel?'sel':''}" data-i="${i}">${esc(h[0])}<small>${esc(h[1])}</small></button>`).join('') || '<div class="empty">No matches</div>'; };
    const run = i => { const h = hits[i]; if (h) { close(); h[2](); } };
    const filter = q => { hits = all.filter(h => (h[0]+' '+h[1]).toLowerCase().includes(q.toLowerCase())).slice(0,8); sel = 0; draw(); };
    $('#pq').oninput = e => filter(e.target.value);
    $('#pq').onkeydown = e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % (hits.length || 1); draw(); }
      if (e.key === 'Enter') run(sel);
    };
    $('#pr').onclick = e => { const b = e.target.closest('[data-i]'); if (b) run(+b.dataset.i); };
    filter('');
  }
  function go(id, tab) {
    if (tab !== undefined) ui.tab[id] = tab;
    if (location.hash === '#/' + id) refresh(true); else location.hash = '#/' + id;
  }

  Object.assign(actions, {
    close, palette,
    theme: () => { const t = dark() ? 'light' : 'dark'; try { localStorage.setItem('huptle-theme', t); } catch (e) {} setTheme(t); $('[data-act=theme]').focus(); },
    tab: k => { ui.tab[current().id] = +k; refresh(true); },
    go: a => { const [id,t] = a.split(':'); go(id, t === undefined ? undefined : +t); },
    notifs: () => open(`<h2>Notifications</h2>${S.notifications.map(n => `<div class="row">${esc(n)}</div>`).join('') || '<div class="empty">You are all caught up</div>'}<div class="foot">${btn('Mark all read','notifs-clear','','pri')}</div>`, 'drawer'),
    'notifs-clear': () => { S.notifications = []; close(); save(); refresh(); },
  });

  function start() {
    document.addEventListener('click', e => {
      if (e.target.hasAttribute('data-overlay')) return close();
      const el = e.target.closest('[data-act]'); if (!el) return;
      actions[el.dataset.act]?.(el.dataset.arg, el);
    });
    const onInput = e => { const el = e.target.closest('[data-in]'); if (el) inputs[el.dataset.in]?.(el.value, el, e.type); };
    document.addEventListener('input', onInput);
    document.addEventListener('change', onInput);
    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); }
      if (e.key === 'Escape') { close(); }
      if (e.key === 'Enter' && e.target.matches('tr[data-act]')) e.target.click();
    });
    /* drag and drop: draggable [data-drag=id] onto [data-drop=zone] with data-kind */
    let drag = null;
    document.addEventListener('dragstart', e => { const el = e.target.closest?.('[data-drag]'); if (!el) return; drag = el; el.classList.add('drag'); e.dataTransfer.setData('text', el.dataset.drag); });
    document.addEventListener('dragend', () => { drag?.classList.remove('drag'); drag = null; });
    document.addEventListener('dragover', e => { const z = e.target.closest?.('[data-drop]'); if (z && drag && z.dataset.kind === drag.dataset.kind) { e.preventDefault(); z.classList.add('over'); } });
    document.addEventListener('dragleave', e => { const z = e.target.closest?.('[data-drop]'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
    document.addEventListener('drop', e => { const z = e.target.closest?.('[data-drop]'); if (!z || !drag) return; e.preventDefault(); actions['drop-' + z.dataset.kind](drag.dataset.drag, z.dataset.drop); });
    const tip = $('#tip');
    document.addEventListener('mousemove', e => {
      const el = e.target.closest?.('[data-tip]');
      tip.classList.toggle('on', !!el);
      if (el) { tip.textContent = el.dataset.tip; tip.style.left = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = (e.clientY - 34) + 'px'; }
    });
    window.addEventListener('hashchange', () => { close(); tip.classList.remove('on'); refresh(true); });
    refresh(true);
  }

  return {S, ui, $, esc, money, person, av, who, pill, bar, stat, card, table, btn, toggle, icon, bars, lines, hbars,
    open, close, toast, form, register, actions, inputs, hooks, modules, refresh, save, go, start,
    done(msg) { save(); refresh(); if (msg) toast(msg); }};
})();
