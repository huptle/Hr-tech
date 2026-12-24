/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* Home, 1 Core HR, 2 Talent acquisition, 3 Transitions, 4 Time, 5 Leave */
(() => {
const {S,ui,$,esc,money,person,av,who,pill,bar,stat,card,table,btn,open,close,toast,form,register,actions:A,inputs:I,refresh,done} = HX;
const pending = list => list.filter(x => x.status === 'Pending').length;

/* ---------- clock (shared by Home and Attendance) ---------- */
const elapsed = () => { if (!S.clockedAt) return '00:00:00'; const s = Math.floor((Date.now() - S.clockedAt) / 1000); return [s/3600, s%3600/60, s%60].map(n => String(Math.floor(n)).padStart(2,'0')).join(':'); };
setInterval(() => document.querySelectorAll('.js-timer').forEach(e => e.textContent = elapsed()), 1000);
const hhmm = d => d.toTimeString().slice(0,5);
A.punch = () => {
  if (!S.clockedAt) { S.clockedAt = Date.now(); return done('Clocked in at ' + hhmm(new Date())); }
  const mins = Math.round((Date.now() - S.clockedAt) / 60000);
  S.punches.push([new Date().toDateString().slice(0,10), hhmm(new Date(S.clockedAt)), hhmm(new Date()), `${Math.floor(mins/60)}h ${String(mins%60).padStart(2,'0')}m`]);
  S.clockedAt = null; done('Clocked out');
};
const clockBox = () => `<div class="clock"><span class="time js-timer">${elapsed()}</span>${btn(S.clockedAt ? 'Clock out' : 'Clock in','punch')}</div>`;

register({id:'home', group:'Overview', icon:'home', title:'Home', desc:'Your day at a glance', tabs:[['Home', () => {
  const hours = new Date().getHours(), greet = hours < 12 ? 'Good morning' : hours < 17 ? 'Good afternoon' : 'Good evening';
  const approvals = [['Leave requests', pending(S.leaves), 'leave:1'], ['Expense claims', pending(S.claims), 'expenses:0'], ['Trip requests', pending(S.trips), 'expenses:1'], ['Open HR tickets', S.tickets.filter(t => t.status !== 'Resolved').length, 'service:1']];
  return `<div class="card hero"><div><h2>${greet}, ${esc(person(S.me).name.split(' ')[0])}</h2><p>${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</p></div>${clockBox()}</div>
  <div class="grid g4">${approvals.map(([k,v,to]) => `<button class="card stat hover" data-act="go" data-arg="${to}"><div class="k">${k}</div><div class="v">${v}</div><div class="d">Review →</div></button>`).join('')}</div>
  ${card('Waiting for you', waiting(), 'Approve or reject without leaving this page', 'mb')}
  <div class="grid g21">${card('Quick actions', `<div class="toolbar">${btn('Apply for leave','leave-new','','pri')}${btn('Claim expense','claim-new')}${btn('View payslip','payslip',S.me)}${btn('Raise ticket','ticket-new')}${btn('Give recognition','kudos-new')}</div>
    <h3 style="margin-top:12px">Goal progress</h3>${S.goals.map(g => `<div class="row"><span class="grow">${esc(g.t)}${bar(g.p)}</span><b>${g.p}%</b></div>`).join('')}`)}
  ${card('Announcements', S.announcements.map((a,i) => `<div class="row"><span class="grow"><b>${esc(a.t)}</b><small>${esc(a.b)} · ${a.d}</small></span>${a.ack ? pill('Read','good') : btn('Mark read','ann-ack',i,'sm')}</div>`).join(''))}</div>`;
}]]});
const waiting = () => {
  const items = [
    ...S.leaves.filter(l => l.status === 'Pending').map(l => [person(l.emp).name, `${l.type} leave · ${l.days} day(s) from ${l.from}`, `leave-set|${l.id}:Approved`, `leave-set|${l.id}:Rejected`]),
    ...S.claims.filter(c => c.status === 'Pending').map(c => [person(c.emp).name, `${c.cat} claim · ${money(c.amt)} · ${c.note}`, `claim-set|${c.id}:Approved`, `claim-set|${c.id}:Rejected`]),
    ...S.trips.map((t,i) => [t,i]).filter(([t]) => t.status === 'Pending').map(([t,i]) => [t.who, `Trip to ${t.to} on ${t.when}`, `trip-ok|${i}`]),
  ];
  return items.map(([n,sub,yes,no]) => `<div class="row swipe"><span class="grow">${who(n,sub)}</span>${no ? btn('Reject','quick',no,'sm danger') : ''}${btn('✓ Approve','quick',yes,'sm pri')}</div>`).join('') || '<div class="empty">No pending approvals.</div>';
};
A.quick = (spec, el) => {
  const [name, arg] = spec.split('|'), row = el.closest('.row,.cell');
  if (row.classList.contains('leaving')) return;
  row.classList.add('leaving', name === 'trip-ok' || arg.endsWith('Approved') ? 'yes' : 'no');
  setTimeout(() => A[name](arg), 260);
};
HX.home = {waiting, elapsed};
A['ann-ack'] = i => { S.announcements[i].ack = true; done(); };

/* ---------- 1 Core HR ---------- */
/* NUI-2: Core HR reads live employees from Frappe HR (S.staff, loaded by api.js) instead of sample people */
const staff = () => S.staff || [];
const liveErr = () => S.liveError ? card('Employees', `<p class="muted">Could not load employees: ${esc(S.liveError)}</p>`) : '';
const people = () => staff().filter(p => (ui.dept === 'All' || p.dept === ui.dept) && (p.name + p.role + p.loc).toLowerCase().includes(ui.q.toLowerCase()));
const rows = () => table(['Employee','Department','Location','Manager','ID'], people().map(p => `<tr tabindex="0" data-act="profile" data-arg="${esc(p.id)}"><td>${who(p.name,p.role)}</td><td>${pill(p.dept)}</td><td>${esc(p.loc)}</td><td>${p.mgr ? esc(person(p.mgr).name) : '—'}</td><td class="muted">${esc(p.id)}</td></tr>`) /* NUI-2: ids come from the server, so escape them */);
I['emp-q'] = (v, el, type) => { if (type === 'change') return; /* NUI-2: redrawing on blur ate the first click on a row */ ui.q = v; $('#emp-rows').innerHTML = rows(); };
I['emp-dept'] = v => { ui.dept = v; $('#emp-rows').innerHTML = rows(); };
/* NUI-59: salary from the latest salary structure assignment (S.comp, loaded for people with salary access and for yourself) */
const salaryOf = id => ((S.comp && S.comp.people) || []).find(x => x.emp === id) || null;
const mayDo = perm => !HX.can || HX.can(perm);
A.profile = id => { const p = person(id), isStaff = staff().some(x => x.id === id), reports = (isStaff ? staff() : S.people).filter(x => x.mgr === id), sal = salaryOf(id); /* NUI-2 */
  open(`<div class="who">${av(p.name,true)}<span><b style="font-size:18px">${esc(p.name)}</b><small>${esc(p.role)} · ${esc(p.id)}</small></span></div>
  <div style="margin:16px 0">${[['Department',p.dept],['Location',p.loc || 'Not set'],['Manager',p.mgr ? person(p.mgr).name : '—'],['Work email',isStaff ? (p.email || '—') : p.name.toLowerCase().replace(' ','.') + '@example.com'],...(isStaff ? [['Personal email',p.personal || '—'],['Mobile',p.phone || '—'],['Date of joining',p.joined || '—'],['Company',p.company || '—']] : []),['Annual salary',sal ? money(sal.base*12) : 'Not assigned yet']] /* NUI-59 */ /* NUI-2 */.map(([k,v]) => `<div class="row"><span class="grow muted">${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
  ${reports.length ? `<h3>Direct reports</h3>${reports.map(r => `<div class="row">${who(r.name,r.role)}</div>`).join('')}` : ''}
  <div class="foot">${isStaff ? '' : btn('Payslip','payslip',id)}${isStaff && mayDo('edit') ? btn('Edit details','emp-edit',id) : ''}${isStaff && mayDo('salary') ? btn(sal ? 'Revise salary' : 'Assign salary','sal-assign',id) : ''}${btn('Generate letter','letter-for',id,'pri')}</div>`, 'drawer'); }; /* NUI-2: payslips are not connected yet */
/* NUI-2: "Add employee" creates the record in Frappe HR (fields Frappe requires: name, gender, birth and joining dates) */
/* NUI-59: work email required (suggested from the name and the company's email domain), personal email, mobile,
   work location, and the date of birth as day / month / year lists so an old year is quick to pick */
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const slugName = v => String(v || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');
const fieldF = (label, input, wide) => `<label class="f${wide ? ' span2' : ''}">${label}${input}</label>`;
const selF = (n, list, blank, val) => `<select name="${n}">${blank ? `<option value="">${blank}</option>` : ''}${list.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
const locF = (branches, val) => `<input name="branch" maxlength="140" list="loc-list" placeholder="City or office, e.g. Bengaluru" value="${esc(val || '')}"><datalist id="loc-list">${branches.map(b => `<option value="${esc(b)}">`).join('')}</datalist>`;
A['emp-new'] = async () => {
  let o;
  try { o = await HuptleAPI.get('/api/v1/core/options'); } catch (e) { return toast(e.message); }
  const y0 = new Date().getFullYear(), years = Array.from({length: 66}, (_, i) => y0 - 15 - i);
  const dob = `<span class="dob">${selF('dob_d', Array.from({length: 31}, (_, i) => i + 1), 'Day')}${selF('dob_m', MONTHS.map((m, i) => [i + 1, m]), 'Month')}${selF('dob_y', years, 'Year')}</span>`;
  const hint = o.emailDomain ? `Suggested from the name and your company's domain (@${esc(o.emailDomain)}). Change it if needed.` : 'They sign in to Huptle with this email.';
  open(`<h2>Add employee</h2><form id="empform" class="empform">
    ${fieldF('First name', '<input name="first_name" required maxlength="140" autocomplete="off">')}${fieldF('Last name', '<input name="last_name" maxlength="140" autocomplete="off">')}
    ${fieldF('Gender', selF('gender', o.genders))}${fieldF('Date of birth', dob)}
    ${fieldF('Work email', `<input name="company_email" type="email" required maxlength="140" autocomplete="off"><small class="muted">${hint}</small>`, true)}
    ${fieldF('Personal email', '<input name="personal_email" type="email" maxlength="140" autocomplete="off">')}${fieldF('Mobile number', '<input name="cell_number" type="tel" maxlength="20" placeholder="+91 98765 43210" autocomplete="off">')}
    ${fieldF('Date of joining', `<input name="date_of_joining" type="date" required value="${new Date().toISOString().slice(0,10)}">`)}${fieldF('Work location', locF(o.branches || []))}
    ${fieldF('Designation', selF('designation', o.designations, '— Not set —'))}${fieldF('Department', selF('department', o.departments.map(d => [d.value, d.label + (o.companies.length > 1 ? ' · ' + d.company : '')]), '— Not set —'))}
    ${fieldF('Reports to', selF('reports_to', staff().map(p => [p.id, `${p.name} (${p.id})`]), '— Nobody —'))}${o.companies.length > 1 ? fieldF('Company', selF('company', o.companies)) : ''}
    <div class="foot span2"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Add</button></div></form>`);
  const form = $('#empform'), mail = form.company_email;
  let typed = false;
  mail.addEventListener('input', () => { typed = !!mail.value; });
  const suggest = () => { if (typed || !o.emailDomain) return; const f = slugName(form.first_name.value), l = slugName(form.last_name.value); mail.value = f ? `${f}${l ? '.' + l : ''}@${o.emailDomain}` : ''; };
  form.first_name.addEventListener('input', suggest); form.last_name.addEventListener('input', suggest);
  form.onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form)), d = +fd.dob_d, m = +fd.dob_m, y = +fd.dob_y;
    if (!d || !m || !y) return toast('Choose the day, month and year of birth');
    if (new Date(Date.UTC(y, m - 1, d)).getUTCMonth() !== m - 1) return toast(`${MONTHS[m - 1]} ${y} has no day ${d}`);
    fd.date_of_birth = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; delete fd.dob_d; delete fd.dob_m; delete fd.dob_y;
    const email = String(fd.company_email || '').trim().toLowerCase(), dup = staff().find(p => String(p.email || '').toLowerCase() === email);
    if (dup) return toast(`${dup.name} already uses this work email`);
    const b = form.querySelector('.btn.pri'); b.disabled = true;
    try {
      const r = await HuptleAPI.post('/api/v1/employees', fd);
      await HuptleAPI.loadStaff(); close(); refresh(); toast(`Employee ${r.id} added${r.leave ? ". " + r.leave : ""}`); /* NUI-58 */
    } catch (err) { b.disabled = false; toast(err.message); }
  };
};
/* NUI-59: HR edits an employee's work location and contact details */
A['emp-edit'] = async id => {
  const p = person(id); let o = {branches: []};
  try { o = await HuptleAPI.get('/api/v1/core/options'); } catch (e) { /* the location list is only a convenience */ }
  open(`<h2>Edit ${esc(p.name)}</h2><form id="empedit">
    ${fieldF('Work location', locF(o.branches || [], p.loc))}
    ${fieldF('Personal email', `<input name="personal_email" type="email" maxlength="140" value="${esc(p.personal || '')}">`)}
    ${fieldF('Mobile number', `<input name="cell_number" type="tel" maxlength="20" value="${esc(p.phone || '')}">`)}
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Save</button></div></form>`);
  $('#empedit').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { await HuptleAPI.patch('/api/v1/employees', {id, ...Object.fromEntries(new FormData(e.target))}); await HuptleAPI.loadStaff(); close(); refresh(); toast('Details saved'); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
/* NUI-59: assign or revise salary (a salary structure assignment in the HR backend) */
A['sal-assign'] = id => {
  const p = person(id), sal = salaryOf(id), structs = (S.comp && S.comp.structures) || [];
  if (!structs.length) return toast('No active salary structure for this company yet. Create one in the HR backend first.');
  const today = new Date().toISOString().slice(0, 10), from = sal ? today : (p.joined && p.joined > today.slice(0, 8) + '01' ? p.joined : today.slice(0, 8) + '01');
  open(`<h2>${sal ? 'Revise' : 'Assign'} salary · ${esc(p.name)}</h2><form id="salform">
    ${sal ? `<p class="muted">Current: ${money(sal.base)} a month on ${esc(sal.structure)}, from ${esc(sal.from)}. The new salary applies from the date you choose.</p>` : ''}
    ${fieldF('Salary structure', selF('structure', structs, '', sal ? sal.structure : structs[0]))}
    ${fieldF('Monthly base salary (₹)', `<input name="base" type="number" min="1" step="any" required value="${sal ? sal.base : ''}">`)}
    <p class="muted" id="sal-year"></p>
    ${fieldF('Applies from', `<input name="from" type="date" required value="${from}" ${p.joined ? `min="${esc(p.joined)}"` : ''}>`)}
    <div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Save</button></div></form>`);
  const f = $('#salform'), yr = () => { $('#sal-year').textContent = +f.base.value > 0 ? `Annual base ${money(f.base.value * 12)}` : ''; };
  f.base.addEventListener('input', yr); yr();
  f.onsubmit = async e => {
    e.preventDefault(); const b = f.querySelector('.btn.pri'); b.disabled = true;
    try { await HuptleAPI.post('/api/v1/comp', {employee: id, ...Object.fromEntries(new FormData(f))}); S.comp = await HuptleAPI.get('/api/v1/comp'); close(); refresh(); toast(`Salary saved for ${p.name}`); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
const closed = new Set();
const reports = id => staff().filter(x => x.mgr === id); /* NUI-2 */
const under = id => reports(id).reduce((n,k) => n + 1 + under(k.id), 0);
/* top-down tree; a team with no managers inside it is stacked in one column to save width */
const tree = id => { const p = person(id), kids = reports(id), shut = closed.has(id), stacked = kids.every(k => !reports(k.id).length);
  return `<li><div class="org-node ${p.mgr ? '' : 'top'}"><button class="org-card" data-act="profile" data-arg="${esc(id)}">${who(p.name,p.role)}<span class="org-dept">${esc(p.dept)}${kids.length ? ` · ${under(id)} in team` : ''}</span></button>
    ${kids.length ? `<button class="org-tog" data-act="tree" data-arg="${esc(id)}" aria-expanded="${!shut}" aria-label="${shut ? 'Show' : 'Hide'} reports of ${esc(p.name)}">${shut ? '+' + kids.length : '−'}</button>` : ''}</div>
    ${kids.length && !shut ? `<ul class="${stacked ? 'stack' : ''}">${kids.map(k => tree(k.id)).join('')}</ul>` : ''}</li>`; };
/* NUI-59: "Collapse all" closes every team, top level included, so it works for flat organisations too; a large
   organisation opens with two levels showing; zoom out or fit the chart to the screen */
A['tree-all'] = mode => { closed.clear(); if (mode === 'shut') staff().filter(p => reports(p.id).length).forEach(p => closed.add(p.id)); refresh(); };
let orgZoom = 1, orgReady = false;
const orgStart = () => { if (orgReady || !staff().length) return; orgReady = true; if (staff().length > 12) staff().filter(p => p.mgr && reports(p.id).length).forEach(p => closed.add(p.id)); };
const setZoom = z => { orgZoom = Math.round(Math.min(1.5, Math.max(0.3, z)) * 100) / 100; const box = $('.org'); if (box) box.style.setProperty('--z', orgZoom); const l = $('#org-z'); if (l) l.textContent = Math.round(orgZoom * 100) + '%'; };
A['org-zoom'] = v => {
  if (v !== 'fit') return setZoom(orgZoom + (v === 'in' ? 0.1 : -0.1));
  const box = $('.org'), ul = box && box.firstElementChild; if (!ul) return;
  setZoom(1); /* measure at full size, then shrink to fit */
  const natural = [...ul.children].reduce((w, li) => w + li.offsetWidth, 0);
  setZoom(natural ? Math.min(1, (box.clientWidth - 12) / natural) : 1);
};
A.tree = id => { closed.has(id) ? closed.delete(id) : closed.add(id); refresh(); };
let letter = {type:'Experience letter', emp:null};
/* NUI-59: letters are templates with placeholders. Each company can change the wording of a letter or add its own
   letter types (kept on the Huptle server per company, as "letter" records); otherwise the standard wording is used. */
const LETTER_DEFAULTS = {
  'Experience letter': `{company}\n\nDate: {date}\n\nEXPERIENCE LETTER\n\nTo whom it may concern,\n\nThis is to certify that {name} (Employee ID {id}) has been working with {company} since {joining_date} as {designation} in the {department} department, based at our {location} office.\n\nDuring this time {first_name} has shown dedication and professionalism, and has been a valued member of the team.\n\nThis letter is issued at the request of the employee.\n\nFor {company},\n\n\nAuthorised signatory`,
  'Salary certificate': `{company}\n\nDate: {date}\n\nSALARY CERTIFICATE\n\nTo whom it may concern,\n\nThis is to certify that {name} (Employee ID {id}) is employed with {company} as {designation} in the {department} department since {joining_date}.\n\nSalary details:\nMonthly base salary: {monthly_salary}\nAnnual base salary: {annual_salary}\n\nThis certificate is issued at the request of the employee for official purposes, without any liability on the part of the company.\n\nFor {company},\n\n\nAuthorised signatory`,
  'Address proof letter': `{company}\n\nDate: {date}\n\nADDRESS PROOF LETTER\n\nTo whom it may concern,\n\nThis is to confirm that {name} (Employee ID {id}) is employed with {company} as {designation} and works from our {location} office since {joining_date}.\n\nThis letter is issued at the request of the employee.\n\nFor {company},\n\n\nAuthorised signatory`,
  'Employment verification letter': `{company}\n\nDate: {date}\n\nEMPLOYMENT VERIFICATION\n\nTo whom it may concern,\n\nThis is to confirm that {name} (Employee ID {id}) is currently employed with {company}.\n\nDesignation: {designation}\nDepartment: {department}\nDate of joining: {joining_date}\nWork location: {location}\nReporting manager: {manager}\nWork email: {work_email}\n\nFor any further verification, please contact the HR team.\n\nFor {company},\n\n\nAuthorised signatory`,
  'No objection certificate': `{company}\n\nDate: {date}\n\nNO OBJECTION CERTIFICATE\n\nTo whom it may concern,\n\nThis is to certify that {name} (Employee ID {id}) is employed with {company} as {designation} since {joining_date}.\n\nThe company has no objection to {first_name} [state the purpose, for example travelling abroad for personal reasons from ___ to ___]. {first_name} will continue in employment with us on return.\n\nFor {company},\n\n\nAuthorised signatory`,
};
const LETTER_FIELDS = [['name','Full name'],['first_name','First name'],['id','Employee ID'],['designation','Designation'],['department','Department'],['location','Work location'],['company','Company'],['date','Today\'s date'],['joining_date','Date of joining'],['manager','Reporting manager'],['work_email','Work email'],['monthly_salary','Monthly base salary'],['annual_salary','Annual base salary']];
const savedLetters = () => ((S.dev && S.dev.letter) || []);
const letterTypes = () => [...new Set([...Object.keys(LETTER_DEFAULTS), ...savedLetters().map(r => r.type)])];
const letterTemplate = type => (savedLetters().find(r => r.type === type) || {}).body || LETTER_DEFAULTS[type] || '';
const longDate = d => d ? new Date(String(d).slice(0, 10) + 'T00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'}) : '';
const letterValues = p => { const sal = salaryOf(p.id);
  return {name: p.name, first_name: String(p.name || '').split(' ')[0], id: p.id, designation: p.role, department: p.dept === 'No department' ? '' : p.dept, location: p.loc,
    company: p.company || (S.live && S.live.user && S.live.user.company) || '', date: longDate(new Date().toISOString()), joining_date: longDate(p.joined), manager: p.mgr ? person(p.mgr).name : '',
    work_email: p.email, monthly_salary: sal ? money(sal.base) : '', annual_salary: sal ? money(sal.base * 12) : ''}; };
const fillLetter = (tpl, p) => { const v = letterValues(p), label = Object.fromEntries(LETTER_FIELDS);
  return tpl.replace(/\{(\w+)\}/g, (m, k) => k in v ? (v[k] || `[${label[k].toLowerCase()} not set]`) : m); };
const letterText = () => { if (!staff().some(x => x.id === letter.emp)) letter.emp = staff()[0]?.id; if (!letter.emp) return 'No employees loaded yet.';
  if (!letterTypes().includes(letter.type)) letter.type = 'Experience letter';
  return fillLetter(letterTemplate(letter.type), person(letter.emp)); };
const letterPost = body => HuptleAPI.post('/api/v1/develop', body).then(async r => { try { S.dev = await HuptleAPI.get('/api/v1/develop'); } catch (e) { /* keep the old list */ } return r; });
/* edit the wording of a letter type, or add a new one (type = '' for a new type) */
A['letter-tpl'] = type => {
  const saved = savedLetters().find(r => r.type === type), isNew = !type;
  open(`<h2>${isNew ? 'New letter type' : 'Edit template · ' + esc(type)}</h2><form id="tplform">
    ${isNew ? fieldF('Letter name', '<input name="type" required maxlength="80" placeholder="e.g. Internship completion letter">') : ''}
    ${fieldF('Letter text', `<textarea name="body" rows="16" required maxlength="4000" style="font:13px/1.55 var(--mono, monospace)">${esc(isNew ? LETTER_DEFAULTS['Experience letter'] : letterTemplate(type))}</textarea>`)}
    <p class="muted" style="font-size:12.5px">Placeholders filled in for each employee: ${LETTER_FIELDS.map(([k, l]) => `<code title="${esc(l)}">{${k}}</code>`).join(' ')}</p>
    <div class="foot">${saved && LETTER_DEFAULTS[type] ? btn('Use standard text','letter-tpl-reset',saved.id) : ''}${saved && !LETTER_DEFAULTS[type] ? btn('Delete letter type','letter-tpl-reset',saved.id) : ''}<button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Save</button></div></form>`);
  $('#tplform').onsubmit = async e => {
    e.preventDefault(); const fd = Object.fromEntries(new FormData(e.target)), t = isNew ? String(fd.type || '').trim() : type;
    if (isNew && letterTypes().some(x => x.toLowerCase() === t.toLowerCase())) return toast('A letter with this name already exists');
    const b = e.target.querySelector('.btn.pri'); b.disabled = true;
    try { await letterPost({action: 'save', kind: 'letter', id: saved ? saved.id : '', data: {type: t, body: fd.body}}); letter.type = t; close(); refresh(); toast('Letter template saved'); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
};
A['letter-tpl-reset'] = async id => { try { await letterPost({action: 'remove', id}); close(); refresh(); toast('Template removed'); } catch (err) { toast(err.message); } };
I['letter-type'] = v => { letter.type = v; $('#letter').textContent = letterText(); const e = document.querySelector('[data-act=letter-tpl][data-arg]:not([data-arg=""])'); if (e) e.dataset.arg = v; };
I['letter-emp'] = v => { letter.emp = v; $('#letter').textContent = letterText(); };
A['letter-for'] = id => { letter.emp = id; close(); HX.go('core', 2); };
A['letter-copy'] = () => navigator.clipboard?.writeText(letterText()).then(() => toast('Letter copied'), () => toast('Could not copy'));
/* NUI-10: print the letter on its own page (choose "Save as PDF" in the print dialog for a PDF) */
A['letter-print'] = () => { const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print the letter');
  w.document.write(`<!doctype html><html><head><title>${esc(letter.type)}</title><style>body{font:15px/1.7 Georgia,serif;margin:25mm 22mm;color:#111}pre{white-space:pre-wrap;font:inherit}@page{margin:0}</style></head><body><pre>${esc(letterText())}</pre></body></html>`);
  w.document.close(); w.focus(); w.print(); };
A['policy-ack'] = i => { S.policies[i][3] = true; done('Acknowledgement recorded'); };

register({id:'core', group:'People', icon:'users', title:'Core HR', desc:'Employee records, organisation, policies and letters',
  actions: () => btn('+ Add employee','emp-new','','pri'),
  tabs:[
  ['Directory', () => liveErr() || card('Employees', `<div class="toolbar"><input data-in="emp-q" value="${esc(ui.q)}" placeholder="Search name, role, city" aria-label="Search employees"><select data-in="emp-dept" aria-label="Department">${['All',...new Set(staff().map(p => p.dept))].map(d => `<option ${d===ui.dept?'selected':''}>${esc(d)}</option>`).join('')}</select></div><div id="emp-rows">${rows()}</div>`, staff().length + ' people')],
  ['Org chart', () => (orgStart(), liveErr() || card('Reporting structure', `<div class="toolbar">${btn('Expand all','tree-all','open','sm')}${btn('Collapse all','tree-all','shut','sm')}<span class="org-zoom">${btn('−','org-zoom','out','sm')}<b id="org-z">${Math.round(orgZoom * 100)}%</b>${btn('+','org-zoom','in','sm')}${btn('Fit to screen','org-zoom','fit','sm')}</span><span class="muted">Select a person to open their record</span></div>
    <div class="org" style="--z:${orgZoom}"><ul>${staff().filter(p => !p.mgr).map(p => tree(p.id)).join('')}</ul></div>`, `${staff().length} people`))],
  ['Letters', () => liveErr() || `<div class="grid g2">${card('Generate a letter', `<label class="f">Letter type<select data-in="letter-type">${letterTypes().map(t => `<option ${t===letter.type?'selected':''}>${esc(t)}</option>`).join('')}</select></label><label class="f">Employee<select data-in="letter-emp">${staff().map(p => `<option value="${esc(p.id)}" ${p.id===letter.emp?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>${btn('Copy text','letter-copy')}${btn('Print / save as PDF','letter-print','','pri')}${mayDo('edit') ? `<p class="muted" style="margin-top:14px">Your company's wording: ${btn('Edit this template','letter-tpl',letter.type,'sm')}${btn('+ New letter type','letter-tpl','','sm')}</p>` : ''}`)}<div class="letter" id="letter">${esc(letterText())}</div></div>`],
  ['Policies and SOPs', () => card('Documents', table(['Document','Type','Version','Your status'], S.policies.map((p,i) => `<tr><td><b>${p[0]}</b></td><td>${pill(p[1])}</td><td>${p[2]}</td><td>${p[3] ? pill('Acknowledged','good') : btn('Acknowledge','policy-ack',i,'sm')}</td></tr>`)))],
]});

/* ---------- 2 Talent acquisition ---------- */
let roleFilter = 'All';
const matchBar = s => `<div data-tip="Match score ${s}%">${bar(s)}</div>`;
A['role-filter'] = r => { roleFilter = r; refresh(); };
A['drop-cand'] = (id, stage) => { const c = S.candidates.find(x => x.id === id); if (c.stage !== stage) { c.stage = stage; done(`${c.name} moved to ${stage}`); } else refresh(); };
A.cand = id => { const c = S.candidates.find(x => x.id === id);
  open(`<div class="who">${av(c.name,true)}<span><b style="font-size:18px">${esc(c.name)}</b><small>${esc(c.role)} · via ${esc(c.source)}</small></span></div>
  <p style="margin:16px 0 4px">Match score <b>${c.score}%</b></p>${bar(c.score)}
  <label class="f" style="margin-top:16px">Stage<select data-in="cand-stage" data-id="${c.id}">${S.stages.map(s => `<option ${s===c.stage?'selected':''}>${s}</option>`).join('')}</select></label>
  <label class="f">Interview notes<textarea rows="4" data-in="cand-note" data-id="${c.id}" placeholder="Add your notes">${esc(c.note)}</textarea></label>
  <div class="foot">${btn('Schedule interview','interview',c.id)}${btn('Prepare offer','offer',c.id,'pri')}</div>`, 'drawer'); };
I['cand-stage'] = (v, el) => { S.candidates.find(x => x.id === el.dataset.id).stage = v; HX.save(); refresh(); };
I['cand-note'] = (v, el) => { S.candidates.find(x => x.id === el.dataset.id).note = v; HX.save(); };
A.interview = id => { const c = S.candidates.find(x => x.id === id); form('Schedule interview with ' + esc(c.name), [['date','Date','date'],['time','Time','time'],['panel','Interviewer',S.people.map(p => p.name)]], v => { c.stage = 'Interview'; toast(`Interview set for ${v.date} at ${v.time}`); }, 'Schedule'); };
A.offer = id => { const c = S.candidates.find(x => x.id === id); form('Offer for ' + esc(c.name), [['ctc','Annual salary','number'],['join','Joining date','date']], () => { c.stage = 'Offer'; toast('Offer drafted'); }, 'Create offer'); };
A['req-new'] = () => form('New requisition', [['role','Role'],['dept','Department',['Engineering','Sales','People','Finance']],['n','Positions','number']], v => { S.reqs.push({role:v.role, dept:v.dept, n:+v.n, status:'Pending approval'}); toast('Requisition sent for approval'); });
A['req-approve'] = i => { S.reqs[i].status = 'Open'; done('Requisition approved'); };
A['cand-new'] = () => form('Add candidate', [['name','Name'],['role','Role',S.reqs.map(r => r.role)],['source','Source',['Referral','Job board','LinkedIn','Careers page','Agency']]], v => { S.candidates.push({id:'C'+Date.now(), name:v.name.trim() || 'Candidate', role:v.role, source:v.source, stage:'Applied', score:50 + v.name.length % 40, note:''}); }, 'Add');

register({id:'talent', group:'People', icon:'target', title:'Talent acquisition', desc:'Requisitions, pipeline, interviews and offers',
  actions: () => btn('Add candidate','cand-new') + btn('+ Requisition','req-new','','pri'),
  tabs:[
  ['Pipeline', () => { const list = S.candidates.filter(c => roleFilter === 'All' || c.role === roleFilter);
    return `<div class="toolbar">${['All',...new Set(S.candidates.map(c => c.role))].map(r => `<button class="chip ${r===roleFilter?'on':''}" data-act="role-filter" data-arg="${esc(r)}">${esc(r)}</button>`).join('')}<span class="muted">Drag cards between stages, or open one to change it</span></div>
    <div class="kanban">${S.stages.map(s => { const inStage = list.filter(c => c.stage === s); return `<div class="col" data-drop="${s}" data-kind="cand"><h4>${s}<span class="pill">${inStage.length}</span></h4>${inStage.map(c => `<button class="tile" draggable="true" data-drag="${c.id}" data-kind="cand" data-act="cand" data-arg="${c.id}"><b>${esc(c.name)}</b><div class="muted">${esc(c.role)}</div>${matchBar(c.score)}</button>`).join('')}</div>`; }).join('')}</div>`; }],
  ['Requisitions', () => card('Open positions', table(['Role','Department','Positions','Status',''], S.reqs.map((r,i) => `<tr><td><b>${esc(r.role)}</b></td><td>${esc(r.dept)}</td><td>${r.n}</td><td>${pill(r.status)}</td><td>${r.status !== 'Open' ? btn('Approve','req-approve',i,'sm') : ''}</td></tr>`)))],
  ['Talent pool', () => card('All candidates', table(['Candidate','Source','Stage','Match'], [...S.candidates].sort((a,b) => b.score - a.score).map(c => `<tr tabindex="0" data-act="cand" data-arg="${c.id}"><td>${who(c.name,c.role)}</td><td>${esc(c.source)}</td><td>${pill(c.stage)}</td><td style="width:180px">${matchBar(c.score)}</td></tr>`)), 'Ranked by match')],
]});

/* ---------- 3 Onboarding, transitions, offboarding ---------- */
let jf = 'All';
A['j-filter'] = t => { jf = t; refresh(); };
A['task-tick'] = a => { const [j,t] = a.split(':').map(Number); const task = S.journeys[j].tasks[t]; task[1] = task[1] ? 0 : 1; done(S.journeys[j].tasks.every(x => x[1]) ? `${S.journeys[j].name}: all tasks complete` : ''); };
A['journey-new'] = () => form('Start a journey', [['name','Employee name'],['type','Type',['Onboarding','Probation','Transfer','Exit']],['date','Target date','date']], v => {
  const tasks = {Onboarding:['Collect documents','Create system access','Assign equipment','Induction'],Probation:['Manager review','Self review','Confirmation letter'],Transfer:['Approve transfer','Update records','Handover'],Exit:['Accept resignation','Knowledge transfer','Clearances','Exit interview']}[v.type];
  S.journeys.push({name:v.name, type:v.type, date:new Date(v.date).toLocaleDateString('en-GB',{day:'numeric',month:'short'}), tasks:tasks.map(t => [t,0])}); }, 'Start');
register({id:'transitions', group:'People', icon:'door', title:'Onboarding and exits', desc:'Pre-boarding, probation, transfers and clearance',
  actions: () => btn('+ Start journey','journey-new','','pri'),
  tabs:[['Journeys', () => `<div class="toolbar">${['All','Onboarding','Probation','Transfer','Exit'].map(t => `<button class="chip ${t===jf?'on':''}" data-act="j-filter" data-arg="${t}">${t}</button>`).join('')}</div>
    <div class="grid g2">${S.journeys.map((j,ji) => { if (jf !== 'All' && j.type !== jf) return ''; const pct = Math.round(j.tasks.filter(t => t[1]).length / j.tasks.length * 100);
      return card(who(j.name, `${j.type} · due ${j.date}`), `${bar(pct)}${j.tasks.map((t,ti) => `<label class="row"><input type="checkbox" ${t[1]?'checked':''} data-act="task-tick" data-arg="${ji}:${ti}"><span class="grow ${t[1]?'done':''}">${esc(t[0])}</span></label>`).join('')}`, pct === 100 ? pill('Complete','good') : pct + '%'); }).join('') || '<div class="empty">No journeys of this type</div>'}</div>`]]});

/* ---------- 4 Time and attendance ---------- */
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], SHIFTS = ['M','E','N','O'], SNAME = {M:'Morning',E:'Evening',N:'Night',O:'Off'};
A.shift = a => { const [id,d] = a.split(':'); const r = S.roster[id]; r[d] = SHIFTS[(SHIFTS.indexOf(r[d]) + 1) % 4]; done(); };
register({id:'time', group:'Time and pay', icon:'clock', title:'Time and attendance', desc:'Punches, shift rosters, overtime and timesheets', tabs:[
  ['My attendance', () => `<div class="card hero"><div><h2>${S.clockedAt ? 'You are clocked in' : 'Not clocked in'}</h2><p>Mobile punch. Biometric devices sync through Integrations.</p></div>${clockBox()}</div>
    <div class="grid g21">${card('Timesheet', table(['Day','In','Out','Worked'], [...S.punches].reverse().slice(0,8).map(p => `<tr><td>${p[0]}</td><td>${p[1]}</td><td>${p[2]}</td><td><b>${p[3]}</b></td></tr>`)))}
    ${card('Overtime this month', HX.hbars([['Week 1',3],['Week 2',5.500],['Week 3',2],['Week 4',4]], v => v + ' h'), '14.5 h total')}</div>`],
  ['Shift roster', () => card('Week of 7 December', `<div class="tablewrap"><table class="roster"><thead><tr><th>Employee</th>${DAYS.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${Object.entries(S.roster).map(([id,r]) => `<tr><td>${who(person(id).name, person(id).dept)}</td>${r.map((s,d) => `<td><button class="shift sh-${s}" data-act="shift" data-arg="${id}:${d}" data-tip="${SNAME[s]}: select to change" aria-label="${person(id).name} ${DAYS[d]} ${SNAME[s]}">${s}</button></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="toolbar" style="margin-top:14px">${SHIFTS.map(s => `<span><span class="pill sh-${s}">${s}</span> ${SNAME[s]}</span>`).join('')}</div>
    <h3 style="margin-top:8px">Coverage (people on shift)</h3>${HX.bars(DAYS.map((d,i) => [d, Object.values(S.roster).filter(r => r[i] !== 'O').length]))}`, 'Select a cell to cycle the shift')],
]});

/* ---------- 5 Leave ---------- */
const dayCount = (a,b) => { let n = 0; for (let d = new Date(a + 'T00:00Z'), end = new Date(b + 'T00:00Z'); d <= end; d.setUTCDate(d.getUTCDate()+1)) if (d.getUTCDay() % 6 && !S.holidays[d.toISOString().slice(0,10)]) n++; return n; };
A['leave-new'] = () => {
  form('Apply for leave', [['type','Leave type',Object.keys(S.leaveBal)],['from','From','date','2026-12-21'],['to','To','date','2026-12-23'],['reason','Reason','textarea']], v => {
    const days = dayCount(v.from, v.to), b = S.leaveBal[v.type];
    if (v.to < v.from) return 'The end date is before the start date';
    if (!days) return 'Those dates are all weekends or holidays';
    if (days > b.total - b.used) return `Only ${b.total - b.used} ${v.type} days left`;
    S.leaves.push({id:Date.now(), emp:S.me, type:v.type, from:v.from, to:v.to, days, reason:v.reason, status:'Pending'});
    toast(`Request for ${days} day(s) submitted`);
  });
  const f = $('#mform'), out = document.createElement('p'); out.className = 'muted'; f.querySelector('.foot').before(out);
  const calc = () => { const d = new FormData(f); const n = dayCount(d.get('from'), d.get('to')); out.textContent = `${n} working day(s). Weekends and holidays are excluded.`; };
  f.addEventListener('input', calc); calc();
};
A['leave-set'] = a => { const [id,status] = a.split(':'); const l = S.leaves.find(x => x.id == id); l.status = status; if (status === 'Approved' && l.emp === S.me) S.leaveBal[l.type].used += l.days; done(`${person(l.emp).name}: leave ${status.toLowerCase()}`); };
const calendar = () => { let cells = DAYS.map(d => `<b>${d}</b>`).join('') + '<span></span>';
  for (let d = 1; d <= 31; d++) { const iso = '2026-12-' + String(d).padStart(2,'0'), wd = new Date(iso + 'T00:00Z').getUTCDay(), hol = S.holidays[iso];
    const off = wd % 6 && !hol ? S.leaves.filter(l => l.status !== 'Rejected' && l.from <= iso && l.to >= iso) : [];
    cells += `<div class="day ${wd%6?'':'we'} ${hol?'hol':''}"><strong>${d}</strong>${hol ? `<span>${hol}</span>` : ''}${off.map(l => `<span data-tip="${esc(person(l.emp).name)}: ${l.type}, ${l.status}">${esc(person(l.emp).name.split(' ')[0])}${l.status==='Pending'?' ?':''}</span>`).join('')}</div>`; }
  return `<div class="tablewrap"><div class="cal" style="min-width:520px">${cells}</div></div>`; };
register({id:'leave', group:'Time and pay', icon:'calendar', title:'Leave and absence', desc:'Balances, approvals, holidays and encashment',
  badge: () => pending(S.leaves), actions: () => btn('+ Apply for leave','leave-new','','pri'),
  tabs:[
  ['My leave', () => `<div class="grid g4">${Object.entries(S.leaveBal).map(([k,b]) => `<div class="card stat"><div class="k">${k} leave</div><div class="v">${b.total-b.used}</div><div class="d">of ${b.total} days left</div>${bar((b.total-b.used)/b.total*100)}</div>`).join('')}</div>
    ${card('My requests', table(['Type','Dates','Days','Status'], S.leaves.filter(l => l.emp === S.me).map(l => `<tr><td>${l.type}</td><td>${l.from} to ${l.to}</td><td>${l.days}</td><td>${pill(l.status)}</td></tr>`)), `Encashable: ${S.leaveBal.Annual.total - S.leaveBal.Annual.used} annual days`)}`],
  ['Approvals', () => card('Team requests', table(['Employee','Type','Dates','Days','Reason','Decision'], S.leaves.filter(l => l.emp !== S.me).map(l => `<tr><td>${who(person(l.emp).name, person(l.emp).dept)}</td><td>${l.type}</td><td>${l.from} to ${l.to}</td><td>${l.days}</td><td>${esc(l.reason)}</td><td style="white-space:nowrap">${l.status === 'Pending' ? btn('Approve','leave-set',l.id+':Approved','sm pri') + ' ' + btn('Reject','leave-set',l.id+':Rejected','sm danger') : pill(l.status)}</td></tr>`)))],
  ['Team calendar', () => card('December 2026', calendar(), '? marks a pending request')],
]});
})();
