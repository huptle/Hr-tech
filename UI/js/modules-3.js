/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* 11 Succession and careers, 12 Engagement, 13 Service, 14 Analytics, 15 Platform */
(() => {
const {S,$,esc,person,who,pill,bar,stat,card,table,btn,toggle,toast,form,register,actions:A,inputs:I,refresh,done} = HX;
const audit = what => { S.audit.unshift(`${what} (${new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})})`); S.audit.length = Math.min(S.audit.length, 20); };

/* ---------- 11 Talent management ---------- */
A.skill = a => { const [id,i] = a.split(':'); S.skills[id][i] = S.skills[id][i] % 4 + 1; done(); };
A['job-apply'] = i => { S.openings[i].applied = true; done('Application sent'); };
A.resume = () => form('Update my resume', [['headline','Headline','text','People leader, 12 years'],['exp','Experience summary','textarea']], () => toast('Resume saved'), 'Save');
register({id:'careers', group:'Grow', icon:'ladder', title:'Talent and careers', desc:'Skills, succession, career paths and internal mobility',
  actions: () => btn('Update resume','resume','','pri'),
  tabs:[
  ['Skills matrix', () => card('Team skills', `<div class="tablewrap"><table class="matrix"><thead><tr><th>Employee</th>${S.skillNames.map(s => `<th>${s}</th>`).join('')}</tr></thead><tbody>${Object.entries(S.skills).map(([id,v]) => `<tr><td>${who(person(id).name, person(id).role)}</td>${v.map((l,i) => `<td><button class="lvl l${l}" data-act="skill" data-arg="${id}:${i}" aria-label="${S.skillNames[i]} level ${l}">${l}</button></td>`).join('')}</tr>`).join('')}</tbody></table></div>`, '1 beginner to 4 expert. Select to change')],
  ['Succession', () => `<div class="grid g3">${S.succession.map(([role,holder,list]) => card(esc(role), `<p class="muted">Now: ${esc(holder)}</p>${list.map(([n,r]) => `<div class="row"><span class="grow">${who(n)}</span>${pill(r, r === 'Ready now' ? 'good' : 'warn')}</div>`).join('') || `<div class="empty">${pill('⚠ No successor named','bad')}</div>`}`)).join('')}</div>`],
  ['Career path', () => card('Your path', `<div class="steps">${['HR Executive','HR Manager','HR Director','Chief People Officer'].map((s,i) => `<div class="step ${i<2?'ok':i===2?'now':''}"><i>${i<2?'✓':i+1}</i>${s}</div>`).join('')}</div><p>For the next step, build:</p>${HX.hbars([['Leadership',75],['Data',60],['Strategy',45]], v => v + '% ready')}`)],
  ['Internal jobs', () => `<div class="grid g3">${S.openings.map((o,i) => `<div class="card"><h3>${esc(o.t)}</h3><p class="muted">${o.dept} · ${o.match}% match</p>${bar(o.match)}<div class="foot">${o.applied ? pill('✓ Applied','good') : btn('Apply','job-apply',i,'sm pri')}</div></div>`).join('')}</div>`],
]});

/* ---------- 12 Engagement ---------- */
const MOODS = ['1','2','3','4','5'];
A.mood = i => { S.mood = +i; done('Thanks. Your response is anonymous.'); };
A.like = i => { S.kudos[i].likes++; done(); };
A['kudos-new'] = () => form('Recognise a colleague', [['to','Who?',S.people.filter(p => p.id !== S.me).map(p => p.name)],['txt','What did they do?','textarea']], v => { S.kudos.unshift({to:v.to, from:person(S.me).name, txt:v.txt, likes:0}); toast('Recognition posted'); }, 'Post');
A['ann-new'] = () => form('New announcement', [['t','Title'],['b','Message','textarea']], v => { S.announcements.unshift({t:v.t, b:v.b, d:'Today', ack:false}); toast('Announcement published'); }, 'Publish');
register({id:'engage', group:'Culture and service', icon:'heart', title:'Engagement', desc:'Pulse surveys, recognition, celebrations and announcements',
  actions: () => btn('Announce','ann-new') + btn('+ Recognise','kudos-new','','pri'),
  tabs:[
  ['Wall', () => `<div class="grid g21">${card('Recognition', S.kudos.map((k,i) => `<div class="kudos"><b>${esc(k.to)}</b> <span class="muted">from ${esc(k.from)}</span><div>${esc(k.txt)}</div>${btn('Endorse · ' + k.likes,'like',i,'sm')}</div>`).join(''))}
    <div>${card('Rate your week (1 low, 5 high)', `<div class="moods">${MOODS.map((m,i) => `<button class="${S.mood===i?'on':''}" data-act="mood" data-arg="${i}" aria-label="Mood ${i+1} of 5">${m}</button>`).join('')}</div>`, 'Anonymous', 'mb')}
    ${card('Milestones', [['Sara Thomas','Birthday, Thursday'],['Arjun Rao','3rd work anniversary'],['Meghna Joshi','Joins on 7 December']].map(([n,w]) => `<div class="row"><span class="grow"><b>${n}</b><small>${w}</small></span>${btn('Send wishes','wish',n,'sm')}</div>`).join(''))}</div></div>`],
  ['Survey results', () => `<div class="grid g2">${card('Engagement score', HX.lines(['Q4','Q1','Q2','Q3','Q4'], [['Score',[68,70,73,72,76]]], '%'), 'Last 5 quarters')}${card('By driver', HX.hbars([['Manager',81],['Growth',64],['Wellbeing',72],['Rewards',58],['Culture',79]], v => v + '%'))}</div>`],
]});
A.wish = n => toast('Wish sent to ' + n);

/* ---------- 13 HR service delivery ---------- */
const answer = q => {
  const t = q.toLowerCase(), bal = Object.entries(S.leaveBal).map(([k,b]) => `${k}: ${b.total-b.used}`).join('\n');
  if (/leave|balance|vacation/.test(t)) return 'Your leave balance:\n' + bal;
  if (/pay|salary|slip/.test(t)) return 'Payslips are under Payroll and compliance, on the Payslips tab.';
  if (/holiday/.test(t)) return 'The next company holiday is 25 December (Christmas).';
  if (/policy|conduct|security/.test(t)) return 'Policies are under Core HR, on the Policies and SOPs tab.';
  return 'I do not have an answer for that. Use "Raise ticket" and a person from HR will reply.';
};
const send = q => { q = q.trim(); if (!q) return; S.chat.push({me:true,t:q}, {me:false,t:answer(q)}); done(); $('#chatq')?.focus(); };
A.ask = q => send(q);
A['chat-send'] = () => send($('#chatq').value);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'chatq') send(e.target.value); });
A['ticket-new'] = () => form('Raise an HR ticket', [['s','Subject'],['cat','Category',['Payroll','Benefits','Letters','Grievance','Employee relations','Other']],['pri','Priority',['Medium','High','Low']]], v => { const id = 'HR-' + (Math.max(...S.tickets.map(t => +t.id.slice(3))) + 1); S.tickets.push({id, s:v.s, cat:v.cat, pri:v.pri, status:'Open'}); toast(id + ' created'); });
A['drop-ticket'] = (id, status) => { const t = S.tickets.find(x => x.id === id); t.status = status; done(`${id} moved to ${status}`); };
A.advance = id => { const t = S.tickets.find(x => x.id === id); A['drop-ticket'](id, t.status === 'Open' ? 'In progress' : t.status === 'In progress' ? 'Resolved' : 'Open'); };
register({id:'service', group:'Culture and service', icon:'help', title:'HR helpdesk', desc:'Assistant, tickets, cases and grievances',
  badge: () => S.tickets.filter(t => t.status === 'Open').length,
  actions: () => btn('+ Raise ticket','ticket-new','','pri'),
  after: () => { const c = $('.chat'); if (c) c.scrollTop = c.scrollHeight; },
  tabs:[
  ['HAi', () => card('HAi · Huptle AI', `<div class="chat" aria-live="polite">${S.chat.map(m => `<div class="msg ${m.me?'me':''}">${esc(m.t)}</div>`).join('')}</div><div class="toolbar" style="margin:10px 0">${['My leave balance','Where is my payslip?','Next holiday','Where are the policies?'].map(q => `<button class="chip" data-act="ask" data-arg="${q}">${q}</button>`).join('')}</div><div style="display:flex;gap:8px"><input id="chatq" placeholder="Ask a question" aria-label="Ask a question">${btn('Send','chat-send','','pri')}</div>`, 'Scripted demo, no AI model connected')],
  ['Tickets', () => `<div class="kanban">${['Open','In progress','Resolved'].map(s => { const list = S.tickets.filter(t => t.status === s); return `<div class="col" data-drop="${s}" data-kind="ticket"><h4>${s}<span class="pill">${list.length}</span></h4>${list.map(t => `<button class="tile" draggable="true" data-drag="${t.id}" data-kind="ticket" data-act="advance" data-arg="${t.id}" data-tip="Drag, or select to advance"><small class="muted">${t.id} · ${esc(t.cat)}</small><div><b>${esc(t.s)}</b></div>${pill(t.pri)}</button>`).join('')}</div>`; }).join('')}</div>`],
]});

