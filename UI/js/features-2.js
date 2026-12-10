/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* Modules 9-15. Names follow the product feature list. */
(() => {
const {L,B,T,D,C,G,X,K} = HX.def;
const F = HX.features;
const {S,esc,card,table,btn,who,pill,form,toast,save,refresh,actions:A} = HX;

/* AI score shown beside the human scores (sample figures) */
const SCORES = [['Arjun Rao','Release quality',4.0,4.2,4.1,3.2],['Arjun Rao','Mentoring',3.5,4.0,4.0,3.9],['Sara Thomas','Design delivery',4.5,4.3,4.3,4.4],['Lina Haddad','Sales target',3.8,3.5,3.6,4.4],['Vikram Shah','Test coverage',3.0,3.2,3.2,3.1]];
const scoreScreen = () => { const notes = S.fx.scoreNotes || {};
  return `${card('Quarter 3 · 2026', table(['Employee','KPI','Self','Manager','HR','AI','Gap','Reviewer note'], SCORES.map((r,i) => { const gap = r[5] - r[3];
    return `<tr><td>${who(r[0])}</td><td>${r[1]}</td><td>${r[2].toFixed(1)}</td><td><b>${r[3].toFixed(1)}</b></td><td>${r[4].toFixed(1)}</td><td>${r[5].toFixed(1)}</td><td class="${Math.abs(gap) >= .7 ? 'gap' : ''}">${gap > 0 ? '+' : ''}${gap.toFixed(1)}</td><td>${notes[i] ? esc(notes[i]) : Math.abs(gap) >= .7 ? btn('Explain gap','score-note',i,'sm') : '-'}</td></tr>`; })), 'The human score is the score of record')}
    <p class="muted" style="margin-top:12px">Highlighted rows differ by 0.7 or more. AI scores are sample figures: no model is connected yet.</p>`; };
A['score-note'] = i => { if (!HX.can('edit') && !HX.can('approve')) return toast('Your role cannot add reviewer notes');
  form(`Why do the scores differ for ${esc(SCORES[i][0])}?`, [['n','Reviewer note','textarea']], v => { S.fx.scoreNotes = {...S.fx.scoreNotes, [i]:v.n}; HX.log?.(`Score gap explained for ${SCORES[i][0]}`); }, 'Save note'); };

F('performance', [
  X('Goals, KPIs and OKRs', 'Goals and progress', 'performance:0'),
  X('Calibration and talent review', 'Nine-box calibration', 'performance:1'),
  L('Quarterly performance record (H7)', 'Targets and what was achieved each quarter', 'Employee|KPI|Target|Achieved|Status',
    'Arjun Rao|Release defects|under 5|4|On track;Lina Haddad|Quarterly sales|40 L|31 L|At risk;Sara Thomas|Screens shipped|12|14|Completed', 'On track,At risk,Completed', 'Add record', {self:true}),
  L('Self-evaluation (H7)', 'Rate your own quarter', 'KPI|Self rating (1-5)|What went well|Status',
    'Reduce time to hire|3.5|Referral drive worked|Draft;Engagement score|4.0|Pulse participation up|Submitted', 'Draft,Submitted', 'Add self rating', {self:true}),
  L('Manager evaluation (H7)', 'Manager ratings for the team', 'Employee|Rating (1-5)|Comment|Due date|Status',
    'Arjun Rao|4.2|Strong release quality|15 Dec|Submitted;Vikram Shah|-|-|15 Dec|Pending', 'Pending,Submitted', 'Add evaluation', {p:'approve'}),
  L('HR evaluation and overall score (H7)', 'HR rating and the weighted overall score', 'Employee|Self|Manager|HR|Overall|Status',
    'Arjun Rao|4.0|4.2|4.1|4.14|Pending sign-off;Sara Thomas|4.5|4.3|4.3|4.34|Signed off', 'Pending sign-off,Signed off', 'Add score', {p:'edit'}),
  K('AI score beside human score (H7)', 'An independent AI score next to the human ratings, with gaps highlighted', scoreScreen, {p:'approve'}),
  L('Continuous feedback and one-to-ones', 'Meetings, talking points and follow-ups', 'With|Topic|Date|Action item|Status',
    'Divya Iyer|Hiring plan|10 Dec|Share pipeline|Scheduled;Neha Kapoor|Team health|27 Nov|Review on-call load|Completed', 'Scheduled,Completed', 'New one-to-one', {self:true}),
  L('360-degree and peer feedback', 'Feedback from peers and reports', 'About|Reviewer|Relationship|Due date|Status',
    'Neha Kapoor|Arjun Rao|Direct report|18 Dec|Pending;Neha Kapoor|Priya Nair|Peer|18 Dec|Completed;Omar Farouk|Lina Haddad|Direct report|18 Dec|Pending', 'Pending,Completed', 'Request feedback'),
  L('Performance improvement plans', 'Plans, checkpoints and outcomes', 'Employee|Focus|Start date|Review date|Status',
    'Karan Malhotra|Pipeline hygiene|01 Nov|15 Jan|Active', 'Active,Passed,Extended,Closed', 'New plan', {p:'approve'}),
  L('Link to pay and promotion', 'Recommendations that follow from ratings', 'Employee|Overall rating|Increment|Promotion|Status',
    'Arjun Rao|4.14|11%|Lead Engineer|Pending;Sara Thomas|4.34|10%|-|Approved', 'Pending,Approved,Rejected', 'Add recommendation', {p:'salary'}),
  D('Performance analytics', 'Rating spread and review progress', 'Reviews complete|68%|Quarter 3;Average rating|3.9|Of 5;AI and human gaps|2|0.7 or more;Plans active|1|',
    [['bars','Rating distribution','1:0,2:1,3:3,4:6,5:2'], ['hbars','Review completion','Self:92,Manager:70,HR:41','%']], {p:'view'}),
]);

F('learning', [
  X('Learning management', 'Courses and progress', 'learning:0'),
  X('Certifications and licences', 'Expiry tracker', 'learning:1'),
  L('Training needs identification (H11)', 'Gaps found from quarterly performance, with proof after training', 'Employee|Gap|Source|Suggested course|Status',
    'Lina Haddad|Negotiation|Q3 sales KPI|Advanced negotiation|Pending;Vikram Shah|Test automation|Manager review|Automation basics|Enrolled;Arjun Rao|Mentoring|360 feedback|Giving useful feedback|Completed', 'Pending,Enrolled,Completed', 'Add need'),
  L('Mandatory and compliance training', 'Required courses and who is overdue', 'Course|Audience|Completed|Due date|Status',
    'Data privacy essentials|Everyone|83%|31 Dec|In progress;Anti-harassment awareness|Everyone|42%|15 Dec|In progress;Security awareness|Engineering|100%|30 Nov|Completed', 'In progress,Completed,Overdue', 'Assign course'),
  L('Training calendar and budget', 'Sessions, seats and spend', 'Session|Date|Seats|Cost|Status',
    'Leading first-time teams|14 Jan|12 of 15|60,000|Scheduled;Cloud workshop|22 Jan|8 of 10|90,000|Pending approval', 'Pending approval,Scheduled,Completed', 'Add session'),
  B('Content authoring', 'Courses being written', 'Outline,Drafting,Review,Published', 'Huptle product tour|6 modules|1;Interviewing well|4 modules|0;Expense policy|2 modules|3', 'New course'),
  G('AI tutor and coach', 'Ask about a topic and get a short study plan', 'What do you want to learn?', 'e.g. Giving difficult feedback', 'Beginner,Intermediate,Advanced',
    (t, level) => `${level} plan: ${t}\n\nWeek 1: Learn the basics and key terms\nWeek 2: Watch two examples and note what works\nWeek 3: Practise once with a colleague\nWeek 4: Apply it at work and ask for feedback`, {self:true}),
  L('Training effectiveness', 'Scores before and after training', 'Course|Learners|Before|After|Rating',
    'Giving useful feedback|8|2.9|3.8|4.6;Security awareness|11|64%|91%|4.2', '', 'Add result'),
  D('Learning analytics', 'Hours, completion and spend', 'Learning hours|142|This quarter;Completion|71%|Assigned courses;Budget used|₹ 3.2 L|Of ₹ 6 L;Certificates expiring|2|60 days',
    [['bars','Hours by month','Jul:18,Aug:22,Sep:31,Oct:40,Nov:36'], ['hbars','Completion by category','Compliance:78,Leadership:54,Skills:41','%']]),
]);

F('careers', [
  X('Skills inventory', 'Team skills matrix', 'careers:0'),
  X('Succession planning (H3)', 'Who is ready for key roles', 'careers:1'),
  X('Career paths and development plans (H3)', 'Your next steps', 'careers:2'),
  X('Internal mobility', 'Openings inside the company', 'careers:3'),
  X('Talent review and nine-box', 'Performance against potential', 'performance:1'),
  K('Employee talent profile (H6)', 'Experience, skills and achievements in one place', () => { const p = HX.person(S.me);
    return `<div class="grid g2">${card(who(p.name, p.role), [['Department',p.dept],['Location',p.loc],['Languages','English, Hindi'],['Open to moves','Yes, within India']].map(([k,v]) => `<div class="row"><span class="grow">${k}</span><b>${esc(v)}</b></div>`).join(''))}${card('Strengths', HX.hbars([['Leadership',90],['Hiring',84],['Data',68],['Negotiation',61]], v => v + '%'))}${card('Experience', ['HR Director · Huptle · 2023 to now','HR Manager · earlier employer · 2018 to 2023','HR Business Partner · 2014 to 2018'].map(x => `<div class="row">${x}</div>`).join(''))}${card('Achievements', ['Cut time to hire by 12 days','Launched manager training','Moved payroll checks to automation'].map(x => `<div class="row">${x}</div>`).join(''))}</div>`; }, {self:true}),
  G('Automatic resume generation (H6)', 'A resume built from the employee record', 'Anything to highlight?', 'e.g. Focus on hiring and engagement work', 'One page,Detailed,Internal application',
    (t, s) => { const p = HX.person(S.me); return `${p.name}\n${p.role}, ${p.dept} · ${p.loc}\n\nSummary\n${t}\n\nExperience\n• ${p.role}, Huptle (2023 to now)\n• HR Manager (2018 to 2023)\n\nSkills\nLeadership, hiring, people analytics\n\nFormat: ${s}`; }, {self:true}),
  L('Mentoring and coaching', 'Mentor pairs and sessions', 'Mentor|Mentee|Focus|Next session date|Status',
    'Neha Kapoor|Arjun Rao|Leadership|12 Dec|Active;Rahul Verma|Divya Iyer|People analytics|19 Dec|Active;Priya Nair|Joseph Mathew|Finance|-|Requested', 'Requested,Active,Completed', 'Request mentor', {self:true}),
  L('Retention and flight risk', 'Teams and people who may need attention. Sample signals only', 'Employee|Signal|Tenure|Last increment|Risk',
    'Lina Haddad|Below market pay|1.3 years|14 months|High;Vikram Shah|Low engagement|2.1 years|8 months|Medium;Sara Thomas|None|3 years|8 months|Low', 'High,Medium,Low', 'Add note', {p:'edit'}),
]);

F('engage', [
  X('Recognition and rewards', 'Recognition wall', 'engage:0'),
  X('Engagement and pulse surveys', 'Survey results by driver', 'engage:1'),
  L('Announcements and internal communication', 'Company messages and who has read them', 'Announcement|Audience|Sent date|Read|Status',
    'Annual day on 18 December|Everyone|28 Nov|74%|Published;Updated travel policy|Everyone|24 Nov|88%|Published;Office timings in Ramadan|Dubai|-|0%|Draft', 'Draft,Scheduled,Published', 'New announcement'),
  G('Celebration messages and templates (H8)', 'Personal messages for birthdays and milestones, sent by HR', 'Who and what are we celebrating?', 'e.g. Priya, five years at Huptle', 'Warm,Formal,Playful',
    (t, s) => s === 'Formal' ? `Dear colleague,\n\nOn behalf of Huptle, congratulations on this occasion: ${t}.\n\nWith best wishes,\nPeople team` : s === 'Playful' ? `Drumroll please!\n\n${t}. Cake is on us.\n\nCheers,\nThe People team` : `Hi there,\n\nWe are so glad to celebrate with you: ${t}.\nThank you for all you bring to the team.\n\nWarmly,\nThe People team`, {p:'edit'}),
  B('Social feed and community', 'Posts and interest groups', 'Idea,Open,Popular,Archived', 'Running club|18 members|2;Book circle|7 members|1;Sustainability ideas|3 members|0', 'New group', {self:true}),
  L('Wellbeing', 'Programmes and sign-ups', 'Programme|Type|Sign-ups|Start date|Status',
    'Counselling helpline|Confidential support|-|Ongoing|Active;Step challenge|Fitness|27|05 Jan|Open;Eye check camp|Health|14|12 Dec|Open', 'Open,Active,Closed', 'Add programme'),
  L('Anonymous reporting and whistleblowing', 'Reports with no name attached. Handled by people, not AI', 'Reference|Category|Received date|Handler|Status',
    'WB-0031|Conduct|18 Nov|Ethics committee|In review;WB-0027|Safety|02 Oct|Admin head|Closed', 'New,In review,Closed', 'Raise concern', {p:'', self:true, ask:{prefix:'WB', anonymous:true, fields:[['cat','Category',['Conduct','Safety','Fraud','Discrimination','Other']],['what','What happened?','textarea']], row:(ref, today, v) => [ref, v.cat, today, 'Unassigned', 'New']}}),
  L('Diversity and inclusion', 'Goals and employee groups', 'Goal|Measure|Target|Current|Status',
    'Women in leadership|Share of leaders|40%|33%|On track;Inclusive hiring panels|Panels with 2+ genders|90%|61%|At risk', 'On track,At risk,Completed', 'Add goal', {p:'view'}),
  L('Action planning', 'What teams will do about survey results', 'Action|Owner|Driver|Due date|Status',
    'Monthly career chats|Neha Kapoor|Growth|31 Jan|In progress;Publish pay bands|Priya Nair|Fairness|28 Feb|Pending', 'Pending,In progress,Done', 'New action'),
  D('Engagement analytics', 'Participation and scores over time', 'Engagement score|74|Target 85;Participation|81%|Last pulse;eNPS|+32|Up 5;Recognitions|46|This quarter',
    [['line','Engagement score','Q4,Q1,Q2,Q3','Score:66,69,71,74'], ['hbars','By driver','Manager:82,Growth:68,Pay:61,Wellbeing:73']], {p:'view'}),
]);

F('service', [
  X('HR chatbot (H9)', 'Ask HAi about leave, pay and policy', 'service:0'),
  X('Helpdesk and ticketing', 'Raise and track tickets', 'service:1'),
  C('Assistant that takes actions', 'Actions the assistant may do, always with your confirmation', ['Read actions=Check leave balance;Show holidays;Find a policy clause', 'Actions that need confirmation=Apply for leave;Request attendance correction;Generate a letter;Raise a ticket'], {p:'edit'}),
  L('Knowledge base', 'Articles that answer common questions', 'Article|Category|Views|Updated date|Status',
    'How to apply for leave|Leave|412|10 Nov|Published;Understanding your payslip|Payroll|356|02 Nov|Published;Claiming travel tickets|Travel|0|-|Draft', 'Draft,Published', 'New article'),
  B('Case management', 'Cases that need follow-up across teams', 'New,Investigating,Waiting,Closed', 'Pay dispute CS-12|Finance · High|1;Shift complaint CS-14|Operations|0;Certificate request CS-09|HR|3', 'New case', {p:'edit'}),
  L('Grievance and disciplinary', 'Confidential records handled by people', 'Reference|Type|Employee|Hearing date|Status',
    'GR-018|Grievance|Withheld|12 Dec|In review;DC-004|Disciplinary|Withheld|-|Open', 'Open,In review,Closed', 'Record case', {p:'edit'}),
  L('Harassment complaints', 'Restricted to the internal committee', 'Reference|Received date|Committee lead|Due date|Status',
    'IC-007|20 Nov|Committee chair|18 Feb|In review', 'New,In review,Closed', 'File complaint', {p:'', self:true, ask:{prefix:'IC', fields:[['what','What happened?','textarea']], row:(ref, today) => [ref, today, 'Committee chair', '-', 'New']}}),
  T('Voice and messaging channels', 'Where employees can reach HR', 'Web chat:1;Microsoft Teams:0;Slack:0;WhatsApp:0;Phone voice assistant:0', 'Reply language=English/Hindi/Arabic;Hand-off hours=9 to 6/24 hours', {p:'edit'}),
  G('Manager support', 'Help for tricky people conversations', 'What is the situation?', 'e.g. A strong performer is missing deadlines', 'Coaching,Checklist',
    (t, s) => s === 'Checklist' ? `Checklist: ${t}\n\n□ Gather two specific examples\n□ Choose a private time\n□ Ask before assuming\n□ Agree one next step and a date` : `For: ${t}\n\nOpen with what you have seen, not what you suspect. Ask what is getting in the way. Agree one change and when you will check in. Involve HR if there is a health or conduct concern.`, {p:'approve'}),
  D('Service analytics', 'Ticket volume and resolution', 'Open tickets|3|1 high priority;Average resolution|1.8 days|Target 2;Answered by assistant|46%|This month;Satisfaction|4.4|Of 5',
    [['bars','Tickets by category','Payroll:14,Leave:9,Letters:7,Benefits:5,Other:3'], ['line','Tickets per month','Jul,Aug,Sep,Oct,Nov','Raised:42,38,45,36,38;Resolved:40,39,41,37,35']], {p:'edit'}),
]);

/* analytics subjects share one shape */
const A1 = (name, desc, kpis, bars, hb) => D(name, desc, kpis, [['bars', ...bars], ['hbars', ...hb]]);
F('analytics', [
  X('Role-based dashboards', 'Headline measures', 'analytics:0'),
  X('Scenario modelling', 'Hiring and exit scenarios', 'analytics:1'),
  X('External benchmarking', 'Compare with sample market figures', 'analytics:2'),
  L('Standard report library', 'Ready-made reports', 'Report|Area|Format|Last run date|Status',
    'Headcount register|Core HR|CSV|01 Dec|Done;Leave balance|Leave|CSV|30 Nov|Done;PF contribution|Payroll|XLSX|15 Nov|Done;Attrition summary|Talent|PDF|-|Pending', 'Pending,Done', 'Run report'),
  L('Custom report builder', 'Pick fields and save your own report', 'Report name|Fields|Filter|Owner',
    'Gulf visa expiry|Name, visa, expiry|Country = UAE|Rahul Verma;Engineering cost|Name, grade, salary|Department = Engineering|Priya Nair', '', 'New report'),
  L('Scheduled reports and alerts', 'Reports sent on a schedule', 'Report|Recipients|Frequency|Next run date|Status',
    'Attendance summary|Managers|Weekly|07 Dec|Active;Headcount|Leadership|Monthly|01 Jan|Active;Expiry alerts|HR|Daily|11 Dec|Paused', 'Active,Paused', 'Schedule report'),
  G('Natural-language questions', 'Ask a question about your workforce in plain words', 'Your question', 'e.g. How many people joined in Engineering this year?', 'Answer,Answer with breakdown',
    (t, s) => { const by = S.people.reduce((m,p) => (m[p.dept] = (m[p.dept]||0)+1, m), {}); return `Question: ${t}\n\nHeadcount today is ${S.people.length}.${s !== 'Answer' ? '\n\n' + Object.entries(by).map(([d,n]) => `${d}: ${n}`).join('\n') : ''}\n\nThis demo answers with headcount only.`; }),
  G('Board-ready summaries', 'A short written summary for leadership', 'Topic or period', 'e.g. Quarter 3 people summary', 'Bullet points,Paragraph',
    (t, s) => s === 'Paragraph' ? `${t}\n\nHeadcount stands at ${S.people.length}. Attrition is 9.4%, down 1.2 points. Time to hire is 34 days against a target of 30. (Sample figures.)` : `${t}\n\n• Headcount: ${S.people.length}\n• Attrition: 9.4% (down 1.2 points)\n• Time to hire: 34 days (target 30)\n• Sample figures`),
  A1('Headcount and movement', 'Joiners, leavers and internal moves', 'Headcount|12|Today;Joiners|31|12 months;Leavers|11|12 months;Internal moves|4|12 months', ['Joiners by month','Jul:6,Aug:3,Sep:7,Oct:5,Nov:6'], ['Headcount by location','Bengaluru:5,Mumbai:4,Dubai:2,Remote:1']),
  A1('Attrition and retention', 'Why and where people leave', 'Attrition|9.4%|Rolling year;Regretted|5.1%|Of attrition;First-year exits|3|12 months;Retention of top talent|96%|', ['Exits by month','Jul:1,Aug:3,Sep:2,Oct:2,Nov:1'], ['Exit reasons','Pay:34,Growth:27,Relocation:21,Study:18','%']),
  A1('Recruitment', 'Funnel and speed of hiring', 'Open roles|4|;Time to hire|34 days|;Offer acceptance|82%|;Referral share|38%|', ['Funnel','Applied:120,Screened:48,Interview:21,Offer:8,Hired:6'], ['Time to hire by team','Engineering:41,Sales:29,People:25',' days']),
  A1('Attendance and absence', 'Presence and absence patterns', 'Attendance|94%|;Absence|2.8%|;Late arrivals|11|;Overtime|62 h|', ['Absence days by month','Jul:28,Aug:42,Sep:25,Oct:51,Nov:46'], ['Attendance by team','Engineering:95,Sales:91,Finance:97,People:96','%']),
  A1('Payroll and workforce cost', 'Cost of the workforce', 'Monthly cost|₹ 24.2 L|;Cost per employee|₹ 2.0 L|;Overtime share|1.7%|;Budget variance|-2%|', ['Cost (₹ lakh)','Aug:23,Sep:23,Oct:24,Nov:24,Dec:24'], ['Cost by department','Engineering:38,Leadership:20,Sales:19,People:15,Finance:8','%']),
  A1('Compensation and pay equity', 'Pay position and gaps', 'Compa-ratio|0.98|;Gender pay gap|3.1%|Adjusted;Outside band|2|;Increment average|7.8%|', ['Employees by grade','L3:4,L4:3,L5:3,L7:2'], ['Compa-ratio by team','Engineering:99,Sales:96,Finance:101,People:102','%']),
  A1('Performance and talent', 'Ratings and readiness', 'Average rating|3.9|;High potential|3|;Roles with successor|2 of 3|;Plans active|1|', ['Rating distribution','1:0,2:1,3:3,4:6,5:2'], ['Ready successors','Engineering:100,Leadership:50,Finance:0','%']),
  A1('Learning', 'Training reach and results', 'Hours|142|Quarter;Completion|71%|;Spend|₹ 3.2 L|;Rating|4.4|Of 5', ['Hours by month','Jul:18,Aug:22,Sep:31,Oct:40,Nov:36'], ['Completion','Compliance:78,Leadership:54,Skills:41','%']),
  A1('Engagement', 'Mood and participation', 'Score|74|;eNPS|+32|;Participation|81%|;Actions open|2|', ['Score by quarter','Q4:66,Q1:69,Q2:71,Q3:74'], ['By driver','Manager:82,Growth:68,Pay:61,Wellbeing:73']),
  A1('HR service', 'Helpdesk performance', 'Tickets|38|November;Resolution|1.8 days|;First reply|3 h|;Satisfaction|4.4|', ['Tickets by month','Jul:42,Aug:38,Sep:45,Oct:36,Nov:38'], ['By category','Payroll:37,Leave:24,Letters:18,Benefits:13,Other:8','%']),
  A1('Diversity and inclusion', 'Representation (sample figures)', 'Women|42%|All staff;Women leaders|33%|;Nationalities|4|;Pay gap|3.1%|', ['Hires by year','2023:18,2024:24,2025:27,2026:31'], ['Women by team','Engineering:34,Sales:41,Finance:55,People:60','%']),
  A1('Compliance and nationalisation', 'Filings, training and Gulf targets', 'Filings on time|98%|12 months;Training overdue|3|;Emiratisation|6%|Target 10%;Documents expiring|2|', ['Filings per month','Jul:9,Aug:9,Sep:10,Oct:9,Nov:10'], ['Target progress','Emiratisation:60,Mandatory training:71,Policy sign-off:86','%']),
  A1('Skills', 'Skill coverage and gaps', 'Skills tracked|5|;Critical gaps|2|;Average level|2.4|Of 4;Learning linked|68%|', ['People at level 3+','Leadership:2,Data:3,Cloud:3,Design:2,Negotiation:3'], ['Gap against need','Cloud:35,Data:28,Negotiation:18,Design:9','%']),
  L('Headcount and cost planning', 'Planned positions and their cost', 'Position|Department|Quarter|Annual cost|Status',
    'Backend Engineer|Engineering|Q1 2027|18,00,000|Approved;Data Analyst|People|Q2 2027|12,00,000|Pending;Account Executive|Sales|Q2 2027|13,80,000|Draft', 'Draft,Pending,Approved', 'Plan position'),
  L('Organisation design', 'Proposed structure changes', 'Change|Teams affected|Effective date|Owner|Status',
    'Split Engineering into two squads|Engineering|01 Apr|Neha Kapoor|Draft;Move payroll under People|Finance, People|01 Jul|Priya Nair|In review', 'Draft,In review,Approved', 'Propose change'),
  D('Predictive models', 'Forecasts with their confidence. Sample outputs, no model connected', 'Exits next quarter|2 to 4|Medium confidence;Hiring need|6|Next quarter;Overtime|+8%|December;Absence|3.4%|January',
    [['line','Forecast headcount','Dec,Jan,Feb,Mar,Apr','Expected:12,13,14,14,15;Low case:12,12,13,13,13'], ['hbars','Attrition risk by team','Sales:18,Engineering:11,Finance:7,People:5','%']]),
  L('Data connectors and blending', 'Outside data joined to HR data', 'Source|Data|Last sync date|Rows|Status',
    'Accounting system|Cost centres|09 Dec|142|Connected;CRM|Sales results|09 Dec|860|Connected;Survey tool|Responses|-|0|Pending', 'Pending,Connected,Failed', 'Add source'),
]);

F('platform', [
  X('Roles and permissions', 'Permission matrix', 'platform:1'),
  X('AI governance', 'Controls for AI features', 'platform:2'),
  X('Audit trail', 'Who did what and when', 'platform:3'),
  T('Authentication and security', 'Sign-in methods and session rules', 'Require multi-factor sign-in:1;Single sign-on with Microsoft:0;Single sign-on with Google:0;Block sign-in from new countries:0;Mask bank and ID numbers:1',
    'Session length=8 hours/1 hour/24 hours;Minimum password length=12/8/16'),
  L('Open API and webhooks', 'Keys and event subscriptions. Secrets are never shown here', 'Name|Type|Events or scope|Created date|Status',
    'Biometric sync|API key|attendance write|02 Oct|Active;Payroll events|Webhook|payroll.published|14 Nov|Active;Old reporting key|API key|read all|01 Mar|Revoked', 'Active,Paused,Revoked', 'New connection'),
  L('ERP, CRM and device integrations', 'Systems that exchange data with Huptle', 'System|Category|Direction|Last sync date|Status',
    'Tally|Accounting|Outbound|09 Dec|Connected;Biometric device, Mumbai|Attendance|Inbound|10 Dec|Connected;CRM|Sales|Inbound|-|Pending', 'Pending,Connected,Failed', 'Add integration'),
  B('Workflow and approval builder', 'Approval chains for requests', 'Draft,Testing,Live', 'Leave over 5 days|Manager then HR|2;Expense above 25,000|Manager then Finance|2;Asset request|Manager then IT|1;Salary advance|HR then Finance|0', 'New workflow'),
  L('Forms and no-code apps', 'Custom forms built by HR', 'Form|Fields|Responses|Owner|Status',
    'Laptop request|6|14|IT|Published;Visitor pass|5|52|Admin|Published;Gym reimbursement|4|0|HR|Draft', 'Draft,Published', 'New form'),
  L('Custom agent builder', 'Assistants with a limited set of actions', 'Agent|Can read|Can act|Approval|Status',
    'Onboarding helper|Tasks, policies|Create tasks|Required|Active;Payroll checker|Inputs only|None|Required|Draft', 'Draft,Active,Paused', 'New agent'),
  T('Access for external AI assistants (MCP)', 'Let outside assistants use Huptle with a user’s own permissions', 'Enable MCP access:0;Allow read actions:1;Allow write actions:0;Log every call:1', 'Who can connect=Admins only/HR and admins/All employees'),
  T('Choice of AI model', 'Which model each AI feature uses', 'Keep data in the tenant region:1;Never use data for training:1', 'HR chatbot model=Default/Alternative/Bring your own;Screening model=Default/Alternative/Bring your own'),
  T('Data protection and residency', 'Where data lives and how long it is kept', 'Record consent for optional data:1;Allow employees to export their data:1;Delete candidate data after 12 months:1', 'Data region=India/UAE/Saudi Arabia;Audit log retention=7 years/3 years/1 year'),
  T('Language and localisation', 'Language, date format and right-to-left layout', 'Right-to-left layout for Arabic:0;Allow each user to pick a language:1', 'Default language=English/Hindi/Arabic/Tamil;Date format=DD MMM YYYY/DD-MM-YYYY/YYYY-MM-DD'),
  T('Mobile app', 'What employees can do on a phone', 'Mobile punch with location:1;Approve requests:1;View payslips:1;Push notifications:1;Offline punch:0', 'Minimum app lock=PIN or biometrics/None'),
  L('Sandbox and configuration', 'Test copies and configuration changes', 'Environment|Purpose|Refreshed date|Owner|Status',
    'Production|Live|-|Admin|Active;Sandbox|Testing changes|01 Dec|Admin|Active', 'Active,Paused', 'New sandbox'),
  C('Implementation and data migration', 'Steps to move a customer onto Huptle', ['Prepare=Collect employee spreadsheet;Map columns;Clean duplicates', 'Load=Import employees;Import leave balances;Import salary structures', 'Go live=Parallel payroll run;Train managers;Switch off the old system']),
]);

HX.mountFeatures();
})();
