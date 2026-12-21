/* Page headlines, top-menu behaviour and the editorial home page. */
(() => {
const {S,$,esc,money,person,av,icon,btn,bar,pill,actions:A,modules,hooks,refresh} = HX;

const HEADLINES = {
  core:['Every person.','One record.'], talent:['Find them.','Hire them well.'], transitions:['First day to','last handshake.'],
  time:['Time, tracked','without the chase.'], leave:['Time off,','sorted.'], payroll:['Run payroll.','Sleep at night.'],
  comp:['Pay fairly.','See the cost first.'], expenses:['Claim it.','Get it back.'], performance:['Set the goal.','Watch it move.'],
  learning:['Learn something','this week.'], careers:['Know who is','ready next.'], engage:['Notice good work.','Say so.'],
  service:['Ask once.','Get an answer.'], analytics:['See the pattern.','Plan ahead.'], platform:['Your rules.','Locked down.'],
};
modules.forEach(m => m.headline = HEADLINES[m.id]);

/* ---------- home ---------- */
let view = 'team', open = 0;
const waiting = () => [
  ...S.leaves.filter(l => l.status === 'Pending' && l.emp !== S.me).map(l => ({tag:'Leave', name:person(l.emp).name, card:`${l.days} day(s) from ${l.from}`, title:/leave$/i.test(l.type) ? l.type : `${l.type} leave`, /* NUI-4: not your own requests; Frappe types already end in "Leave" */ text:l.reason, yes:`leave-set|${l.id}:Approved`, no:`leave-set|${l.id}:Rejected`})),
  ...S.claims.filter(c => c.status === 'Pending' && c.emp !== S.me /* NUI-9: not your own */).map(c => ({tag:'Expense', name:person(c.emp).name, card:money(c.amt), title:`${c.cat} claim`, text:c.note, yes:`claim-set|${c.id}:Approved`, no:`claim-set|${c.id}:Rejected`})),
  ...S.trips.map((t,i) => ({t,i})).filter(x => x.t.status === 'Pending' && x.t.emp !== S.me /* NUI-9 */).map(({t,i}) => ({tag:'Travel', name:t.who, card:t.when, title:`Trip to ${t.to}`, text:'Needs approval before booking.', yes:`trip-ok|${i}`})),
];
const cell = (tag, name, card, title, text, foot) => `<article class="cell"><div class="float"><span class="who">${av(name)}<span><b>${esc(name)}</b><small>${esc(card)}</small></span></span><div class="foot">${foot}</div></div><span class="eyebrow">${tag}</span><h4>${esc(title)}</h4><p>${esc(text)}</p></article>`;
/* NUI-48: the approval cards get a plain heading with the count, and at most 6 cards with "View all" to the approval centre */
const SHOW = 6;
const teamHead = () => { if (HX.can && !HX.can('approve')) return ''; const n = waiting().length, first = person(S.me).name.split(' ')[0];
  return `<div class="row" style="margin:0 0 12px;gap:12px"><span class="grow"><b style="font-size:17px">${n ? `Hi ${esc(first)}, you have ${n} item${n === 1 ? '' : 's'} pending your approval` : `Hi ${esc(first)}, nothing is waiting for your approval`}</b></span>${n ? btn(n > SHOW ? `View all (${n})` : 'View all', 'approvals', '', 'sm') : ''}</div>`; };
const teamCells = () => waiting().slice(0, SHOW).map(w => cell(w.tag, w.name, w.card, w.title, w.text, btn('Approve','quick',w.yes,'sm pri') + (w.no ? btn('Reject','quick',w.no,'sm') : ''))).join('') || '<div class="empty">🎉 All caught up. Nothing is waiting for you.</div>';
const myCells = () => {
  /* NUI-4: live balances use the leave types from the HR backend, so "Annual" may not exist */
  /* NUI-48: every leave type with days left, not only the first one */
  const lbs = Object.entries(S.leaveBal), me = person(S.me).name, left = lbs.length ? lbs.map(([k, b]) => `${k.replace(/ Leave$/, '')} ${b.total - b.used}`).join(' · ') + ' left' : 'No leave balance yet', goal = S.goals[0];
  return cell('Leave', me, left, 'Plan some time off', 'Weekends and holidays are not counted.', btn('Apply','leave-new','','sm pri'))
    + cell('Pay', me, 'November 2026', 'Your payslip is ready', 'See earnings and deductions.', btn('View payslip','payslip',S.me,'sm pri'))
    + (goal ? cell('Goals', me, `${goal.p}% complete`, goal.t, 'Update progress as it moves.', btn('Update','go','performance:0','sm pri'))
      : cell('Goals', me, 'No goals yet', 'Set your first goal', 'Goals you add show up here.', btn('Add goal','goal-new','','sm pri'))); /* NUI-11: no goals yet */
};
const EXPLORE = [
  ['People','users','Records, hiring, onboarding and exits in one place.', () => [S.candidates.length,'candidates in the pipeline', S.stages.map(s => [s, S.candidates.filter(c => c.stage === s).length]),'talent']],
  ['Time and pay','wallet','Attendance and leave flow straight into the salary run.', () => [S.payStep >= 5 ? '100%' : S.payStep * 20 + '%','of December payroll complete', ['Lock attendance','Review','Calculate','Approve','Pay'].map((s,i) => [s, i < S.payStep ? 1 : 0]),'payroll']],
  ['Growth','chart','Goals, learning and succession, so people see a path.', () => [(S.goals.length ? Math.round(S.goals.reduce((a,g) => a+g.p,0) / S.goals.length) : 0) + '%' /* NUI-11 */,'average goal progress', S.goals.map(g => [g.t, g.p]),'performance']],
  ['Service','help','Questions, tickets and grievances with a clear owner.', () => { const st = ['Open','In progress','Resolved']; return [S.tickets.filter(t => t.status !== 'Resolved').length,'tickets still open', st.map(s => [s, S.tickets.filter(t => t.status === s).length]),'service']; }],
];
/* Explore panels show live company data, so each one needs the matching permission */
const EXPLORE_NEED = {'People':'view', 'Time and pay':'payroll'};
const exploreOk = k => !EXPLORE_NEED[EXPLORE[k][0]] || !HX.can || HX.can(EXPLORE_NEED[EXPLORE[k][0]]);
const preview = () => { const [big,label,rows,to] = EXPLORE[open][3](), max = Math.max(...rows.map(r => r[1]), 1);
  return `<div class="big">${big}</div><p class="muted">${label}</p><div style="margin:16px 0">${rows.map(([l,v]) => `<div class="row"><span style="width:45%">${esc(l)}</span><span class="grow">${bar(v / max * 100)}</span></div>`).join('')}</div>${btn('Open →','go',to,'pri')}`; };

function home() {
  if (HX.can && !HX.can('approve')) view = 'me'; /* NUI-48 */
  if (!exploreOk(open)) open = EXPLORE.findIndex((_, k) => exploreOk(k));
  const n = waiting().length, me = person(S.me), first = me.name.split(' ')[0], h = new Date().getHours();
  const nums = [['Leave requests', S.leaves.filter(l => l.status === 'Pending').length, 'leave:1'], ['Expense claims', S.claims.filter(c => c.status === 'Pending').length, 'expenses:0'],
    ['Open tickets', S.tickets.filter(t => t.status !== 'Resolved').length, 'service:1'], ['People', (S.staff || S.people).length /* NUI-11: live headcount */, 'core:0']];
  return `<section class="hello${HX.hupiOn && HX.hupiOn() ? ' compact' : ''}">
    ${HX.can && !HX.can('approve') ? '' /* NUI-48: employees only have their own home */ : `<div class="seg"><span>Home for</span>${[['team','My team'],['me','Me']].map(([k,l]) => `<button class="${view===k?'on':''}" data-act="home-view" data-arg="${k}" aria-pressed="${view===k}">${l}</button>`).join('')}</div>`}
    ${HX.hupiOn && HX.hupiOn() ? '' /* NUI-25: with Hupi on, the greeting and suggestions live in Hupi's briefing */ : `<h1>Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}, ${esc(first)}.<em>${n ? n : 'No'} thing${n === 1 ? '' : 's'}${av(me.name)}waiting.</em></h1>
    <p>Approve requests, run payroll and look after your people, without hunting through menus.</p>`}
    <div class="cta">${HX.canClock?.() === false ? '' /* NUI-51: clock-in is for remote employees */ : `<button class="btn go" data-act="punch"><b>→</b>${S.clockedAt ? 'Clock out' : 'Clock in'}<span class="mono-time js-timer">${HX.home.elapsed()}</span></button>`}${btn('Apply for leave','leave-new')}</div>
  </section>
  <div class="wrap">${view === 'team' ? teamHead() : ''}<div class="bento">${view === 'team' ? teamCells() : myCells()}${view === 'team' && Math.min(n, SHOW) % 3 ? Array(3 - Math.min(n, SHOW) % 3).fill('<div class="cell"></div>').join('') : ''}</div></div>
  <section class="band"><div class="wrap"><h2>Your company today.<br>One screen, no digging.</h2><div class="nums">${nums.map(([k,v,to]) => `<button data-act="go" data-arg="${to}"><strong>${v}</strong><span>${k} →</span></button>`).join('')}</div></div></section>
  <section class="wrap sect"><span class="eyebrow">Explore</span><h2>Everything HR does.<br>Pick a thread.</h2>
    <div class="explore"><div class="acc">${EXPLORE.map(([t,i,d],k) => !exploreOk(k) ? '' : `<div class="${k===open?'on':''}"><button class="h" data-act="explore" data-arg="${k}" aria-expanded="${k===open}">${icon(i)}${t}</button><div class="more">${d}</div></div>`).join('')}</div><div class="preview">${preview()}</div></div></section>
  <section class="wrap">${S.announcements.map((a,i) => `<div class="row ann" data-ann="${i}"><span class="grow"><b>${esc(a.t)}</b><small>${esc(a.b)} · ${a.d}</small></span>${a.ack ? pill('Read','good') : btn('Mark read','ann-ack',i,'sm')}</div>`).join('')}</section>`;
}
modules.find(m => m.id === 'home').tabs = [['Home', home]];
A['home-view'] = v => { view = v; refresh(); };
A.explore = k => { open = +k; refresh(); };
hooks.push((animate, el) => el.classList.toggle('is-home', (location.hash.slice(2) || 'home') === 'home'));

/* entry animations are decoration: drop them after a moment so content can never stay hidden if frames pause */
let settle;
hooks.push((animate, el) => { clearTimeout(settle); if (animate) settle = setTimeout(() => el.classList.remove('enter'), 1300); });

/* ---------- a grid square lights up under the cursor ---------- */
const glow = document.createElement('div'); glow.className = 'glow'; glow.hidden = true; document.body.append(glow);
document.addEventListener('pointermove', e => {
  const hero = e.target.closest?.('.hello');
  glow.hidden = !hero; if (!hero) return;
  const x0 = (document.documentElement.clientWidth - 64) / 2 % 64; /* matches the centred background grid */
  glow.style.left = Math.floor((e.pageX - x0) / 64) * 64 + x0 + 1 + 'px';
  glow.style.top = Math.floor(e.pageY / 64) * 64 + 1 + 'px';
});
})();
