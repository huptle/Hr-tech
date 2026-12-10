/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* Interaction layer: motion, undo, sortable tables, quick actions. */
(() => {
const {S,$,esc,actions:A,hooks,save,refresh} = HX;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- numbers count up when a screen opens ---------- */
function countUp(el) {
  const final = el.textContent, m = final.match(/^(\D*?)([\d,]+(?:\.\d+)?)(.*)$/);
  if (!m) return;
  const to = parseFloat(m[2].replace(/,/g,'')), dp = (m[2].split('.')[1] || '').length;
  const locale = S.currency === '₹' ? 'en-IN' : 'en-US', t0 = performance.now(), ms = 700;
  const frame = now => {
    const p = Math.min(1, (now - t0) / ms);
    if (!el.isConnected || p === 1) return void (el.textContent = final);
    el.textContent = m[1] + (to * (1 - Math.pow(1 - p, 3))).toLocaleString(locale, {minimumFractionDigits:dp, maximumFractionDigits:dp}) + m[3];
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  setTimeout(() => el.textContent = final, ms + 100); /* in case frames are paused */
}

/* ---------- sortable tables ---------- */
const sorts = {};
const cellValue = td => {
  const t = (td.querySelector('.who b') || td).textContent.trim();
  if (/^\d{4}-\d\d-\d\d/.test(t)) return t;
  const n = t.replace(/^(₹|AED|SAR|\$)\s*/,'').replace(/,/g,'');
  return /^-?\d+(\.\d+)?\s*(%|h)?$/.test(n) ? parseFloat(n) : t;
};
function applySort(table, col, dir) {
  const body = table.tBodies[0];
  table.closest('.enter')?.classList.remove('enter'); /* moving rows would replay their entry animation */
  [...body.rows].filter(r => r.cells.length > col)
    .sort((a,b) => { const x = cellValue(a.cells[col]), y = cellValue(b.cells[col]); return dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))); })
    .forEach(r => body.append(r));
  [...table.tHead.rows[0].cells].forEach((th,i) => i === col ? th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending') : th.removeAttribute('aria-sort'));
}
let screen = '';
function makeSortable(root) {
  root.querySelectorAll('table:not(.roster):not(.matrix)').forEach((table,n) => {
    const key = screen + ':' + n;
    [...(table.tHead?.rows[0].cells || [])].forEach((th,col) => {
      if (!th.textContent.trim() || th.classList.contains('sortable')) return;
      th.classList.add('sortable'); th.tabIndex = 0;
      th.onclick = () => { const dir = sorts[key]?.col === col ? -sorts[key].dir : 1; sorts[key] = {col,dir}; applySort(table,col,dir); };
      th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); th.onclick(); } };
    });
    if (sorts[key]) applySort(table, sorts[key].col, sorts[key].dir);
  });
}

/* ---------- sliding tab underline ---------- */
let ink = null;
function slideTabs(root) {
  const tabs = root.querySelector('.tabs'); if (!tabs) return void (ink = null);
  const on = tabs.querySelector('.on'), line = document.createElement('span');
  line.className = 'ink'; tabs.append(line);
  const place = p => { line.style.left = p.left + 'px'; line.style.width = p.width + 'px'; };
  const next = {screen: screen.split(':')[0], left: on.offsetLeft, width: on.offsetWidth};
  place(ink && ink.screen === next.screen ? ink : next);
  line.offsetWidth; /* commit the start position so the move animates */
  place(next); ink = next;
}

hooks.push((animate, view, key) => {
  screen = key;
  makeSortable(view); slideTabs(view);
  view.querySelectorAll('.chart polyline').forEach(p => p.setAttribute('pathLength','1'));
  if (animate && !still) view.querySelectorAll('.stat .v').forEach(countUp);
});
/* the directory table is redrawn while typing */
document.addEventListener('input', e => { if (e.target.matches('[data-in^=emp-]')) makeSortable($('#view')); });

/* ---------- pointer feedback ---------- */
document.addEventListener('pointerdown', e => {
  if (still || !e.target.closest('.btn,.chip,.shift,.lvl,.moods button')) return;
  const r = document.createElement('span'); r.className = 'ripple';
  r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
  document.body.append(r); setTimeout(() => r.remove(), 500);
});
document.addEventListener('pointermove', e => {
  const c = e.target.closest?.('.card.hover,.tile'); if (!c) return;
  const b = c.getBoundingClientRect();
  c.style.setProperty('--mx', e.clientX - b.left + 'px'); c.style.setProperty('--my', e.clientY - b.top + 'px');
});

/* ---------- undo for decisions ---------- */
const UNDO = {'leave-set':['leaves','leaveBal'], 'claim-set':['claims'], 'trip-ok':['trips'], 'req-approve':['reqs'], filing:['filings'], 'drop-cand':['candidates'], 'drop-ticket':['tickets']};
function offerUndo(msg, snapshot) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div'); t.className = 'toast undo';
  t.innerHTML = `<span>${esc(msg)}</span><button>Undo</button>`;
  t.querySelector('button').onclick = () => { Object.assign(S, snapshot); save(); refresh(); t.remove(); HX.toast('Change undone'); };
  $('#toasts').append(t); setTimeout(() => t.remove(), 6000);
}
for (const [name, keys] of Object.entries(UNDO)) {
  const original = A[name];
  A[name] = (...args) => {
    const snapshot = Object.fromEntries(keys.map(k => [k, structuredClone(S[k])]));
    original(...args);
    if (keys.some(k => JSON.stringify(S[k]) !== JSON.stringify(snapshot[k])))
      offerUndo([...document.querySelectorAll('.toast span, .toast:not(.undo)')].pop()?.textContent || 'Saved', snapshot);
  };
}

})();
