/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* 6 Payroll, 7 Compensation, 8 Travel and expenses, 9 Performance, 10 Learning */
(() => {
const {S,$,esc,money,person,av,who,pill,bar,stat,card,table,btn,toggle,open,close,toast,form,register,actions:A,inputs:I,refresh,done} = HX;

/* ---------- 6 Payroll ---------- */
const split = p => { const basic = p.pay * .5, hra = p.pay * .2, other = p.pay - basic - hra, pf = basic * .12, tax = p.pay * .1, ins = 200; return {basic,hra,other,pf,tax,ins,net:p.pay - pf - tax - ins}; };
const totals = () => S.people.reduce((t,p) => { const s = split(p); t.gross += p.pay; t.net += s.net; t.ded += p.pay - s.net; return t; }, {gross:0,net:0,ded:0});
A.payslip = id => { const p = person(id), s = split(p), line = (k,v) => `<div class="row"><span class="grow">${k}</span><b>${money(v)}</b></div>`;
  open(`<h2>Payslip · November 2026</h2>${who(p.name, p.role + ' · ' + p.id)}<h3 style="margin-top:14px">Earnings</h3>${line('Basic',s.basic)}${line('Housing allowance',s.hra)}${line('Other allowances',s.other)}<h3 style="margin-top:14px">Deductions</h3>${line('Provident fund',s.pf)}${line('Income tax',s.tax)}${line('Social insurance',s.ins)}
  <div class="card hero" style="margin:16px 0 0"><span>Net pay</span><span class="clock time">${money(s.net)}</span></div><p class="muted" style="margin-top:8px">Illustrative rates, not actual statutory calculations.</p><div class="foot">${btn('Print','print','','pri')}</div>`, 'drawer'); };
A.print = () => window.print();
const STEPS = ['Lock attendance','Review variances','Calculate','Approve','Pay and publish'];
const NOTES = ['Freeze attendance, leave and overtime inputs for the month.','2 items need a look: one new joiner (pro-rata) and 14.5 overtime hours.','Compute earnings and deductions for every employee.','Finance approval releases the bank payment file.','Send the bank file and publish payslips to employees.'];
A['pay-next'] = () => { S.payStep++; done(S.payStep >= STEPS.length ? 'Payroll completed and payslips published' : STEPS[S.payStep-1] + ' done'); };
A['pay-reset'] = () => { S.payStep = 0; done(); };
A.filing = i => { S.filings[i][2] = true; done('Marked as filed'); };
A.settle = () => form('Final settlement estimate', [['emp','Employee',S.people.map(p => p.name)],['days','Unused leave days','number','10'],['years','Years of service','number','3']], v => {
  const p = S.people.find(x => x.name === v.emp), enc = p.pay/30 * v.days, grat = p.pay * .5 * 15/26 * v.years;
  setTimeout(() => open(`<h2>Settlement estimate for ${esc(p.name)}</h2>${[['Last month salary',p.pay],['Leave encashment',enc],['Gratuity (illustrative)',grat],['Total',p.pay+enc+grat]].map(([k,n]) => `<div class="row"><span class="grow">${k}</span><b>${money(n)}</b></div>`).join('')}`)); }, 'Calculate');
register({id:'payroll', group:'Time and pay', icon:'wallet', title:'Payroll and compliance', desc:'Salary run, statutory filings, payslips and settlement',
  actions: () => btn('Final settlement','settle'),
  tabs:[
  ['Run payroll', () => { const t = totals(), n = S.payStep;
    return `<div class="grid g3">${stat('Gross',money(t.gross),S.people.length + ' employees')}${stat('Deductions',money(t.ded),'Tax, fund, insurance')}${stat('Net payable',money(t.net),'December 2026')}</div>
    ${card('December run', `<div class="steps">${STEPS.map((s,i) => `<div class="step ${i<n?'ok':i===n?'now':''}"><i>${i<n?'✓':i+1}</i>${s}</div>`).join('')}</div>
      <div class="empty">${n < STEPS.length ? `<p style="margin-bottom:12px">${NOTES[n]}</p>${btn(STEPS[n] + ' →','pay-next','','pri')}` : `<p style="margin-bottom:12px">Payroll is complete.</p>${btn('Start over','pay-reset')}`}</div>`, pill(n >= STEPS.length ? 'Completed' : `Step ${n+1} of ${STEPS.length}`, n >= STEPS.length ? 'good' : ''))}`; }],
  ['Payslips', () => card('November 2026', table(['Employee','<span>Gross</span>','Net',''], S.people.map(p => `<tr tabindex="0" data-act="payslip" data-arg="${p.id}"><td>${who(p.name,p.role)}</td><td>${money(p.pay)}</td><td><b>${money(split(p).net)}</b></td><td class="num">View →</td></tr>`)))],
  ['Statutory filings', () => card('Due this month', table(['Filing','Due','Status'], S.filings.map((f,i) => `<tr><td><b>${f[0]}</b></td><td>${f[1]}</td><td>${f[2] ? pill('Filed','good') : btn('Mark filed','filing',i,'sm')}</td></tr>`)), `${S.filings.filter(f => !f[2]).length} outstanding`)],
]});

/* ---------- 7 Compensation, benefits, rewards ---------- */
const deptPay = () => S.people.reduce((m,p) => (m[p.dept] = (m[p.dept]||0) + p.pay*12, m), {});
const simulate = () => { const d = deptPay(), base = Object.values(d).reduce((a,b) => a+b, 0), cost = Object.entries(d).reduce((a,[k,v]) => a + v * (S.raise.pct[k]||0)/100, 0); return {base,cost,budget:base * S.raise.budget/100}; };
const simBox = () => { const {cost,budget} = simulate(), over = cost > budget;
  return `<p>Increment cost <b>${money(cost)}</b> of <b>${money(budget)}</b> budget ${pill(over ? '⚠ Over by ' + money(cost-budget) : '✓ ' + money(budget-cost) + ' left', over ? 'bad' : 'good')}</p>${bar(cost/budget*100)}`; };
I.raise = (v, el) => { S.raise.pct[el.dataset.k] = +v; $('#o-' + el.dataset.k).textContent = v + '%'; $('#sim').innerHTML = simBox(); HX.save(); };
A.benefit = i => { const b = S.benefits[i]; b[2] = !b[2]; done(`${b[0]} ${b[2] ? 'added' : 'removed'}`); };
register({id:'comp', group:'Time and pay', icon:'gift', title:'Compensation and benefits', desc:'Salary structures, increments, benefits and total rewards', tabs:[
  ['Increment planner', () => card('Model increments by department', `<div id="sim">${simBox()}</div>${Object.keys(deptPay()).map(d => `<div class="row"><span style="width:110px">${esc(d)}</span><span class="grow"><input type="range" min="0" max="20" value="${S.raise.pct[d]||0}" data-in="raise" data-k="${esc(d)}" aria-label="${esc(d)} increment"></span><b id="o-${esc(d)}" style="width:40px">${S.raise.pct[d]||0}%</b></div>`).join('')}`, `Budget ${S.raise.budget}% of payroll`)],
  ['Benefits', () => card('Choose your benefits', S.benefits.map((b,i) => `<div class="row"><span class="grow"><b>${b[0]}</b><small>${b[1]}</small></span><span>${money(b[3])}/month</span>${toggle(b[2],'benefit',i,b[0])}</div>`).join(''), 'Employer-paid value')],
  ['Total rewards', () => { const p = person(S.me), items = [['Salary',p.pay*12],['Bonus',p.pay*1.500],['Benefits',S.benefits.filter(b => b[2]).reduce((a,b) => a + b[3]*12, 0)],['Retirement',p.pay*.5*.12*12]];
    return `<div class="grid g2">${stat('Your total reward value',money(items.reduce((a,i) => a+i[1],0)),'per year')}${stat('Salary band','L7',`${money(p.pay*10)} to ${money(p.pay*15)}`)}</div>${card('Breakdown', HX.hbars(items, money))}`; }],
]});

/* ---------- 8 Travel and expenses ---------- */
A['claim-new'] = () => form('Claim an expense', [['cat','Category',['Travel','Meals','Equipment','Lodging','Other']],['amt','Amount','number'],['note','What was it for?','textarea']], v => { S.claims.unshift({id:Date.now(), emp:S.me, cat:v.cat, amt:+v.amt, note:v.note, status:'Pending'}); toast('Claim submitted'); });
A['claim-set'] = a => { const [id,s] = a.split(':'); S.claims.find(c => c.id == id).status = s; done('Claim ' + s.toLowerCase()); };
A['trip-new'] = () => form('Request travel', [['to','Destination'],['when','Date','date'],['adv','Advance needed (0 if none)','number','1000']], v => { S.trips.push({who:person(S.me).name, to:v.to, when:v.when, status:'Pending'}); toast('Travel request submitted'); });
A['trip-ok'] = i => { S.trips[i].status = 'Approved'; done('Trip approved'); };
register({id:'expenses', group:'Time and pay', icon:'plane', title:'Travel and expenses', desc:'Travel requests, ticket entitlement, claims and advances',
  badge: () => S.claims.filter(c => c.status === 'Pending').length,
  actions: () => btn('Request travel','trip-new') + btn('+ New claim','claim-new','','pri'),
  tabs:[
  ['Claims', () => { const sum = s => S.claims.filter(c => c.status === s).reduce((a,c) => a+c.amt, 0);
    return `<div class="grid g3">${stat('Awaiting approval',money(sum('Pending')))}${stat('Approved',money(sum('Approved')),'To be paid')}${stat('Reimbursed',money(sum('Reimbursed')))}</div>
    ${card('Expense claims', table(['Employee','Category','Note','Amount','Action'], S.claims.map(c => `<tr><td>${who(person(c.emp).name, person(c.emp).dept)}</td><td>${pill(c.cat)}</td><td>${esc(c.note)}</td><td><b>${money(c.amt)}</b></td><td style="white-space:nowrap">${c.status === 'Pending' ? btn('Approve','claim-set',c.id+':Approved','sm pri') + ' ' + btn('Reject','claim-set',c.id+':Rejected','sm danger') : c.status === 'Approved' ? btn('Mark paid','claim-set',c.id+':Reimbursed','sm') : pill(c.status)}</td></tr>`)))}`; }],
  ['Travel', () => `<div class="grid g3">${stat('Ticket entitlement','2','return tickets a year')}${stat('Used','1','Next resets 1 April')}${stat('Open advance',money(5000),'Settle within 15 days')}</div>${card('Travel requests', table(['Traveller','Destination','When','Status'], S.trips.map((t,i) => `<tr><td>${who(t.who)}</td><td>${esc(t.to)}</td><td>${esc(t.when)}</td><td>${t.status === 'Pending' ? btn('Approve','trip-ok',i,'sm pri') : pill(t.status)}</td></tr>`)))}`],
]});

/* ---------- 9 Performance ---------- */
I.goal = (v, el, type) => { const i = +el.dataset.i; S.goals[i].p = +v; $('#g-' + i).textContent = v + '%'; HX.save(); if (type === 'change') refresh(); };
A['goal-new'] = () => form('New goal', [['t','Goal']], v => { S.goals.push({t:v.t, p:0}); }, 'Add');
A['drop-nine'] = (id, cell) => { S.nine[id] = cell; done(`${person(id).name} recalibrated`); };
A['fb-new'] = () => form('Give feedback', [['to','To',S.people.map(p => p.name)],['txt','Feedback','textarea']], v => { S.feedback.unshift({from:person(S.me).name + ' → ' + v.to, txt:v.txt}); toast('Feedback sent'); }, 'Send');
A['pip-new'] = () => form('Improvement plan', [['emp','Employee',S.people.map(p => p.name)],['goal','Expected improvement','textarea'],['end','Review date','date']], () => toast('Plan created and shared with the employee'), 'Create');
const BOX = [['Enigma','Growth star','Star'],['Dilemma','Core player','High performer'],['Risk','Effective','Trusted expert']];
register({id:'performance', group:'Grow', icon:'chart', title:'Performance and goals', desc:'OKRs, reviews, feedback, calibration and improvement plans',
  actions: () => btn('Improvement plan','pip-new') + btn('Give feedback','fb-new') + btn('+ Goal','goal-new','','pri'),
  tabs:[
  ['Goals', () => `${card('My goals', S.goals.map((g,i) => `<div class="row"><span class="grow"><b>${esc(g.t)}</b><input type="range" min="0" max="100" value="${g.p}" data-in="goal" data-i="${i}" aria-label="Progress for ${esc(g.t)}"></span><b id="g-${i}" style="width:44px">${g.p}%</b>${pill(g.p >= 70 ? 'On track' : g.p >= 45 ? 'At risk' : 'Behind', g.p >= 70 ? 'good' : g.p >= 45 ? 'warn' : 'bad')}</div>`).join(''), `Average ${Math.round(S.goals.reduce((a,g) => a+g.p,0)/S.goals.length)}%`, 'mb')}
    ${card('Recent feedback', S.feedback.map(f => `<div class="kudos"><b>${esc(f.from)}</b><div>${esc(f.txt)}</div></div>`).join(''))}`],
  ['Calibration', () => card('9-box grid', `<div class="nine">${[0,1,2].map(r => [0,1,2].map(c => `<div class="col" data-drop="${2-r}-${c}" data-kind="nine"><h4 class="muted">${BOX[r][c]}</h4>${Object.entries(S.nine).filter(([,v]) => v === `${2-r}-${c}`).map(([id]) => `<span class="tile" draggable="true" data-drag="${id}" data-kind="nine">${esc(person(id).name)}</span>`).join('')}</div>`).join('')).join('')}</div><p class="muted" style="margin-top:10px">Performance increases left to right, potential bottom to top.</p>`, 'Drag people between boxes')],
  ['Review cycle', () => card('Annual review 2026', `<div class="steps">${['Goal setting','Self review','Manager review','Calibration','Results'].map((s,i) => `<div class="step ${i<2?'ok':i===2?'now':''}"><i>${i<2?'✓':i+1}</i>${s}</div>`).join('')}</div>${HX.hbars([['Self review',92],['Manager review',48],['Calibration',10]], v => v + '%')}`)],
]});

/* ---------- 10 Learning ---------- */
let cat = 'All';
A.cat = c => { cat = c; refresh(); };
A.course = id => { const c = S.courses[id]; if (!c.in) { c.in = true; return done('Enrolled in ' + c.t); } c.p = Math.min(100, c.p + 25); done(c.p === 100 ? `Completed ${c.t}` : ''); };
A.nominate = () => form('Training need', [['emp','Employee',S.people.map(p => p.name)],['skill','Skill gap'],['by','Needed by','date']], () => toast('Training need recorded'), 'Save');
register({id:'learning', group:'Grow', icon:'book', title:'Learning', desc:'Courses, compliance training and certifications',
  actions: () => btn('+ Training need','nominate','','pri'),
  tabs:[
  ['Courses', () => `<div class="toolbar">${['All','Compliance','Leadership','Skills'].map(c => `<button class="chip ${c===cat?'on':''}" data-act="cat" data-arg="${c}">${c}</button>`).join('')}</div>
    <div class="grid g3">${S.courses.filter(c => cat === 'All' || c.cat === cat).map(c => `<div class="card"><div class="toolbar">${pill(c.cat)}<span class="muted">${c.min} min</span></div><h3>${esc(c.t)}</h3>${bar(c.p)}<div class="foot"><span class="muted" style="margin-right:auto">${c.p}% done</span>${c.p === 100 ? pill('✓ Completed','good') : btn(c.in ? 'Continue' : 'Enrol','course',c.id,c.in?'sm pri':'sm')}</div></div>`).join('')}</div>`],
  ['Certifications', () => card('Expiry tracker', table(['Employee','Certification','Expires','Status'], [...S.certs].sort((a,b) => a[2].localeCompare(b[2])).map(c => { const days = Math.ceil((new Date(c[2]) - new Date()) / 864e5); return `<tr><td>${who(c[0])}</td><td>${c[1]}</td><td>${c[2]}</td><td>${days < 0 ? pill('✕ Expired','bad') : days < 60 ? pill(`⚠ ${days} days left`,'warn') : pill('✓ Valid','good')}</td></tr>`; })))],
]});
})();
