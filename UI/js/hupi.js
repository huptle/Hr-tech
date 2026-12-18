/* NUI-17: Hupi, the Huptle mascot. An original character built from the Huptle "H" mark.
   - HR version (navy, headset, clipboard) for Admin, HR and Manager views; Employee version (green, cap, coffee) for the Employee view
   - Reacts to real events: approvals waiting or done, payroll published, clock in and out, payslip ready, evening clock-out reminder
   - Select Hupi for a tip; "×" hides him (account menu brings him back); no motion for people who prefer reduced motion
   Loaded after enterprise.js. */
(() => {
const {S, hooks, actions: A, toast} = HX;
const KEY = 'huptle-hupi';
let off = false; try { off = localStorage.getItem(KEY) === 'off'; } catch (e) {}
const isEmp = () => S.viewRole === 'Employee';
const once = new Set();                           /* messages already shown in this visit */

/* ---------- drawing ---------- */
const HELD = {
  clipboard: '<rect x="140" y="110" width="34" height="44" rx="5" fill="#ffd27a"/><rect x="149" y="105" width="16" height="9" rx="3" fill="#b98a2e"/><path d="M147 124h20M147 132h20M147 140h13" stroke="#8a6a20" stroke-width="2.5" stroke-linecap="round"/><path d="M152 147l4 4 8-9" stroke="#2f8a4b" stroke-width="3" fill="none" stroke-linecap="round"/>',
  tea: '<rect x="146" y="112" width="24" height="22" rx="5" fill="#fff" stroke="#c9d1e3" stroke-width="2"/><path d="M170 117q8 4 0 11" stroke="#c9d1e3" stroke-width="3" fill="none"/><path d="M153 106q3-5 0-9M161 106q3-5 0-9" stroke="#b7c0d6" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="150" y="118" width="16" height="3" rx="1.5" fill="#d9b382"/>',
  coffee: '<rect x="146" y="104" width="24" height="30" rx="5" fill="#fff" stroke="#c9d6cf" stroke-width="2"/><path d="M170 112q9 4 0 13" stroke="#c9d6cf" stroke-width="3" fill="none"/><path d="M152 98q3-6 0-10M160 98q3-6 0-10" stroke="#b7c4bd" stroke-width="2" fill="none" stroke-linecap="round"/>',
  envelope: '<rect x="140" y="112" width="38" height="27" rx="4" fill="#fff" stroke="#c9d6cf" stroke-width="2"/><path d="M141 114l18 13 18-13" stroke="#9cc7b6" stroke-width="2.5" fill="none"/><circle cx="170" cy="112" r="6" fill="#e5484d"/>',
};
function draw(emp, held, shades) {
  const c = emp ? {b: '#2f7a5d', d: '#1f5c46'} : {b: '#324975', d: '#26385c'};
  const face = shades
    ? '<rect x="70" y="72" width="22" height="14" rx="5" fill="#1b2333"/><rect x="98" y="72" width="22" height="14" rx="5" fill="#1b2333"/><path d="M92 78h6" stroke="#1b2333" stroke-width="3"/>'
    : '<g class="eyes"><circle cx="80" cy="80" r="6" fill="#1b2333"/><circle cx="110" cy="80" r="6" fill="#1b2333"/></g>';
  const top = emp
    ? '<path d="M55 52q40-36 80 0z" fill="#ffd27a"/><rect x="118" y="44" width="34" height="9" rx="4.5" fill="#e8b94f"/>'
    : '<path d="M52 78q0-44 43-44t43 44" stroke="#9fb0d6" stroke-width="6" fill="none"/><rect x="44" y="70" width="14" height="22" rx="6" fill="#9fb0d6"/><rect x="132" y="70" width="14" height="22" rx="6" fill="#9fb0d6"/><path d="M50 90q2 18 22 20" stroke="#9fb0d6" stroke-width="3" fill="none"/><circle cx="74" cy="110" r="4" fill="#9fb0d6"/>';
  const badge = emp
    ? '<path d="M72 112l23 22 23-22" stroke="#ffd27a" stroke-width="4" fill="none"/><rect x="82" y="132" width="26" height="30" rx="5" fill="#fff"/><circle cx="95" cy="142" r="5" fill="#2f7a5d"/><rect x="87" y="150" width="16" height="4" rx="2" fill="#9cc7b6"/>'
    : '<rect x="80" y="128" width="30" height="30" rx="6" fill="#fff"/><path d="M87 133h4.5v7h7v-7h4.5v20h-4.5v-8.5h-7v8.5H87z" fill="#324975"/>';
  return `<svg viewBox="0 0 190 210" aria-hidden="true"><ellipse cx="95" cy="202" rx="46" ry="6" fill="rgba(40,55,95,.16)"/><g class="body">
    <rect x="68" y="168" width="16" height="26" rx="8" fill="${c.d}"/><rect x="106" y="168" width="16" height="26" rx="8" fill="${c.d}"/>
    <rect x="45" y="40" width="100" height="135" rx="34" fill="${c.b}"/>${badge}
    <rect x="58" y="56" width="74" height="58" rx="24" fill="#fff"/>${face}
    <circle cx="70" cy="97" r="5" fill="#ffc2cf"/><circle cx="120" cy="97" r="5" fill="#ffc2cf"/>
    <path d="M85 97q10 9 20 0" stroke="#1b2333" stroke-width="3.5" fill="none" stroke-linecap="round"/>${top}
    ${HELD[held] || ''}<rect x="128" y="112" width="20" height="13" rx="6.5" fill="${c.b}"/>
    <g class="arm"><rect x="30" y="100" width="28" height="13" rx="6.5" fill="${c.b}" transform="rotate(-40 52 106)"/><circle cx="33" cy="86" r="8.5" fill="${c.b}"/></g></g></svg>`;
}

/* ---------- element ---------- */
const root = document.createElement('div');
root.id = 'hupi'; root.hidden = off;
root.innerHTML = '<button class="fig" type="button" aria-label="Hupi, your Huptle buddy: select for a tip"></button><button class="x" type="button" aria-label="Hide Hupi">×</button><div class="say" role="status" aria-live="polite"></div>';
document.body.appendChild(root);
const fig = root.querySelector('.fig'), say = root.querySelector('.say');
let pose = {emp: null, held: null, shades: false}, sayTimer = 0, sayAct = null;
const setPose = (held, shades = false) => {
  const emp = isEmp();
  if (pose.emp === emp && pose.held === held && pose.shades === shades) return;
  pose = {emp, held, shades}; fig.innerHTML = draw(emp, held, shades); root.classList.toggle('emp', emp);
};
const play = cls => { root.classList.remove(cls); void root.offsetWidth; root.classList.add(cls); setTimeout(() => root.classList.remove(cls), 2400); };
const speak = (text, act, ms = 6500) => {
  if (off) return;
  say.textContent = text; say.classList.add('on'); say.classList.toggle('go', !!act); sayAct = act || null;
  clearTimeout(sayTimer); sayTimer = setTimeout(() => say.classList.remove('on'), ms);
};
const confetti = () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#ffd27a', '#7fb3ff', '#ff9eb5', '#7ed3a6', '#c5a3ff'];
  for (let i = 0; i < 16; i++) {
    const b = document.createElement('i'); b.className = 'bit';
    b.style.background = colors[i % colors.length];
    b.style.setProperty('--dx', (Math.random() * 120 - 90) + 'px'); b.style.setProperty('--dy', (-60 - Math.random() * 90) + 'px');
    root.appendChild(b); setTimeout(() => b.remove(), 1200);
  }
};
say.addEventListener('click', () => { const a = sayAct; say.classList.remove('on'); if (a) a(); });
root.querySelector('.x').addEventListener('click', () => { setOff(true); toast('Hupi is taking a break. Bring him back from your account menu.'); });
const setOff = v => { off = v; root.hidden = v; try { localStorage.setItem(KEY, v ? 'off' : 'on'); } catch (e) {} };
A['hupi-toggle'] = () => { setOff(!off); if (!off) { play('wave'); speak(isEmp() ? 'Hi again! 👋' : 'Back to work! 👋'); } };
HX.hupiOn = () => !off;

/* ---------- what is going on ---------- */
const pending = () => [
  ...(S.leaves || []).filter(l => l.status === 'Pending' && l.emp !== S.me),
  ...(S.claims || []).filter(c => c.status === 'Pending' && c.emp !== S.me),
  ...(S.trips || []).filter(t => t.status === 'Pending' && t.emp !== S.me),
].length;
const mySlip = () => S.pay && Array.isArray(S.pay.slips) ? S.pay.slips.find(s => s.emp === S.me && s.status === 'Submitted') : null;
const TIPS = {
  hr: ['Tip: the Approval centre lets you approve many requests at once.', 'Tip: press Ctrl K (⌘K on Mac) to find any person or screen.', 'Tip: switch "Viewing as" to see what an employee sees.', 'Tip: Analytics shows headcount, hires and exits at a glance.'],
  emp: ['Tip: apply for leave straight from Home.', 'Tip: your payslips are under Pay → Payslips.', 'Forgot to clock out? Raise a correction under Time → My attendance.', 'Tip: set your goals under Grow → Performance.'],
};
let tip = 0;
fig.addEventListener('click', () => { play('wave'); const list = TIPS[isEmp() ? 'emp' : 'hr']; speak(list[tip++ % list.length]); });

function update(key) {
  if (off) return;
  const emp = isEmp(), home = (key || '').startsWith('home');
  if (pose.emp !== null && pose.emp !== emp) { say.classList.remove('on'); sayAct = null; }  /* role switched: drop the old message */
  if (emp) {
    const slip = mySlip();
    if (slip && !once.has('slip')) { once.add('slip'); setPose('envelope'); play('jump'); speak('Your payslip is ready! 💌', () => A.payslip && A.payslip(S.me), 9000); return; }
    const today = new Date().toISOString().slice(0, 10);
    const trip = (S.leaves || []).find(l => l.emp === S.me && l.status === 'Approved' && l.to >= today);
    setPose('coffee', !!trip);
    if (trip && !once.has('leave' + trip.id)) { once.add('leave' + trip.id); speak(`Your leave from ${trip.from} is approved. Holiday mode 😎`); }
    if (S.clockedAt && new Date().getHours() >= 18 && !once.has('late')) { once.add('late'); speak('Long day! Don\'t forget to clock out 🌙'); }
    return;
  }
  const n = pending();
  if (n) {
    setPose('clipboard');
    if (home && !once.has('wait' + n)) { once.add('wait' + n); speak(`${n} approval${n === 1 ? '' : 's'} waiting for you ✨`, () => A.approvals && A.approvals(), 8000); }
  } else {
    setPose('tea');
    if (home && !once.has('calm')) { once.add('calm'); speak('All caught up. Time for tea ☕'); }
  }
}
hooks.push((animate, view, key) => update(key));

/* react to what just happened, from the app's own messages */
const toasts = document.getElementById('toasts');
if (toasts) new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
  if (off || !n.textContent) return;
  const t = n.textContent;
  if (/^Clocked in/i.test(t)) { setPose('coffee'); play('wave'); speak('Good morning! Have a great day ☕'); }
  else if (/^Clocked out/i.test(t)) { play('wave'); speak('See you tomorrow 👋'); }
  else if (/payroll for .* is approved|salary slips approved and published/i.test(t)) { play('jump'); confetti(); speak('Payroll done! 🎉'); }
  else if (isEmp() && /leave/i.test(t) && /approved/i.test(t)) { setPose('coffee', true); play('jump'); speak('Holiday mode 😎'); }
  else if (/approved|hired|offer saved|resolved|paid \(|all tasks complete/i.test(t)) { play('jump'); confetti(); }
}))).observe(toasts, {childList: true});

/* a little stroll now and then */
setInterval(() => { if (!off && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) play('walk'); }, 40000);
setPose('clipboard');
})();
