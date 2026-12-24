/* eslint-disable -- Filter bars for the busiest screens. Filters work on what is already on the page, so they survive approvals and drag-and-drop. */
(function () {
  const { hooks, esc, S } = HX;
  const state = {};                       // filter values, kept per screen while the page is open
  const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const cell = (row, i) => row.children[i];
  const nameOf = c => txt(c && (c.querySelector('b') || c));
  const subOf = c => txt(c && c.querySelector('small'));
  const pillOf = c => txt(c && c.querySelector('.pill'));
  /* NUI-60: a cell can carry its ISO dates in data-dates when it shows them as "31 Dec 2026" */
  const dates = c => ((c && c.dataset && c.dataset.dates) || txt(c)).match(/\d{4}-\d{2}-\d{2}/g) || [];
  const num = s => { const m = String(s).replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : NaN; };
  const hasBtn = (row, word) => [...row.querySelectorAll('button')].some(b => b.textContent.trim().startsWith(word));

  const SEARCH = { id: 'q', type: 'search', label: 'Search' };
  /* NUI-60: "All statuses", "All categories", "All priorities" (was "All statuss", "All category") */
  const plural = w => /(s|x|ch|sh)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
  const sel = (id, label, get, fixed) => ({ id, type: 'select', label, get, fixed });
  const range = (id, label, get) => ({ id, type: 'dates', label, get });

  const tableRows = v => [...v.querySelectorAll('.tablewrap tbody tr')].filter(r => r.children.length > 1);
  const tableMount = v => v.querySelector('.tablewrap');

  const CFG = {
    'leave:1': {
      rows: tableRows, mount: tableMount, noun: 'requests',
      fields: [SEARCH,
        sel('status', 'Status', r => hasBtn(r, 'Approve') ? 'Pending' : pillOf(cell(r, 5)), ['Pending', 'Approved', 'Rejected']),
        sel('type', 'Leave type', r => txt(cell(r, 1))),
        sel('emp', 'Employee', r => nameOf(cell(r, 0))),
        range('when', 'Leave dates', r => dates(cell(r, 2)))]
    },
    'expenses:0': {
      rows: tableRows, mount: tableMount, noun: 'claims',
      fields: [SEARCH,
        sel('status', 'Status', r => hasBtn(r, 'Approve') ? 'Pending' : hasBtn(r, 'Mark paid') ? 'Approved' : pillOf(cell(r, 4)), ['Pending', 'Approved', 'Rejected', 'Reimbursed']),
        sel('cat', 'Category', r => pillOf(cell(r, 1))),
        sel('emp', 'Employee', r => nameOf(cell(r, 0))),
        { id: 'min', type: 'number', label: 'Min amount', get: r => num(txt(cell(r, 3))), op: 'min' },
        { id: 'max', type: 'number', label: 'Max amount', get: r => num(txt(cell(r, 3))), op: 'max' }]
    },
    'service:1': {
      rows: v => [...v.querySelectorAll('.kanban .tile')], mount: v => v.querySelector('.kanban'), noun: 'tickets',
      after: v => v.querySelectorAll('.kanban .col').forEach(c => { const p = c.querySelector('h4 .pill'); if (p) p.textContent = [...c.querySelectorAll('.tile')].filter(t => !t.hidden).length; }),
      fields: [SEARCH,
        /* NUI-60: tickets from the HR backend have no priority, so the Priority filter matched nothing; removed */
        sel('cat', 'Category', r => txt(r.querySelector('small')).split('·')[1]?.trim() || '')]
    },
    'talent:2': {
      rows: tableRows, mount: tableMount, noun: 'candidates',
      fields: [SEARCH,
        sel('stage', 'Stage', r => pillOf(cell(r, 2))),
        sel('src', 'Source', r => txt(cell(r, 1))),
        { id: 'match', type: 'select', label: 'Match', fixed: ['60+', '70+', '80+', '90+'], get: r => num((cell(r, 3).querySelector('[data-tip]') || {}).dataset?.tip || ''), op: 'atleast', all: 'Any match' }]
    },
    'payroll:1': {
      rows: tableRows, mount: tableMount, noun: 'employees',
      fields: [SEARCH,
        sel('dept', 'Department', r => ((S.staff || []).concat(S.people || []).find(p => p.name === nameOf(cell(r, 0))) || {}).dept || '') /* NUI-60: live employees */]
    },
    'learning:1': {
      rows: tableRows, mount: tableMount, noun: 'certifications',
      fields: [SEARCH,
        sel('status', 'Status', r => { const t = txt(cell(r, 3)); return /Expired/.test(t) ? 'Expired' : /left/.test(t) ? 'Expiring soon' : 'Valid'; }, ['Valid', 'Expiring soon', 'Expired']),
        sel('emp', 'Employee', r => nameOf(cell(r, 0))),
        sel('cert', 'Certification', r => txt(cell(r, 1)))]
    },
    'time:1': {
      rows: v => [...v.querySelectorAll('table.roster tbody tr')], mount: tableMount, noun: 'people',
      fields: [SEARCH,
        sel('dept', 'Department', r => subOf(cell(r, 0))),
        { id: 'shift', type: 'select', label: 'Shift', get: r => [...r.querySelectorAll('button.shift')].map(b => b.textContent.trim()), op: 'has',
          options: v => [...v.querySelectorAll('.toolbar .pill[class*="sh-"]')].map(p => [p.textContent.trim(), txt(p.parentNode).replace(p.textContent.trim(), '').trim()]) }]
    },
    'platform:3': {
      rows: v => { const c = auditCard(v); return c ? [...c.querySelectorAll('.row')] : []; },
      mount: v => { const c = auditCard(v); return c && c.querySelector('.row'); }, noun: 'entries',
      fields: [SEARCH]
    }
  };
  function auditCard(v) { return [...v.querySelectorAll('.card')].find(c => /^\s*Audit log/.test(c.textContent)); }

  function matches(f, row, val, v) {
    if (val === '' || val == null) return true;
    if (f.type === 'search') return txt(row).toLowerCase().includes(String(val).toLowerCase());
    if (f.type === 'number') { const n = f.get(row); if (isNaN(n)) return true; return f.op === 'min' ? n >= +val : n <= +val; }
    if (f.type === 'dates') {
      const d = f.get(row); if (!d.length) return true;
      const a = d[0], b = d[d.length - 1];
      return (!val.from || b >= val.from) && (!val.to || a <= val.to);
    }
    const got = f.get(row);
    if (f.op === 'atleast') return got >= parseInt(val, 10);
    if (f.op === 'has') return got.includes(val);
    return got === val;
  }

  function build(v, key, cfg) {
    const rows = cfg.rows(v), mountAt = cfg.mount(v);
    if (!mountAt || !rows.length) return;
    const st = state[key] || (state[key] = {});
    const bar = document.createElement('div');
    bar.className = 'toolbar fbar'; bar.setAttribute('role', 'search');
    const opts = (f) => {
      if (f.options) return f.options(v).map(([c, n]) => [c, n ? `${c} · ${n}` : c]);
      const vals = f.fixed || [...new Set(rows.flatMap(r => [].concat(f.get(r))).filter(Boolean))].sort();
      return vals.map(x => [x, x]);
    };
    bar.innerHTML = cfg.fields.map(f => {
      const val = st[f.id];
      if (f.type === 'search') return `<input type="search" data-f="${f.id}" value="${esc(val || '')}" placeholder="Search ${cfg.noun}" aria-label="Search ${cfg.noun}">`;
      if (f.type === 'number') return `<input type="number" min="0" data-f="${f.id}" value="${esc(val || '')}" placeholder="${f.label}" aria-label="${f.label}" style="min-width:0;width:124px">`;
      if (f.type === 'dates') return `<label class="fdate" style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--ink-3)">${f.label}<input type="date" data-f="${f.id}" data-end="from" value="${esc(val?.from || '')}" aria-label="${f.label} from" style="min-width:0"><span>to</span><input type="date" data-f="${f.id}" data-end="to" value="${esc(val?.to || '')}" aria-label="${f.label} to" style="min-width:0"></label>`;
      return `<select data-f="${f.id}" aria-label="${f.label}"><option value="">${f.all || 'All ' + plural(f.label.toLowerCase())}</option>${opts(f).map(([a, b]) => `<option value="${esc(a)}" ${a === val ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
    }).join('') + `<span class="muted fcount" aria-live="polite" style="margin-left:auto"></span><button type="button" class="btn sm fclear" hidden>Clear filters</button>`;
    const empty = document.createElement('div');
    empty.className = 'empty fempty'; empty.hidden = true; empty.textContent = 'Nothing matches these filters.';
    mountAt.parentNode.insertBefore(bar, mountAt);
    mountAt.parentNode.insertBefore(empty, mountAt.nextSibling);

    const apply = () => {
      let shown = 0;
      rows.forEach(r => {
        const ok = cfg.fields.every(f => matches(f, r, st[f.id], v));
        r.hidden = !ok; if (ok) shown++;
      });
      const active = cfg.fields.some(f => { const x = st[f.id]; return x && (typeof x === 'object' ? x.from || x.to : true); });
      const noun = n => n === 1 ? cfg.noun.replace(/s$/, '') : cfg.noun; /* NUI-60: "1 certification" */
      bar.querySelector('.fcount').textContent = active ? `${shown} of ${rows.length} ${noun(rows.length)}` : `${rows.length} ${noun(rows.length)}`;
      bar.querySelector('.fclear').hidden = !active;
      empty.hidden = shown > 0;
      cfg.after?.(v);
    };
    bar.addEventListener('input', e => {
      const el = e.target.closest('[data-f]'); if (!el) return;
      const f = cfg.fields.find(x => x.id === el.dataset.f);
      if (f.type === 'dates') { const o = st[f.id] || (st[f.id] = {}); o[el.dataset.end] = el.value; } else st[f.id] = el.value;
      apply();
    });
    bar.querySelector('.fclear').onclick = () => {
      Object.keys(st).forEach(k => delete st[k]);
      bar.querySelectorAll('[data-f]').forEach(el => { el.value = ''; });
      apply();
    };
    apply();
  }

  hooks.push((animate, v, key) => {
    const cfg = CFG[key];
    if (cfg) build(v, key, cfg);
  });
})();
