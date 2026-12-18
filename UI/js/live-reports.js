/* NUI-21: reports on live Frappe HR data.
   - People analytics > Standard report library: headcount, joiners and leavers, leave balance and leave taken,
     attendance, payroll register and expense claims for any period; view on screen or download as CSV
   - People analytics > Custom report builder: save a report narrowed to chosen columns and one filter
   Saved reports are kept with the development records (kind "report"). Loaded after live-develop.js. */
(() => {
const {S,$,esc,pill,card,table,btn,open,close,toast,refresh,actions:A} = HX;
const api = () => window.HuptleAPI;
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => today().slice(0, 8) + '01';
const period = { from: monthStart(), to: today() };
let shown = null; /* the last report run: { title, columns, rows } */

async function loadReports() {
  try { S.rep = (await api().get('/api/v1/reports')).reports; S.repError = null; }
  catch (e) { S.rep = []; S.repError = e.message; }
  for (const [slug, render] of [['standard-report-library', () => library()], ['custom-report-builder', () => builder()]]) {
    const f = HX.fx && HX.fx.analytics && HX.fx.analytics.find(x => x.slug === slug);
    if (f) { f.kind = 'custom'; f.add = null; f.render = render; }
  }
}
api().register(loadReports);
['analytics:standard-report-library', 'analytics:custom-report-builder'].forEach(k => api().LIVE.add(k));
const errorCard = () => S.repError ? card('Not available', `<p class="muted">Could not load: ${esc(S.repError)}</p>`) : '';

/* CSV with quoting; cells that start like a formula are prefixed so spreadsheets do not run them */
const cell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const download = (name, columns, rows) => {
  const csv = [columns.map(c => cell(c[1])).join(','), ...rows.map(r => columns.map(c => cell(r[c[0]])).join(','))].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const fetchReport = id => api().get(`/api/v1/reports?id=${encodeURIComponent(id)}&from=${period.from}&to=${period.to}`);
const periodBar = () => `<div class="toolbar"><label>From <input type="date" data-in="rep-from" value="${period.from}"></label><label>To <input type="date" data-in="rep-to" value="${period.to}"></label>
  ${['This month', 'Last month', 'This year'].map(p => `<button class="chip" data-act="rep-period" data-arg="${p}">${p}</button>`).join('')}</div>`;
HX.inputs['rep-from'] = v => { period.from = v; };
HX.inputs['rep-to'] = v => { period.to = v; };
A['rep-period'] = p => {
  const d = new Date(), y = d.getFullYear(), m = d.getMonth(), iso = x => new Date(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())).toISOString().slice(0, 10);
  if (p === 'This month') { period.from = monthStart(); period.to = today(); }
  if (p === 'Last month') { period.from = iso(new Date(y, m - 1, 1)); period.to = iso(new Date(y, m, 0)); }
  if (p === 'This year') { period.from = `${y}-01-01`; period.to = today(); }
  refresh();
};
const result = where => !shown || shown.where !== where ? '' : card(esc(shown.title), shown.rows.length
  ? table(shown.columns.map(c => c[1]), shown.rows.slice(0, 300).map(r => `<tr>${shown.columns.map(c => `<td>${esc(r[c[0]] ?? '')}</td>`).join('')}</tr>`)) + (shown.rows.length > 300 ? `<p class="muted">Showing 300 of ${shown.rows.length} rows. Download for all of them.</p>` : '')
  : '<div class="empty">No rows for this period.</div>', `${shown.rows.length} rows · ${shown.from} to ${shown.to}`) ;
const runAndShow = async (title, id, shape = r => r, el, where = 'library') => {
  if (el) el.disabled = true;
  try { const r = shape(await fetchReport(id)); shown = { title, where, ...r }; refresh(); setTimeout(() => $('#rep-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }
  catch (e) { toast(e.message); } finally { if (el) el.disabled = false; }
};
const runAndDownload = async (title, id, shape = r => r) => { try { const r = shape(await fetchReport(id)); download(`${title} ${r.from} to ${r.to}`, r.columns, r.rows); toast(`Downloaded ${r.rows.length} rows`); } catch (e) { toast(e.message); } };

/* ---------- standard library ---------- */
const named = id => (S.rep.find(r => r.id === id) || {}).name || id;
A['rep-run'] = (id, el) => runAndShow(named(id), id, r => r, el);
A['rep-csv'] = id => runAndDownload(named(id), id);
const library = () => errorCard() || periodBar()
  + `<div class="grid g3">${S.rep.map(r => `<div class="card"><div class="toolbar">${pill(r.area)}${r.period ? '' : '<span class="muted">Today</span>'}</div><h3>${esc(r.name)}</h3><p class="muted">${esc(r.about)}</p>
    <div class="foot">${btn('View', 'rep-run', r.id, 'sm pri')}${btn('Download CSV', 'rep-csv', r.id, 'sm')}</div></div>`).join('')}</div>`
  + `<div id="rep-result">${result('library')}</div>`;

/* ---------- custom reports ---------- */
const saved = () => (S.dev && S.dev.report) || [];
const narrow = s => r => {
  const cols = r.columns.filter(c => s.fields.includes(c[0]));
  const val = String(s.filterValue || '').toLowerCase();
  const rows = s.filterField && val ? r.rows.filter(x => String(x[s.filterField] ?? '').toLowerCase().includes(val)) : r.rows;
  return { ...r, columns: cols.length ? cols : r.columns, rows };
};
const reloadSaved = async () => { try { S.dev = await api().get('/api/v1/develop'); } catch (e) { /* keep what we have */ } refresh(); };
A['crep-new'] = (id = '') => {
  if (S.repError) return toast(S.repError);
  const s = saved().find(x => x.id === id) || {}, ds = S.rep.find(r => r.id === s.dataset) || S.rep[0];
  const cols = d => d.columns.map(c => `<label style="display:inline-block;margin:0 12px 6px 0"><input type="checkbox" name="f:${esc(c[0])}" ${!s.fields || s.fields.includes(c[0]) ? 'checked' : ''}> ${esc(c[1])}</label>`).join('');
  open(`<h2>${s.id ? 'Edit report' : 'New report'}</h2><form id="crepform">
    <label class="f">Name<input name="name" required maxlength="200" value="${esc(s.name || '')}" placeholder="For example: Engineering leave this month"></label>
    <label class="f">Based on<select name="dataset" id="crep-ds">${S.rep.map(r => `<option value="${esc(r.id)}" ${r.id === ds.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
    <fieldset class="f"><legend>Columns</legend><div id="crep-cols">${cols(ds)}</div></fieldset>
    <div class="grid g2"><label class="f">Filter on<select name="filterField" id="crep-ff"><option value="">— No filter —</option>${ds.columns.map(c => `<option value="${esc(c[0])}" ${c[0] === s.filterField ? 'selected' : ''}>${esc(c[1])}</option>`).join('')}</select></label>
    <label class="f">Contains<input name="filterValue" maxlength="200" value="${esc(s.filterValue || '')}"></label></div>
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Save</button></div></form>`);
  $('#crep-ds').onchange = e => { const d = S.rep.find(r => r.id === e.target.value); s.fields = null; $('#crep-cols').innerHTML = cols(d); $('#crep-ff').innerHTML = '<option value="">— No filter —</option>' + d.columns.map(c => `<option value="${esc(c[0])}">${esc(c[1])}</option>`).join(''); };
  $('#crepform').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), b = e.target.querySelector('.btn.pri');
    const fields = [...f.keys()].filter(k => k.startsWith('f:')).map(k => k.slice(2));
    if (!fields.length) return toast('Choose at least one column.');
    b.disabled = true;
    try { await api().post('/api/v1/develop', { action: 'save', kind: 'report', id: s.id || '', data: { name: f.get('name'), dataset: f.get('dataset'), fields, filterField: f.get('filterField'), filterValue: f.get('filterValue') } }); close(); toast('Report saved'); await reloadSaved(); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
A['crep-run'] = (id, el) => { const s = saved().find(x => x.id === id); if (s) runAndShow(s.name, s.dataset, narrow(s), el, 'builder'); };
A['crep-csv'] = id => { const s = saved().find(x => x.id === id); if (s) runAndDownload(s.name, s.dataset, narrow(s)); };
A['crep-remove'] = async id => { if (!confirm('Remove this saved report?')) return; try { await api().post('/api/v1/develop', { action: 'remove', id }); toast('Removed'); } catch (e) { toast(e.message); } await reloadSaved(); };
const colLabel = (s, f) => { const d = S.rep.find(r => r.id === s.dataset); return d ? (d.columns.find(c => c[0] === f) || [f, f])[1] : f; };
const builder = () => {
  if (errorCard()) return errorCard();
  const list = saved(), colName = s => { const d = S.rep.find(r => r.id === s.dataset); return d ? s.fields.map(f => (d.columns.find(c => c[0] === f) || [f, f])[1]).join(', ') : s.fields.join(', '); };
  return `<div class="toolbar">${btn('+ New report', 'crep-new', '', 'pri')}</div>${periodBar()}`
    + card('Saved reports', list.length ? table(['Report', 'Based on', 'Columns', 'Filter', 'Owner', ''], list.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(named(s.dataset))}</td><td><small>${esc(colName(s))}</small></td><td>${s.filterField && s.filterValue ? esc(`${colLabel(s, s.filterField)} contains “${s.filterValue}”`) : '—'}</td><td>${esc(s.by)}</td>
      <td>${btn('View', 'crep-run', s.id, 'sm pri')}${btn('CSV', 'crep-csv', s.id, 'sm')}${s.mine ? btn('Edit', 'crep-new', s.id, 'sm') + btn('Remove', 'crep-remove', s.id, 'sm') : ''}</td></tr>`)) : '<div class="empty">No saved reports yet.</div>', '', 'mb')
    + `<div id="rep-result">${result('builder')}</div>`;
};
})();
