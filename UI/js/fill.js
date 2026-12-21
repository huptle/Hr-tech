/* NUI-28: pages that use the whole screen.
   - Wide screens (1280 px and up): module pages get a side panel with context from live data:
     today (who is off, next holiday), a module summary, recent activity in this browser, and a tip
   - Working screens (other tabs and feature pages) get a smaller heading, so content starts higher
   - Empty lists get a friendly empty state (fill.css); rows of number cards stretch to the full width (fill.css)
   Loaded last, after hupi.js. */
(() => {
const {S, esc, hooks} = HX;
const wide = matchMedia('(min-width: 1280px)');
const today = () => new Date().toISOString().slice(0, 10);
const plus = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const day = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const money = n => '₹ ' + Math.round(n || 0).toLocaleString('en-IN');
const nameOf = id => ((S.staff || []).find(p => p.id === id) || {}).name || id;
const row = (label, value, act, arg) => `<div class="rl-row"${act ? ` role="button" tabindex="0" data-act="${act}" data-arg="${esc(arg || '')}"` : ''}><span>${label}</span><b>${value}</b></div>`;
const box = (title, body) => body ? `<section class="rl-card"><h4>${title}</h4>${body}</section>` : '';
const bars = list => { const max = Math.max(1, ...list.map(x => x[1])); return list.map(([k, v]) => `<div class="rl-bar"><span>${esc(k)}</span><i style="--w:${Math.round(v / max * 100)}%"></i><b>${v}</b></div>`).join(''); };

/* today: who is off and the next holiday, on every module */
function todayCard() {
  const t = today();
  const off = (S.leaves || []).filter(l => l.status === 'Approved' && l.from <= t && l.to >= t);
  const next = Object.keys(S.holidays || {}).filter(d => d >= t).sort()[0];
  const name = next && !/^(mon|tues|wednes|thurs|fri|satur|sun)day$/i.test(String(S.holidays[next]).trim()) ? S.holidays[next] + ', ' : '';
  return box(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
    row('On leave today', off.length ? esc(off.slice(0, 2).map(l => nameOf(l.emp).split(' ')[0]).join(', ')) + (off.length > 2 ? ` +${off.length - 2}` : '') : 'Nobody', 'go', 'leave:2')
    + (next ? row('Next holiday', esc(name + day(next))) : '')
    + (HX.canClock?.() === false ? '' /* NUI-51 */ : S.clockedAt ? row('You clocked in', esc(String(S.clockedAt).slice(11, 16) || 'Yes'), 'go', 'time:0') : row('Clock-in', 'Not yet', 'punch')));
}
/* the module's own summary, from data already loaded */
const pending = l => (l || []).filter(x => x.status === 'Pending').length;
const MODULE = {
  leave: () => {
    const t = today(), soon = (S.leaves || []).filter(l => l.status === 'Approved' && l.from > t && l.from <= plus(14));
    return box('Leave at a glance', row('Requests waiting', pending(S.leaves), 'go', 'leave:1')
      + Object.entries(S.leaveBal || {}).slice(0, 3).map(([k, b]) => row(esc(k) + ' left', `${b.total - b.used} of ${b.total}`)).join(''))
      + box('Coming up (14 days)', soon.slice(0, 5).map(l => row(esc(nameOf(l.emp)), esc(day(l.from)))).join('') || '<p class="rl-muted">No approved leave in the next two weeks.</p>');
  },
  time: () => box('Attendance', row('Corrections waiting', pending(S.att && S.att.requests), 'go', 'time:1') + row('People', (S.staff || []).length, 'go', 'core:0')),
  payroll: () => { const p = S.pay; if (!p || !p.period) return '';
    const step = Math.min(5, (p.step || 0) + (p.step >= 5 ? 0 : 1));
    return box('This month’s payroll', `<div class="rl-steps">${[1, 2, 3, 4, 5].map(i => `<i class="${i < step || p.step >= 5 ? 'ok' : i === step ? 'now' : ''}"></i>`).join('')}</div>`
      + row('Status', p.step >= 5 ? 'Published' : `Step ${step} of 5`, 'go', 'payroll:0') + row('Salary slips', (p.slips || []).length)); },
  expenses: () => { const c = S.claims || [], open = c.filter(x => x.status === 'Pending');
    return box('Claims', row('Waiting for approval', open.length, 'go', 'expenses:0') + row('Amount waiting', money(open.reduce((s, x) => s + (x.amt || 0), 0))) + row('Trips waiting', pending(S.trips), 'go', 'expenses:1')); },
  talent: () => { const c = S.candidates || [], st = S.stages || [];
    return box('Pipeline', bars(st.map(s => [s, c.filter(x => x.stage === s).length]))) + box('Openings', row('Open requisitions', (S.reqs || []).filter(r => r.status === 'Open').length, 'go', 'talent:0')); },
  core: () => { const by = {}; (S.staff || []).forEach(p => { const d = p.dept || 'No department'; by[d] = (by[d] || 0) + 1; });
    return box('Headcount by department', bars(Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6))) + box('People', row('Employees', (S.staff || []).length) + row('Joined in the last 30 days', (S.staff || []).filter(p => p.joined && p.joined >= plus(-30)).length)); },
  transitions: () => { const j = S.journeys || [];
    return box('Journeys', ['Onboarding', 'Probation', 'Transfer', 'Exit'].map(t => row(t, j.filter(x => x.type === t && x.status !== 'Completed').length + ' open')).join('')
      + (S.pre ? row('Pre-boarding waiting', S.pre.filter(l => l.status === 'Waiting').length, 'go', 'transitions/pre-boarding') : '')); },
  performance: () => { const g = S.grow ? S.grow.goals : [], avg = g.length ? Math.round(g.reduce((s, x) => s + x.p, 0) / g.length) : 0, d = S.dev;
    return box('Performance', row('Goals', g.length) + row('Average progress', avg + '%') + (d ? row('Improvement plans active', d.pip.filter(p => p.status === 'Active' || p.status === 'Extended').length, 'go', 'performance/performance-improvement-plans') + row('One-to-ones scheduled', d.oneonone.filter(o => o.status === 'Scheduled').length, 'go', 'performance/continuous-feedback-and-one-to-ones') : '')); },
  learning: () => { const c = S.grow ? S.grow.courses.filter(x => x.status === 'Scheduled') : [];
    return box('Upcoming courses', c.slice(0, 4).map(x => row(esc(x.t), esc(day(String(x.start).slice(0, 10))))).join('') || '<p class="rl-muted">No courses scheduled.</p>')
      + (S.dev ? box('Certifications', row('Expiring in 60 days', S.dev.cert.filter(x => x.expires && x.expires >= today() && x.expires <= plus(60)).length, 'go', 'learning:1')) : ''); },
  careers: () => S.dev ? box('Talent', row('Key roles tracked', S.dev.succession.length, 'go', 'careers:1') + row('Development plans', S.dev.devplan.length, 'go', 'careers:2') + row('Placed on the 9-box', S.dev.ninebox.length, 'go', 'performance:1')) : '',
  engage: () => { const e = S.eng; if (!e) return '';
    const c = (e.celebrate || []).filter(x => x.inDays <= 7), s = (e.surveys || []).find(x => x.status === 'Open');
    return box('This week', c.slice(0, 4).map(x => row(`${x.kind === 'Birthday' ? '🎂' : '🏅'} ${esc(x.empName)}`, x.inDays ? esc(day(x.date)) : 'Today')).join('') || '<p class="rl-muted">No birthdays or anniversaries this week.</p>')
      + box('Pulse', s ? row(esc(s.title), `${s.responses} answered`, 'go', 'engage:1') : '<p class="rl-muted">No survey is open.</p>'); },
  service: () => { const t = S.tickets || [];
    return box('Tickets', ['Open', 'In progress', 'Resolved'].map(s => row(s, t.filter(x => x.status === s).length, 'go', 'service:1')).join('')); },
  comp: () => box('Pay', row('Bonuses waiting', S.chg ? pending(S.chg.pay) : 0, 'go', 'comp/bonus-incentive-and-variable-pay') + row('Salary slips this month', S.pay ? (S.pay.slips || []).length : 0, 'go', 'payroll:1')),
};
const TIPS = {
  leave: 'Approve leave straight from Home, or ask Hupi: “approvals”.', time: 'Forgot to clock out? Raise a correction from My attendance.',
  payroll: 'Lock attendance first: the run picks up everyone with a salary structure.', expenses: 'Tickets outside the entitlement are flagged before anyone approves them.',
  talent: 'Drag a candidate card to move them to the next stage.', core: 'Press Ctrl K to find any person or screen.',
  transitions: 'Send a pre-boarding link as soon as the offer is accepted.', performance: 'Drag names on the 9-box under Calibration.',
  learning: 'Nominating a training need enrols the person in the course.', careers: 'Add designations as career-path steps to show people where they are.',
  engage: 'Double-click Hupi for a little celebration.', service: 'Tickets keep a history of every reply.', comp: 'Approved incentives are added to that month’s payroll.',
};
/* recent activity: what this browser did in this module (the app's own activity log) */
function activity(mod) {
  const words = { leave: /leave/i, time: /clock|attendance|shift/i, payroll: /payroll|payslip|salary/i, expenses: /claim|trip|expense|ticket/i, talent: /candidate|offer|interview|job/i, core: /employee|letter|policy/i, transitions: /journey|onboard|exit|transfer|promotion|pre-boarding/i, performance: /goal|review|feedback|plan|calibrat/i, learning: /course|training|certif/i, careers: /skill|succession|career/i, engage: /recogni|announce|survey|wish/i, service: /ticket/i, comp: /bonus|incentive|increment/i }[mod];
  const list = (S.audit || []).filter(a => a.includes(' · ') && (!words || words.test(a))).slice(0, 4);
  return list.length ? box('Recent activity', list.map(a => { const [t, , what] = a.split(' · '); return `<div class="rl-act"><b>${esc(what || a)}</b><small>${esc(t || '')}</small></div>`; }).join('')) : '';
}

function addRail(view, mod) {
  if (!wide.matches || !MODULE[mod] || view.querySelector(':scope > .railwrap')) return;
  const content = view.lastElementChild; if (!content || content.classList.contains('head')) return;
  let html = '';
  try { html = todayCard() + MODULE[mod]() + activity(mod) + (TIPS[mod] ? `<section class="rl-card rl-tip"><span>💡</span><p>${TIPS[mod]}</p></section>` : ''); } catch { return; }
  const wrap = document.createElement('div'); wrap.className = 'railwrap';
  content.replaceWith(wrap); wrap.append(content); content.classList.add('railmain');
  const aside = document.createElement('aside'); aside.className = 'rail'; aside.setAttribute('aria-label', 'At a glance'); aside.innerHTML = html;
  wrap.append(aside);
}
hooks.push((animate, view, key) => {
  const [mod, sub = '0'] = String(key || '').split(':');
  view.classList.toggle('compact-head', mod !== 'home' && sub !== '0'); /* working screens: a smaller heading */
  if (mod !== 'home') addRail(view, mod);
});
wide.addEventListener?.('change', () => HX.refresh && HX.refresh());
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.rl-row[data-act]')) { e.preventDefault(); e.target.click(); } });
})();
