/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* One screen for every feature in the product list. The definitions live in features-1.js and
   features-2.js; this file draws them. Data is sample data kept in the browser. To connect a
   backend, replace rowsOf() and put() with API calls: every screen reads and writes through them. */
(() => {
const {S,$,esc,pill,bar,card,btn,toggle,open,close,toast,form,save,refresh,go,modules,actions:A,inputs:I} = HX;
const FX = HX.fx = {};                         /* moduleId -> list of feature definitions */
const slug = n => n.toLowerCase().replace(/\(.*?\)/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const split = s => s ? s.split(';') : [];
S.fx ||= {};

/* ---------- definition helpers used by features-1.js / features-2.js ---------- */
HX.def = {
  L: (name, desc, cols, rows, flow, add, o) => ({name, desc, kind:'list', cols:cols.split('|'), rows:split(rows).map(r => r.split('|')), flow:flow ? flow.split(',') : null, add, ...o}),
  B: (name, desc, stages, rows, add, o) => ({name, desc, kind:'board', stages:stages.split(','), rows:split(rows).map(r => r.split('|')), add, ...o}),
  T: (name, desc, toggles, picks, o) => ({name, desc, kind:'settings', toggles:split(toggles).map(t => t.split(':')), picks:split(picks).map(p => { const [k,v] = p.split('='); return [k, v.split('/')]; }), ...o}),
  D: (name, desc, kpis, charts, o) => ({name, desc, kind:'dash', kpis:split(kpis).map(k => k.split('|')), charts, ...o}),
  C: (name, desc, groups, o) => ({name, desc, kind:'check', groups:groups.map(g => { const [t,items] = g.split('='); return [t, items.split(';')]; }), ...o}),
  G: (name, desc, label, placeholder, options, run, o) => ({name, desc, kind:'assist', label, placeholder, options:options.split(','), run, ...o}),
  X: (name, desc, to) => ({name, desc, kind:'link', to}),
  K: (name, desc, render, o) => ({name, desc, kind:'custom', render, ...o}),
};
HX.features = (id, list) => { FX[id] = list.map(f => ({...f, slug:slug(f.name), mod:id})); };

/* ---------- access ---------- */
const MODULE_PERM = {platform:'admin', analytics:'view', talent:'view', transitions:'view', payroll:'payroll', comp:'salary'};
const allowed = f => { const p = f.p ?? MODULE_PERM[f.mod]; return !p || HX.can(p); };
const canAdd = f => f.self || HX.can('edit');
const canDecide = () => HX.can('approve') || HX.can('edit');

/* ---------- data ---------- */
const key = f => f.mod + '/' + f.slug;
const rowsOf = f => S.fx[key(f)]?.rows ?? f.rows.map(r => [...r]);
const stateOf = f => S.fx[key(f)] ||= {};
const put = (f, patch, what) => { Object.assign(stateOf(f), patch); if (what) HX.log?.(`${f.name}: ${what}`); save(); };
const find = () => { const [m,s] = location.hash.slice(2).split('/'); return FX[m]?.find(f => f.slug === s); };

const tone = t => /reject|expired|overdue|fail|breach|high|flag|missing|blocked|at risk/i.test(t) ? 'bad'
  : /pending|open|draft|review|due|expiring|scheduled|waiting|progress|new|medium|partial|requested/i.test(t) ? 'warn'
  : /approv|done|complete|active|valid|paid|issued|verified|resolved|signed|connected|published|closed|passed|on track|sent|ok|filed|enrolled|booked/i.test(t) ? 'good' : '';

/* ---------- register (table) screens ---------- */
let q = '', status = 'All', shownKey = '';
/* Staff without edit or approve rights only see records that name them (or that they filed). */
const PERSONAL = /^(Employee|Traveller|Card holder|About|Mentee|Reviewer|With)$/;
const staff = () => !HX.can('edit') && !HX.can('approve');
const me = () => HX.person(S.me).name;
const visible = f => { const rows = rowsOf(f).map((r,i) => [r,i]);
  if (!staff()) return rows;
  if (f.ask) return rows.filter(([r]) => S.fx[key(f)]?.mine?.includes(r[0]));
  return f.cols.some(c => PERSONAL.test(c) && c !== 'With') ? rows.filter(([r]) => r.includes(me())) : rows;
};
const listBody = f => {
  const rows = visible(f).filter(([r]) => (status === 'All' || r.at(-1) === status) && r.join(' ').toLowerCase().includes(q.toLowerCase()));
  return `<div class="tablewrap"><table><thead><tr>${f.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(([r,i]) =>
    `<tr tabindex="0" data-act="fx-row" data-arg="${i}">${r.map((v,c) => `<td>${f.flow && c === r.length - 1 ? pill(v, tone(v)) : c === 0 ? `<b>${esc(v)}</b>` : esc(v)}</td>`).join('')}</tr>`).join('')
    || `<tr><td class="empty" colspan="${f.cols.length}">Nothing matches. Clear the search or add a record.</td></tr>`}</tbody></table></div>`;
};
function list(f) {
  const all = visible(f).map(([r]) => r);
  const stats = f.flow ? `<div class="grid g4">${[['Total', all.length], ...f.flow.slice(0,3).map(s => [s, all.filter(r => r.at(-1) === s).length])]
    .map(([k,v]) => `<div class="card stat"><div class="k">${esc(k)}</div><div class="v">${v}</div></div>`).join('')}</div>` : '';
  return `${stats}<div class="toolbar"><input type="search" data-in="fx-q" value="${esc(q)}" placeholder="Search ${esc(f.name.toLowerCase())}" aria-label="Search">
    ${f.flow ? ['All',...f.flow].map(s => `<button class="chip ${s===status?'on':''}" data-act="fx-status" data-arg="${esc(s)}">${esc(s)}</button>`).join('') : ''}</div>
    ${card(esc(f.name), `<div id="fx-body">${listBody(f)}</div>`, 'Select a row for details')}`;
}
A['fx-status'] = s => { status = s; refresh(); };
I['fx-q'] = v => { q = v; const f = find(); if (f) $('#fx-body').innerHTML = listBody(f); };
A['fx-row'] = i => {
  const f = find(), r = rowsOf(f)[i];
  open(`<h2>${esc(r[0])}</h2><p class="muted">${esc(f.name)}</p>${f.cols.slice(1).map((c,k) => `<div class="row"><span class="grow">${esc(c)}</span><b>${f.flow && k === f.cols.length - 2 ? pill(r[k+1], tone(r[k+1])) : esc(r[k+1])}</b></div>`).join('')}
    <div class="foot">${f.flow && canDecide() ? f.flow.filter(s => s !== r.at(-1)).map(s => btn('Mark ' + esc(s.toLowerCase()), 'fx-set', `${i}~${s}`, 'sm')).join('') : ''}</div>`, 'drawer');
};
A['fx-set'] = a => {
  if (!canDecide()) return toast('Your role cannot change this record');
  const [i,s] = a.split('~'), f = find(), rows = rowsOf(f);
  rows[i][rows[i].length - 1] = s; put(f, {rows}, `${rows[i][0]} marked ${s.toLowerCase()}`); close(); refresh(); toast(`${rows[i][0]}: ${s}`);
};
A['fx-add'] = () => {
  const f = find(); if (!canAdd(f)) return toast('Your role cannot add records here');
  if (f.ask) return report(f);
  const labels = f.kind === 'board' ? ['Title','Details'] : f.flow ? f.cols.slice(0,-1) : f.cols;
  form(f.add, labels.map((l,i) => ['v' + i, l, /file|upload|attachment/i.test(l) ? 'file' : /\bdate\b/i.test(l) ? 'date' : 'text', staff() && PERSONAL.test(l) && l !== 'With' ? me() : '']), v => {
    const values = labels.map((l,i) => staff() && PERSONAL.test(l) && l !== 'With' ? me() : v['v' + i]?.name ?? v['v' + i]);
    const row = f.kind === 'board' ? [...values, '0'] : f.flow ? [...values, f.flow[0]] : values;
    put(f, {rows:[row, ...rowsOf(f)]}, `added ${row[0]}`); toast('Added');
  }, 'Save');
};

/* confidential reports: ask only what the reporter knows; anonymous ones never reach the audit log */
function report(f) {
  form(f.add, f.ask.fields, v => {
    const rows = rowsOf(f), ref = `${f.ask.prefix}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
    const today = new Date().toLocaleDateString('en-GB', {day:'2-digit', month:'short'});
    const s = stateOf(f);
    put(f, {rows:[f.ask.row(ref, today, v), ...rows], mine:[...(s.mine || []), ref], text:{...s.text, [ref]:v.what}}, f.ask.anonymous ? null : `report ${ref} filed`);
    toast(`Submitted. Your reference is ${ref}`);
  }, 'Submit');
}

/* ---------- board screens ---------- */
const board = f => { const rows = rowsOf(f);
  return `<p class="muted" style="margin-bottom:12px">Drag a card to move it, or open it and choose a stage.</p><div class="kanban">${f.stages.map((s,n) => { const here = rows.map((r,i) => [r,i]).filter(([r]) => +r[2] === n);
    return `<div class="col" data-drop="${n}" data-kind="fx"><h4>${esc(s)}<span class="pill">${here.length}</span></h4>${here.map(([r,i]) => `<button class="tile" draggable="true" data-drag="${i}" data-kind="fx" data-act="fx-card" data-arg="${i}"><b>${esc(r[0])}</b><small>${esc(r[1])}</small></button>`).join('')}</div>`; }).join('')}</div>`; };
A['drop-fx'] = (i, n) => {
  if (!canDecide()) return toast('Your role cannot move cards here');
  const f = find(), rows = rowsOf(f); rows[i][2] = String(n); put(f, {rows}, `${rows[i][0]} moved to ${f.stages[n]}`); close(); refresh();
};
A['fx-card'] = i => { const f = find(), r = rowsOf(f)[i];
  open(`<h2>${esc(r[0])}</h2><p class="muted">${esc(r[1])}</p><div class="row"><span class="grow">Stage</span>${pill(f.stages[+r[2]])}</div><div class="foot">${canDecide() ? f.stages.map((s,n) => n === +r[2] ? '' : btn('Move to ' + esc(s), 'fx-move', `${i}~${n}`, 'sm')).join('') : ''}</div>`, 'drawer'); };
A['fx-move'] = a => A['drop-fx'](...a.split('~'));

/* ---------- settings screens ---------- */
const settings = f => { const s = S.fx[key(f)] || {}, edit = HX.can('edit') || f.self;
  return `<div class="grid g2">${f.toggles.length ? card('Rules and options', f.toggles.map(([label,on],i) => `<div class="row"><span class="grow">${esc(label)}</span>${toggle(s.t?.[i] ?? +on, 'fx-toggle', i, label)}</div>`).join('')) : ''}
    ${f.picks.length ? card('Configuration', f.picks.map(([label,opts],i) => `<label class="f">${esc(label)}<select data-in="fx-pick" data-i="${i}" ${edit?'':'disabled'}>${opts.map(o => `<option ${(s.p?.[i] ?? opts[0]) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`).join(''), 'Saved as you change') : ''}</div>`; };
A['fx-toggle'] = i => { const f = find(); if (!HX.can('edit') && !f.self) return toast('Your role cannot change settings');
  const t = {...stateOf(f).t}; t[i] = (t[i] ?? +f.toggles[i][1]) ? 0 : 1; put(f, {t}, `${f.toggles[i][0]} turned ${t[i] ? 'on' : 'off'}`); refresh(); };
I['fx-pick'] = (v, el, type) => { if (type !== 'change') return; const f = find(); put(f, {p:{...stateOf(f).p, [el.dataset.i]:v}}, `${f.picks[el.dataset.i][0]} set to ${v}`); toast('Saved'); };

/* ---------- dashboards ---------- */
const pairs = s => s.split(',').map(x => { const [l,v] = x.split(':'); return [l, +v]; });
const chart = ([type, title, a, b]) => card(esc(title),
  type === 'bars' ? HX.bars(pairs(a)) : type === 'hbars' ? HX.hbars(pairs(a), v => v + (b || '')) :
  type === 'line' ? HX.lines(a.split(','), b.split(';').map(s => { const [n,v] = s.split(':'); return [n, v.split(',').map(Number)]; })) :
  `<div class="tablewrap"><table><thead><tr>${a.split('|').map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${b.split(';').map(r => `<tr>${r.split('|').map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
const dash = f => `<div class="grid g4">${f.kpis.map(([k,v,d]) => `<div class="card stat"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="d">${esc(d || '')}</div></div>`).join('')}</div>
  <div class="grid g2">${f.charts.map(chart).join('')}</div>`;

/* ---------- checklists ---------- */
const check = f => { const done = S.fx[key(f)]?.done || {};
  return `<div class="grid g2">${f.groups.map(([title,items],g) => { const n = items.filter((_,i) => done[g + '.' + i]).length;
    return card(esc(title), bar(n / items.length * 100) + items.map((t,i) => `<label class="row"><input type="checkbox" ${done[g+'.'+i] ? 'checked' : ''} data-act="fx-tick" data-arg="${g}.${i}"><span class="grow ${done[g+'.'+i] ? 'done' : ''}">${esc(t)}</span></label>`).join(''), `${n} of ${items.length}`); }).join('')}</div>`; };
A['fx-tick'] = k => { const f = find(); if (!HX.can('edit') && !f.self) { refresh(); return toast('Your role cannot update this checklist'); }
  const done = {...stateOf(f).done}; done[k] = !done[k]; put(f, {done}); refresh(); };

/* ---------- assistant screens (templated drafts until a model is connected) ---------- */
let input = '', choice = '', output = '';
const assist = f => `<div class="grid g2">${card(esc(f.label), `<label class="f">Input<textarea rows="5" data-in="fx-input" placeholder="${esc(f.placeholder)}">${esc(input)}</textarea></label>
    <label class="f">Style<select data-in="fx-choice">${f.options.map(o => `<option ${o===choice?'selected':''}>${esc(o)}</option>`).join('')}</select></label><div class="foot">${btn('Generate','fx-run','','pri')}</div>`)}
  ${card('Result', output ? `<pre class="fx-out">${esc(output)}</pre><div class="foot">${btn('Copy','fx-copy','','sm')}</div>` : '<div class="empty">Your draft appears here.</div>', 'Template demo, no AI model connected')}</div>`;
I['fx-input'] = v => { input = v; }; I['fx-choice'] = v => { choice = v; };
A['fx-run'] = () => { const f = find(); if (!input.trim()) return toast('Type something first'); output = f.run(input.trim(), choice || f.options[0]); HX.log?.(`${f.name}: draft generated`); refresh(); };
A['fx-copy'] = () => { navigator.clipboard?.writeText(output).then(() => toast('Copied'), () => toast('Copy is blocked in this browser')); };

/* ---------- page and module catalogue ---------- */
const DRAW = {list, board, settings, dash, check, assist, custom:f => f.render(f)};
const KIND = {list:'Register', board:'Board', settings:'Settings', dash:'Analytics', check:'Checklist', assist:'Assistant', custom:'Workspace', link:'Core screen'};
function page(f) {
  if (shownKey !== key(f)) { shownKey = key(f); q = ''; status = 'All'; input = ''; choice = ''; output = ''; }
  const ok = allowed(f);
  return { title:esc(f.name), desc:esc(f.desc),
    actions: btn('← All features','fx-back', f.mod) + (ok && f.add && canAdd(f) ? btn('+ ' + esc(f.add),'fx-add','','pri') : ''),
    body: ok ? DRAW[f.kind](f) : card('Access restricted', `<p class="muted">The <b>${esc(S.viewRole)}</b> role cannot open this screen.</p>`) };
}
const href = f => f.kind === 'link' ? ['go', f.to] : ['fx-open', key(f)];
const catalogue = id => `<div class="fgrid">${FX[id].map(f => { const [act,arg] = href(f);
  return `<button class="fcard" data-act="${act}" data-arg="${arg}"><span class="pill">${KIND[f.kind]}</span><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></button>`; }).join('')}</div>`;
A['fx-open'] = k => { location.hash = '#/' + k; };
A['fx-back'] = id => { go(id, modules.find(m => m.id === id).catalogueTab); };

/* called once the definitions are loaded */
HX.mountFeatures = () => {
  modules.forEach(m => {
    if (!FX[m.id]) return;
    m.catalogueTab = m.tabs.length;
    m.tabs.push([`All features (${FX[m.id].length})`, () => catalogue(m.id)]);
    m.sub = s => { const f = FX[m.id].find(x => x.slug === s); return f && page(f); };
  });
  HX.searchExtra = () => Object.values(FX).flat().map(f => [f.name, 'Feature · ' + modules.find(m => m.id === f.mod).title,
    () => f.kind === 'link' ? A.go(f.to) : A['fx-open'](key(f))]);
};
})();