/* ---------- 14 Analytics ---------- */
let dept = 'All', hires = 4, leavers = 2;
I['an-dept'] = v => { dept = v; refresh(); };
const forecast = () => { const base = S.people.length * 20; const data = Array.from({length:7}, (_,i) => Math.max(0, base + (hires - leavers) * i)); return HX.lines(['Dec','Jan','Feb','Mar','Apr','May','Jun'], [['Headcount',data]]) + `<p style="margin-top:8px">Projected in June: <b>${data[6]}</b> people</p>`; };
I.plan = (v, el) => { if (el.dataset.k === 'h') hires = +v; else leavers = +v; $('#p-' + el.dataset.k).textContent = v; $('#fc').innerHTML = forecast(); };
A.export = () => { const csv = 'ID,Name,Role,Department,Location\n' + S.people.map(p => [p.id,p.name,p.role,p.dept,p.loc].map(v => `"${String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'})); a.download = 'huptle-headcount.csv'; a.click(); URL.revokeObjectURL(a.href); audit('Headcount exported'); HX.save(); };
register({id:'analytics', group:'Insights and admin', icon:'pie', title:'People analytics', desc:'Dashboards, forecasting, headcount planning and benchmarks',
  actions: () => btn('Export CSV','export'),
  tabs:[
  ['Dashboard', () => { const depts = [...new Set(S.people.map(p => p.dept))], list = S.people.filter(p => dept === 'All' || p.dept === dept);
    const group = key => Object.entries(list.reduce((m,p) => (m[p[key]] = (m[p[key]]||0)+1, m), {}));
    return `<div class="toolbar"><select data-in="an-dept" aria-label="Department">${['All',...depts].map(d => `<option ${d===dept?'selected':''}>${esc(d)}</option>`).join('')}</select></div>
    <div class="grid g4">${stat('Headcount',list.length,'Active employees')}${stat('Attrition','9.4%','▼ 1.2 pts vs last year')}${stat('Time to hire','34 days','Target 30')}${stat('Avg monthly salary',HX.money(list.reduce((a,p) => a+p.pay,0)/(list.length||1)))}</div>
    <div class="grid g2">${card(dept === 'All' ? 'Headcount by department' : 'Headcount by location', HX.bars(group(dept === 'All' ? 'dept' : 'loc')))}${card('Hires and exits', HX.lines(['Jun','Jul','Aug','Sep','Oct','Nov'], [['Hires',[4,6,3,7,5,6]],['Exits',[2,1,3,2,2,1]]]), 'Company-wide')}</div>`; }],
  ['Workforce plan', () => card('Headcount scenario', `<div class="row"><span style="width:130px">Hires a month</span><span class="grow"><input type="range" min="0" max="20" value="${hires}" data-in="plan" data-k="h" aria-label="Hires a month"></span><b id="p-h">${hires}</b></div><div class="row"><span style="width:130px">Leavers a month</span><span class="grow"><input type="range" min="0" max="20" value="${leavers}" data-in="plan" data-k="l" aria-label="Leavers a month"></span><b id="p-l">${leavers}</b></div><div id="fc" style="max-width:720px">${forecast()}</div>`, 'Starts from a sample base of 240')],
  ['Risk and benchmarks', () => `<div class="grid g2">${card('Attrition risk by team', HX.hbars([['Sales',18],['Engineering',11],['Finance',7],['People',5]], v => v + '%'), 'Sample prediction')}${card('Benchmark', table(['Measure','Huptle','Sample market'], [['Attrition','9.4%','13%'],['Time to hire','34 days','41 days'],['Training hours','22','18'],['Engagement','76%','70%']].map(r => `<tr><td>${r[0]}</td><td><b>${r[1]}</b></td><td>${r[2]}</td></tr>`)))}</div>`],
]});

/* ---------- 15 Platform ---------- */
A.integ = i => { const x = S.integrations[i]; x[2] = !x[2]; audit(`${x[0]} ${x[2]?'connected':'disconnected'}`); done(`${x[0]} ${x[2]?'connected':'disconnected'}`); };
A.perm = a => { const [p,r] = a.split(':').map(Number); const row = S.perms[p]; row[1][r] = row[1][r] ? 0 : 1; audit(`${S.roles[r]}: "${row[0]}" ${row[1][r]?'granted':'removed'}`); done(); };
A.ai = i => { const x = S.ai[i]; x[2] = !x[2]; audit(`${x[0]} turned ${x[2]?'on':'off'}`); done(); };
I.currency = v => { if (v === S.currency) return; S.currency = v; done('Currency updated'); };
A.reset = () => { if (confirm('Reset all demo data? Your changes in this prototype will be lost.')) { localStorage.removeItem('huptle-hrms-v1'); location.reload(); } };
register({id:'platform', group:'Insights and admin', icon:'shield', title:'Platform and security', desc:'Integrations, access control, data protection and AI controls', tabs:[
  ['Integrations', () => `<div class="grid g3">${S.integrations.map((x,i) => `<div class="card"><h3>${x[0]}<span class="sub">${toggle(x[2],'integ',i,x[0])}</span></h3><p class="muted">${x[1]}</p>${x[2] ? pill('● Connected','good') : pill('○ Not connected')}</div>`).join('')}</div>`],
  ['Roles and access', () => card('Permission matrix', `<div class="tablewrap"><table class="matrix"><thead><tr><th>Permission</th>${S.roles.map(r => `<th>${r}</th>`).join('')}</tr></thead><tbody>${S.perms.map(([n,v],p) => `<tr><td>${n}</td>${v.map((on,r) => `<td><input type="checkbox" ${on?'checked':''} ${r===0?'disabled':''} data-act="perm" data-arg="${p}:${r}" aria-label="${S.roles[r]}: ${n}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`, 'Admin access is fixed')],
  ['AI governance', () => card('AI controls', S.ai.map((x,i) => `<div class="row"><span class="grow"><b>${x[0]}</b><small>${x[1]}</small></span>${toggle(x[2],'ai',i,x[0])}</div>`).join(''))],
  ['Settings and audit', () => `<div class="grid g2">${card('Configuration', `<label class="f">Currency<select data-in="currency">${['₹','AED','SAR','$'].map(c => `<option ${c===S.currency?'selected':''}>${c}</option>`).join('')}</select></label>${btn('Reset demo data','reset','','danger')}`)}${card('Audit log', S.audit.map(a => `<div class="row">${esc(a)}</div>`).join(''))}</div>`],
]});
})();
