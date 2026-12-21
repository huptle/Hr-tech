/* NUI-17 / NUI-25: Hupi, the Huptle buddy. Original characters built for Huptle.
   - Three avatars for each side, picked in Hupi's settings: Hupi, Bolt (robot) and Mochi (cat).
     HR colours and props for the Admin, HR and Manager views; employee colours and props for the Employee view
   - Hupi's panel holds the day's briefing (the greeting and suggestions that used to sit at the top of Home),
     and the chat (it replaces the HAi button). Quick commands open the right form: "apply leave tomorrow",
     "show my payslip", "clock in", "claim expense", "raise ticket", "approvals", "go to payroll"
   - Lives on the bottom edge: strolls now and then, can be dragged, and walks to a button to show where it is
   - Reacts to real events (approvals, payroll, clock in and out, payslip ready) and to the season and time of day
   - "×" or the account menu hides Hupi (the HAi button then comes back); no motion with reduced-motion settings */
(() => {
const {S, $, esc, hooks, actions: A, toast} = HX;
const store = { get: (k, d) => { try { const v = localStorage.getItem('huptle-hupi-' + k); return v === null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('huptle-hupi-' + k, v); } catch { /* private mode */ } } };
let off = false; try { off = localStorage.getItem('huptle-hupi') === 'off'; } catch { /* private mode */ }
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 961px)');
const isEmp = () => S.viewRole === 'Employee';
const side = () => isEmp() ? 'emp' : 'hr';
const once = new Set();
const today = () => new Date().toISOString().slice(0, 10);
const first = () => { const p = (S.staff || []).find(x => x.id === S.me) || (S.people || []).find(x => x.id === S.me) || {}; return String(p.name || (S.live && S.live.user && S.live.user.name) || '').split(' ')[0]; };

/* ---------- drawing ---------- */
const AVATARS = { hupi: 'Hupi', bolt: 'Bolt', mochi: 'Mochi' };
const COLORS = {
  hupi: { hr: ['#324975', '#26385c'], emp: ['#2f7a5d', '#1f5c46'] },
  bolt: { hr: ['#5b6f99', '#3f4f73'], emp: ['#2a8c8c', '#1d6b6b'] },
  mochi: { hr: ['#7a5fb5', '#5d4791'], emp: ['#e0843a', '#b9692a'] },
};
const HELD = {
  clipboard: '<rect x="140" y="110" width="34" height="44" rx="5" fill="#ffd27a"/><rect x="149" y="105" width="16" height="9" rx="3" fill="#b98a2e"/><path d="M147 124h20M147 132h20M147 140h13" stroke="#8a6a20" stroke-width="2.5" stroke-linecap="round"/><path d="M152 147l4 4 8-9" stroke="#2f8a4b" stroke-width="3" fill="none" stroke-linecap="round"/>',
  tea: '<rect x="146" y="112" width="24" height="22" rx="5" fill="#fff" stroke="#c9d1e3" stroke-width="2"/><path d="M170 117q8 4 0 11" stroke="#c9d1e3" stroke-width="3" fill="none"/><path class="steam" d="M153 106q3-5 0-9M161 106q3-5 0-9" stroke="#b7c0d6" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="150" y="118" width="16" height="3" rx="1.5" fill="#d9b382"/>',
  coffee: '<rect x="146" y="104" width="24" height="30" rx="5" fill="#fff" stroke="#c9d6cf" stroke-width="2"/><path d="M170 112q9 4 0 13" stroke="#c9d6cf" stroke-width="3" fill="none"/><path class="steam" d="M152 98q3-6 0-10M160 98q3-6 0-10" stroke="#b7c4bd" stroke-width="2" fill="none" stroke-linecap="round"/>',
  envelope: '<rect x="140" y="112" width="38" height="27" rx="4" fill="#fff" stroke="#c9d6cf" stroke-width="2"/><path d="M141 114l18 13 18-13" stroke="#9cc7b6" stroke-width="2.5" fill="none"/><circle cx="170" cy="112" r="6" fill="#e5484d"/>',
  balloon: '<path d="M160 150q-4-30 4-52" stroke="#9aa3b5" stroke-width="1.5" fill="none"/><ellipse cx="166" cy="78" rx="15" ry="19" fill="#ff7a93"/><path d="M162 96l4 5 4-5z" fill="#e5627c"/><ellipse cx="161" cy="71" rx="4" ry="6" fill="#fff" opacity=".45"/>',
  book: '<path d="M134 120l20-6 20 6v26l-20-6-20 6z" fill="#7fb3ff"/><path d="M154 114v26" stroke="#4a7fd0" stroke-width="2"/><path d="M139 126l11-3M139 132l11-3M159 123l11 3M159 129l11 3" stroke="#fff" stroke-width="1.6" opacity=".8"/>',
  /* NUI-34: weather and festival items */
  umbrella: '<path d="M160 152v-56" stroke="#5c6b80" stroke-width="3"/><path d="M130 98q30-40 60 0q-7.5-6-15 0q-7.5-6-15 0q-7.5-6-15 0q-7.5-6-15 0z" fill="#38bdf8"/><path d="M160 58v-4" stroke="#5c6b80" stroke-width="3"/><path d="M160 152q0 8-7 8" stroke="#5c6b80" stroke-width="3" fill="none"/>',
  cooldrink: '<rect x="148" y="110" width="22" height="30" rx="4" fill="#e0f2fe" stroke="#9ec5e8" stroke-width="2"/><rect x="150" y="121" width="18" height="17" rx="3" fill="#fb923c"/><path d="M162 112l6-16" stroke="#e63946" stroke-width="3"/><rect x="152" y="114" width="6" height="6" rx="1.5" fill="#fff" opacity=".8"/>',
  diya: '<path d="M138 134q22 16 44 0z" fill="#b45309"/><path d="M143 134q17 7 34 0" fill="#f59e0b"/><path class="steam" d="M160 130q-6-10 0-20q6 10 0 20z" fill="#fbbf24"/>',
  lantern: '<path d="M160 96v8" stroke="#8d6e63" stroke-width="2"/><path d="M150 104h20l4 10-4 24h-20l-4-24z" fill="#f59e0b" stroke="#b45309" stroke-width="2"/><ellipse cx="160" cy="123" rx="5" ry="8" fill="#fff3c4"/><path d="M152 140h16" stroke="#b45309" stroke-width="3"/>',
  flag: '<path d="M150 158v-64" stroke="#6b5b4b" stroke-width="2.5" stroke-linecap="round"/><rect x="151" y="94" width="30" height="7" fill="#FF9933"/><rect x="151" y="101" width="30" height="7" fill="#fff"/><rect x="151" y="108" width="30" height="7" fill="#138808"/><circle cx="166" cy="104.5" r="2.6" fill="none" stroke="#000080" stroke-width="1"/>',
  kite: '<path d="M150 150q6-22 14-42" stroke="#94a3b8" stroke-width="1.2" fill="none"/><path d="M164 70l15 18-15 18-15-18z" fill="#ef4444"/><path d="M164 70v36M149 88h30" stroke="#fff" stroke-width="1.2"/><path d="M164 106l-3 8h6z" fill="#facc15"/>',
  pichkari: '<rect x="140" y="116" width="32" height="11" rx="4" fill="#8b5cf6"/><rect x="170" y="119" width="11" height="4" fill="#ec4899"/><rect x="145" y="127" width="7" height="13" rx="2" fill="#06b6d4"/><circle cx="187" cy="118" r="2.6" fill="#ec4899"/><circle cx="185" cy="111" r="2" fill="#facc15"/><circle cx="189" cy="125" r="1.8" fill="#22c55e"/>',
};
const HATS = {
  santa: '<path d="M52 50q43-40 86 0z" fill="#e5484d"/><path d="M96 14q40 4 46 34" stroke="#e5484d" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="144" cy="50" r="8" fill="#fff"/><rect x="48" y="44" width="94" height="12" rx="6" fill="#fff"/>',
  party: '<path d="M78 46l17-40 17 40z" fill="#7fb3ff"/><path d="M84 32l22 0M88 22l14 0" stroke="#ffd27a" stroke-width="4"/><circle cx="95" cy="6" r="5" fill="#ff9eb5"/>',
  /* NUI-34 */
  sunhat: '<ellipse cx="95" cy="50" rx="60" ry="9" fill="#e9c46a"/><path d="M62 50q33-40 66 0z" fill="#f4d58d"/><rect x="64" y="40" width="62" height="7" rx="3" fill="#e76f51"/>',
  hood: '<path d="M42 66q53-74 106 0q-6-30-53-34q-47 4-53 34z" fill="#facc15"/><path d="M42 66q-2 8 4 12M148 66q2 8-4 12" stroke="#eab308" stroke-width="5" fill="none" stroke-linecap="round"/>',
  beanie: '<path d="M56 52q39-44 78 0z" fill="#6366f1"/><rect x="52" y="45" width="86" height="11" rx="5.5" fill="#4338ca"/><path d="M70 30h50M64 40h62" stroke="#a5b4fc" stroke-width="3" stroke-dasharray="4 4"/><circle cx="95" cy="10" r="8" fill="#f472b6"/>',
  feather: '<path d="M100 48q6-26 22-40" stroke="#0f766e" stroke-width="3" fill="none"/><ellipse cx="123" cy="10" rx="7" ry="11" fill="#0f766e"/><ellipse cx="123" cy="11" rx="3.6" ry="5.5" fill="#1e3a8a"/><circle cx="123" cy="11" r="1.8" fill="#facc15"/>',
};
/* NUI-27: real expressions. Faces: happy, joy, surprised, thinking, worried, love, wink, sleepy, relaxed, cool */
const HEART = (cx, cy) => `<path d="M${cx} ${cy + 6}l-7.5-7.5a4.6 4.6 0 0 1 7.5-5.5a4.6 4.6 0 0 1 7.5 5.5z" fill="#ff4f7b"/>`;
function eyes(f, c) {
  const dots = (dx = 0, dy = 0, r = 6) => `<g class="eyes"><circle cx="${80 + dx}" cy="${80 + dy}" r="${r}" fill="${c}"/><circle cx="${110 + dx}" cy="${80 + dy}" r="${r}" fill="${c}"/><circle cx="${82 + dx}" cy="${78 + dy}" r="2" fill="#fff"/><circle cx="${112 + dx}" cy="${78 + dy}" r="2" fill="#fff"/></g>`;
  const arcs = up => `<path d="M73 ${up ? 83 : 79}q7 ${up ? -8 : 6} 14 0M103 ${up ? 83 : 79}q7 ${up ? -8 : 6} 14 0" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  switch (f) {
    case 'cool': return `<rect x="70" y="72" width="22" height="14" rx="5" fill="#1b2333"/><rect x="98" y="72" width="22" height="14" rx="5" fill="#1b2333"/><path d="M92 78h6" stroke="#1b2333" stroke-width="3"/><path d="M74 75l6 0" stroke="#fff" stroke-width="2" opacity=".6"/>`;
    case 'joy': return arcs(true);
    case 'relaxed': case 'sleepy': return arcs(false);
    case 'surprised': return `<g class="eyes"><circle cx="80" cy="79" r="8" fill="#fff" stroke="${c}" stroke-width="3"/><circle cx="110" cy="79" r="8" fill="#fff" stroke="${c}" stroke-width="3"/><circle cx="80" cy="79" r="3.5" fill="${c}"/><circle cx="110" cy="79" r="3.5" fill="${c}"/></g>`;
    case 'thinking': return dots(3, -4, 5.5);
    case 'worried': return dots(0, 2, 5.5) + `<path d="M71 68l14 4M119 68l-14 4" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
    case 'love': return HEART(80, 76) + HEART(110, 76);
    case 'wink': return `<circle cx="80" cy="80" r="6" fill="${c}"/><circle cx="82" cy="78" r="2" fill="#fff"/><path d="M103 81q7-7 14 0" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    default: return dots();
  }
}
function mouth(f, c) {
  switch (f) {
    case 'joy': case 'love': return `<path d="M83 94q12 16 24 0z" fill="${c}"/><path d="M89 101q6 4 12 0" stroke="#ff8fa3" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'surprised': return `<ellipse cx="95" cy="100" rx="5.5" ry="7" fill="${c}"/>`;
    case 'sleepy': return `<ellipse cx="95" cy="100" rx="4" ry="5" fill="${c}"/>`;
    case 'thinking': return `<path d="M90 100q6-3 12 0" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'worried': return `<path d="M85 101q5-5 10 0t10 0" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'relaxed': return `<path d="M87 97q8 6 16 0" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    default: return `<path d="M85 97q10 9 20 0" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  }
}
const extras = f => f === 'thinking' ? '<g class="think"><circle cx="150" cy="44" r="4" fill="#c9d1e3"/><circle cx="160" cy="30" r="6" fill="#c9d1e3"/><circle cx="174" cy="14" r="9" fill="#dfe5f1"/></g>'
  : f === 'love' ? '<path class="hp-float" d="M156 40l-6-6a3.6 3.6 0 0 1 6-4.4a3.6 3.6 0 0 1 6 4.4z" fill="#ff7a93"/>'
  : f === 'sleepy' ? '<text class="zz" x="140" y="40" font-size="22" font-weight="700" fill="#9fb0d6">z</text>'
  : f === 'relaxed' ? '<text class="hp-float" x="146" y="44" font-size="20" fill="#9fb0d6">♪</text>'
  : f === 'surprised' ? '<path d="M150 30v14M158 34l-5 10M142 34l5 10" stroke="#ffd27a" stroke-width="3" stroke-linecap="round"/>'
  : f === 'worried' ? '<path d="M140 52q4 8 0 12q-4-4 0-12z" fill="#7fc4ff"/>' : '';
const legs = c => `<rect x="68" y="168" width="16" height="26" rx="8" fill="${c[1]}" class="leg l"/><rect x="106" y="168" width="16" height="26" rx="8" fill="${c[1]}" class="leg r"/>`;
const arm = c => `<rect x="128" y="112" width="20" height="13" rx="6.5" fill="${c[0]}"/><g class="arm"><rect x="30" y="100" width="28" height="13" rx="6.5" fill="${c[0]}" transform="rotate(-40 52 106)"/><circle cx="33" cy="86" r="8.5" fill="${c[0]}"/></g>`;
const cheeks = (f, y = 97, a = 70, b = 120) => `<circle cx="${a}" cy="${y}" r="${f === 'joy' || f === 'love' ? 6.5 : 5}" fill="#ffc2cf"/><circle cx="${b}" cy="${y}" r="${f === 'joy' || f === 'love' ? 6.5 : 5}" fill="#ffc2cf"/>`;
const BODIES = {
  hupi: (c, emp, o) => `${legs(c)}<rect x="45" y="40" width="100" height="135" rx="34" fill="${c[0]}"/>
    ${emp ? '<path d="M72 112l23 22 23-22" stroke="#ffd27a" stroke-width="4" fill="none"/><rect x="82" y="132" width="26" height="30" rx="5" fill="#fff"/><circle cx="95" cy="142" r="5" fill="#2f7a5d"/><rect x="87" y="150" width="16" height="4" rx="2" fill="#9cc7b6"/>'
      : '<rect x="80" y="128" width="30" height="30" rx="6" fill="#fff"/><path d="M87 133h4.5v7h7v-7h4.5v20h-4.5v-8.5h-7v8.5H87z" fill="#324975"/>'}
    <rect x="58" y="56" width="74" height="58" rx="24" fill="#fff"/>${eyes(o.face, '#1b2333')}${cheeks(o.face)}${mouth(o.face, '#1b2333')}
    ${o.hat ? '' : emp ? '<path d="M55 52q40-36 80 0z" fill="#ffd27a"/><rect x="118" y="44" width="34" height="9" rx="4.5" fill="#e8b94f"/>'
      : '<path d="M52 78q0-44 43-44t43 44" stroke="#9fb0d6" stroke-width="6" fill="none"/><rect x="44" y="70" width="14" height="22" rx="6" fill="#9fb0d6"/><rect x="132" y="70" width="14" height="22" rx="6" fill="#9fb0d6"/><path d="M50 90q2 18 22 20" stroke="#9fb0d6" stroke-width="3" fill="none"/><circle cx="74" cy="110" r="4" fill="#9fb0d6"/>'}`,
  bolt: (c, emp, o) => `${legs(c)}<path d="M95 40V20" stroke="${c[1]}" stroke-width="4"/><circle class="bulb" cx="95" cy="17" r="7" fill="${o.face === 'worried' ? '#ff8f8f' : o.face === 'joy' || o.face === 'love' ? '#7dffb0' : '#ffd27a'}"/>
    <rect x="45" y="40" width="100" height="135" rx="18" fill="${c[0]}"/><circle cx="52" cy="50" r="3" fill="${c[1]}"/><circle cx="138" cy="50" r="3" fill="${c[1]}"/>
    <rect x="56" y="52" width="78" height="60" rx="14" fill="#16202f"/>${o.face === 'cool' ? eyes('cool') : eyes(o.face, '#5ff2e3')}${mouth(o.face, '#5ff2e3')}
    <rect x="40" y="76" width="7" height="18" rx="3" fill="${c[1]}"/><rect x="143" y="76" width="7" height="18" rx="3" fill="${c[1]}"/>
    ${emp ? '<path d="M62 118v50M128 118v50" stroke="#f2b84b" stroke-width="7" stroke-linecap="round"/><rect x="80" y="132" width="30" height="22" rx="5" fill="#e9f5f4"/><circle cx="88" cy="143" r="4" fill="#2a8c8c"/><rect x="95" y="140" width="11" height="3" rx="1.5" fill="#9fd1d1"/>'
      : '<path d="M88 116h14l-3 6 5 30-9 8-9-8 5-30z" fill="#e5484d"/><rect x="66" y="160" width="58" height="6" rx="3" fill="#3f4f73" opacity=".5"/>'}`,
  mochi: (c, emp, o) => `${legs(c)}<path class="ear l" d="M54 62l6-40 26 26zM136 62l-6-40-26 26z" fill="${c[0]}"/><path d="M60 52l3-20 14 14zM130 52l-3-20-14 14z" fill="#ffc2cf"/>
    <rect x="45" y="40" width="100" height="135" rx="46" fill="${c[0]}"/><ellipse cx="95" cy="88" rx="40" ry="32" fill="#fff4e8"/>${eyes(o.face, '#1b2333')}
    <path d="M91 91l4 4 4-4z" fill="#ff8fa3"/>${!o.face || o.face === 'happy' || o.face === 'cool' || o.face === 'wink' ? '<path d="M95 95q-5 6-10 3M95 95q5 6 10 3" stroke="#1b2333" stroke-width="2.5" fill="none" stroke-linecap="round"/>' : mouth(o.face, '#1b2333').replace(/cy="100"/g, 'cy="102"')}
    <path d="M58 90l-16-3M58 96l-15 3M132 90l16-3M132 96l15 3" stroke="#c9b8a6" stroke-width="2" stroke-linecap="round"/>${cheeks(o.face, 99, 68, 122)}
    ${emp ? '<path d="M50 122q45 18 90 0v10q-45 18-90 0z" fill="#2f7a5d"/><path d="M118 128l8 30h-12l-4-28z" fill="#2f7a5d"/>'
      : ['happy', 'thinking', 'worried', undefined, ''].includes(o.face) ? '<circle cx="80" cy="80" r="11" fill="none" stroke="#1b2333" stroke-width="2.5"/><circle cx="110" cy="80" r="11" fill="none" stroke="#1b2333" stroke-width="2.5"/><path d="M91 80h8" stroke="#1b2333" stroke-width="2.5"/>' : ''}
    ${emp ? '' : '<rect x="80" y="140" width="30" height="22" rx="5" fill="#fff"/><path d="M87 145h3.5v5h5v-5h3.5v13h-3.5v-5h-5v5H87z" fill="#7a5fb5"/>'}`,
};
function draw(av, emp, o = {}) {
  const c = COLORS[av][emp ? 'emp' : 'hr'];
  return `<svg viewBox="0 0 190 210" aria-hidden="true"><ellipse class="shadow" cx="95" cy="202" rx="46" ry="6" fill="rgba(40,55,95,.16)"/><g class="pose"><g class="body">
    ${BODIES[av](c, emp, o)}${o.hat ? HATS[o.hat] : ''}${HELD[o.held] || ''}${arm(c)}</g></g>${extras(o.face)}</svg>`;
}
const avatar = () => { const a = store.get('av-' + side(), 'hupi'); return AVATARS[a] ? a : 'hupi'; };

/* the season, the weekday and the hour change Hupi's look (can be turned off in settings) */
function mood() {
  if (store.get('season', 'on') !== 'on') return {};
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate(), h = d.getHours();
  const birthday = S.eng && (S.eng.celebrate || []).some(c => c.inDays === 0);
  /* NUI-34: a festival outfit first, otherwise clothes for the local season (sun hat, raincoat, woolly hat) */
  const fest = HX.festive && HX.festive.today(), wx = !fest && HX.festive ? HX.festive.weather() : null;
  const hat = birthday ? 'party' : fest ? fest.hat || '' : (wx && wx.hat) || (m === 12 && day >= 20 && day <= 26 ? 'santa' : m === 1 && day <= 2 ? 'party' : '');
  const held = birthday ? '' : (fest && fest.held) || (wx && wx.held) || '';
  return { hat, held, cool: (d.getDay() === 5 && h >= 15) || !!(wx && wx.cool), sleepy: h >= 21 || h < 6, balloon: birthday };
}

/* ---------- elements ---------- */
const root = document.createElement('div');
root.id = 'hupi'; root.hidden = off;
root.innerHTML = '<button class="fig" type="button" aria-haspopup="dialog" aria-expanded="false" aria-label="Hupi, your Huptle buddy: select for today\'s briefing and chat, double-click to play, drag onto a card to sit there"></button><button class="x" type="button" aria-label="Hide Hupi">×</button><div class="say" role="status" aria-live="polite"></div>';
const panel = document.createElement('section');
panel.id = 'hupi-panel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Hupi');
document.body.append(root, panel);
const fig = root.querySelector('.fig'), say = root.querySelector('.say');
let pose = '', held = 'clipboard', base = 'happy', face = '', faceTimer = 0, sayTimer = 0, sayAct = null;

/* base = the mood from what is going on; express() shows a passing reaction for a moment */
function setPose(h = held) {
  held = h;
  const md = mood(), emp = isEmp(), av = avatar();
  const f = face || (md.sleepy && h !== 'envelope' ? 'sleepy' : root.classList.contains('sit') && base === 'happy' ? 'relaxed' : (md.cool || h === 'coffee-shades') && base === 'happy' ? 'cool' : base);
  const o = { held: md.balloon && h !== 'envelope' ? 'balloon' : md.held && (h === 'clipboard' || h === 'coffee') ? md.held : h === 'coffee-shades' ? 'coffee' : root.classList.contains('sit') && h === 'tea' && base === 'happy' ? 'book' : h, hat: md.hat, face: f };
  const key = [av, emp, o.held, o.hat, o.face].join('|');
  if (key === pose) return;
  pose = key; fig.innerHTML = draw(av, emp, o);
  root.classList.remove('hr', 'emp', 'av-hupi', 'av-bolt', 'av-mochi'); root.classList.add(emp ? 'emp' : 'hr', 'av-' + av);
}
const express = (f, ms = 2600) => { face = f; setPose(); clearTimeout(faceTimer); faceTimer = setTimeout(() => { face = ''; setPose(); }, ms); };
const play = cls => { root.classList.remove(cls); void root.offsetWidth; root.classList.add(cls); setTimeout(() => root.classList.remove(cls), 2400); };
const speak = (text, act, ms = 6500) => {
  if (off || !panel.hidden) return;
  say.textContent = text; say.classList.add('on'); say.classList.toggle('go', !!act); sayAct = act || null;
  clearTimeout(sayTimer); sayTimer = setTimeout(() => say.classList.remove('on'), ms);
};
const confetti = () => {
  if (reduce) return;
  const colors = ['#ffd27a', '#7fb3ff', '#ff9eb5', '#7ed3a6', '#c5a3ff'];
  for (let i = 0; i < 18; i++) {
    const b = document.createElement('i'); b.className = 'bit'; b.style.background = colors[i % colors.length];
    b.style.setProperty('--dx', (Math.random() * 140 - 70) + 'px'); b.style.setProperty('--dy', (-60 - Math.random() * 100) + 'px');
    root.appendChild(b); setTimeout(() => b.remove(), 1200);
  }
};
const dust = () => { if (reduce) return; const d = document.createElement('i'); d.className = 'dust'; root.appendChild(d); setTimeout(() => d.remove(), 600); };
say.addEventListener('click', () => { const a = sayAct; say.classList.remove('on'); if (a) a(); });

/* with Hupi on a wide screen, the chat lives in Hupi and the HAi button steps aside */
const syncChat = () => document.body.classList.toggle('hupi-chat', !off && wide.matches);
wide.addEventListener?.('change', () => { syncChat(); toGround(homeX(), true); });
const setOff = v => { off = v; root.hidden = v; if (v) closePanel(); try { localStorage.setItem('huptle-hupi', v ? 'off' : 'on'); } catch { /* private mode */ } syncChat(); if (HX.refresh) HX.refresh(); };
root.querySelector('.x').addEventListener('click', () => { setOff(true); toast('Hupi is taking a break. Bring Hupi back from your account menu.'); });
A['hupi-toggle'] = () => { setOff(!off); if (!off) { toGround(homeX(), true); play('wave'); express('joy'); speak(isEmp() ? 'Hi again! 👋' : 'Back to work! 👋'); } };
HX.hupiOn = () => !off && wide.matches;

/* ---------- moving around: the bottom edge, and the top of cards on the page ---------- */
const W = 70, H = 80, SEAT = Math.round(H * 172 / 210); /* SEAT: from Hupi's top to where the body ends */
let x = 0, y = 0, tile = null, busy = false, dragging = false, idleAt = Date.now(), moveTimer = 0;
const dockBox = () => { const d = document.querySelector('#dock .dockbar'); return d ? d.getBoundingClientRect() : null; };
const clampX = v => Math.max(8, Math.min(innerWidth - W - 8, v));
const homeX = () => { const r = parseFloat(store.get('x', '')); return clampX(Number.isFinite(r) ? r * innerWidth : innerWidth - W - 40); };
const groundY = sit => innerHeight - H - (sit ? -14 : 10);
/* the speech bubble opens towards the free side of the screen */
const edges = () => { root.classList.toggle('east', x < 300); root.classList.toggle('low', y < 170); };
const sitting = v => { root.classList.toggle('sit', v); setPose(); };
const wait = ms => new Promise(r => setTimeout(r, ms));
/* move to (nx, ny); speed in px per second; a hop arcs over the way */
function moveTo(nx, ny, { speed = 150, hop = false, instant = false } = {}) {
  nx = clampX(nx); ny = Math.max(64, Math.min(groundY(true), ny));
  const dist = Math.hypot(nx - x, ny - y), ms = instant || reduce ? 0 : Math.max(250, Math.min(4500, dist / speed * 1000));
  if (Math.abs(nx - x) > 4) root.classList.toggle('left', nx < x);
  root.style.transition = ms ? `left ${ms}ms linear, top ${ms}ms ${hop ? 'cubic-bezier(.3,-.55,.6,1)' : 'linear'}` : 'none';
  clearTimeout(moveTimer);
  if (ms) { root.classList.add(speed > 300 ? 'running' : 'walking'); if (hop) root.classList.add('hopping'); moveTimer = setTimeout(() => root.classList.remove('walking', 'running', 'hopping'), ms); }
  x = nx; y = ny; root.style.left = x + 'px'; root.style.top = y + 'px'; edges();
  if (!panel.hidden) placePanel();
  return ms;
}
function toGround(nx = x, instant = false, opts = {}) { const from = tile; tile = null; sitting(false); const ms = moveTo(nx, groundY(false), { ...opts, instant, hop: !!from || opts.hop }); return ms; }
/* the cards Hupi can sit on: visible, wide enough and clear of the top bar */
const TILE = '.card, .cell, .stat, .kudos, .hello .seg, .bento';
const tiles = () => [...document.querySelectorAll(TILE)].filter(el => {
  if (el.closest('#hupi-panel, #layer, .modal, #dock')) return false;
  const r = el.getBoundingClientRect(); return r.width >= 150 && r.top > 110 && r.top < innerHeight - 160 && r.left > 0 && r.right < innerWidth;
});
function perch(el, atX) {
  const r = el.getBoundingClientRect();
  tile = { el, dx: (atX == null ? r.left + 20 + Math.random() * Math.max(0, r.width - W - 40) : clampX(atX)) - r.left };
  sitting(false);
  const ms = moveTo(r.left + tile.dx, r.top - SEAT, { hop: true, speed: 420 });
  setTimeout(() => { if (tile && tile.el === el) { sitting(true); root.classList.add('swing'); } }, ms + 30);
  return ms;
}
/* stay on the card while the page scrolls; jump down when it goes away */
const follow = () => {
  if (!tile || dragging) return;
  const el = tile.el, r = el.getBoundingClientRect();
  if (!el.isConnected || r.top < 70 || r.top > innerHeight - 120 || r.width < 60) { root.classList.remove('swing'); toGround(clampX(x), false); return; }
  root.style.transition = 'none'; x = clampX(r.left + tile.dx); y = r.top - SEAT; root.style.left = x + 'px'; root.style.top = y + 'px'; edges();
  if (!panel.hidden) placePanel();
};
addEventListener('scroll', follow, { passive: true, capture: true });
addEventListener('resize', () => { if (tile) follow(); else moveTo(homeX(), groundY(root.classList.contains('sit')), { instant: true }); });
addEventListener('hashchange', () => { if (tile) { root.classList.remove('swing'); toGround(x); } });

/* now and then: stroll, sit down for a rest, or hop up onto a card */
function stroll() {
  if (off || busy || dragging || reduce || document.hidden || !panel.hidden || say.classList.contains('on') || store.get('roam', 'on') !== 'on') return;
  const idle = Date.now() - idleAt, r = Math.random();
  if (tile) { if (idle > 50000 || r < 0.35) { root.classList.remove('swing'); toGround(x); idleAt = Date.now(); } return; }
  if (r < 0.3) { const list = tiles(); if (list.length) { perch(list[Math.floor(Math.random() * list.length)]); idleAt = Date.now(); return; } }
  if (r < 0.55 && !root.classList.contains('sit')) { sitting(true); moveTo(x, groundY(true), { speed: 60 }); idleAt = Date.now(); return; }
  const d = dockBox(), zones = [];
  if (d) { if (d.left - W - 24 > 40) zones.push([24, d.left - W - 24]); if (innerWidth - W - 24 > d.right + 24) zones.push([d.right + 24, innerWidth - W - 24], [d.right + 24, innerWidth - W - 24]); }
  else zones.push([24, innerWidth - W - 24]);
  if (!zones.length) return; /* NUI-45: a narrow screen with the dock leaves no room to walk (was a script error on phones) */
  const [a, b] = zones[Math.floor(Math.random() * zones.length)];
  sitting(false); const ms = moveTo(a + Math.random() * Math.max(0, b - a), groundY(false));
  setTimeout(() => { if (Math.random() < 0.4) { play('look'); express('thinking', 1800); } }, ms + 200);
  idleAt = Date.now();
}
setInterval(stroll, 15000);

/* double-click: zoomies around the screen, over a few cards and back home */
async function zoomies() {
  if (busy || reduce) return; busy = true; closePanel(); say.classList.remove('on');
  express('joy', 12000); speak('Wheee! 🏃', null, 2500);
  const d = dockBox(), list = tiles().sort(() => Math.random() - 0.5).slice(0, 3);
  root.classList.remove('swing');
  await wait(toGround(x, false, { speed: 600 }) + 40);
  for (const tx of [16, innerWidth - W - 16]) { const t = moveTo(tx, groundY(false), { speed: 900 }); const iv = setInterval(dust, 120); await wait(t + 60); clearInterval(iv); play('jump'); await wait(300); }
  for (const el of list) { await wait(perch(el) + 300); root.classList.remove('swing'); sitting(false); play('jump'); await wait(450); }
  if (list.length) await wait(toGround(d ? Math.min(homeX(), innerWidth - W - 16) : homeX(), false, { speed: 600 }) + 60);
  await wait(moveTo(homeX(), groundY(false), { speed: 700 }) + 60);
  confetti(); play('jump'); express('love', 2200); busy = false; idleAt = Date.now();
}

/* drag Hupi anywhere: drop on a card to sit on it, anywhere else to land on the bottom edge */
let down = null;
fig.addEventListener('pointerdown', e => { down = { px: e.clientX, py: e.clientY, x, y }; });
addEventListener('pointermove', e => {
  if (!down) return;
  if (!dragging && Math.hypot(e.clientX - down.px, e.clientY - down.py) > 6) { dragging = true; tile = null; root.classList.remove('swing'); sitting(false); root.classList.add('drag'); fig.setPointerCapture?.(e.pointerId); express('surprised', 60000); }
  if (dragging) {
    root.style.transition = 'none'; root.classList.toggle('left', e.clientX < down.px);
    x = clampX(down.x + e.clientX - down.px); y = Math.max(64, Math.min(groundY(false), down.y + e.clientY - down.py)); root.style.left = x + 'px'; root.style.top = y + 'px';
    document.querySelectorAll('.hupi-seat').forEach(t => t.classList.remove('hupi-seat'));
    const t = under(); if (t) t.classList.add('hupi-seat');
    if (!panel.hidden) placePanel();
  }
});
const under = () => {
  root.style.pointerEvents = 'none'; fig.style.pointerEvents = 'none';
  const el = document.elementFromPoint(x + W / 2, y + H + 6);
  root.style.pointerEvents = ''; fig.style.pointerEvents = '';
  const t = el && el.closest(TILE); return t && tiles().includes(t) ? t : null;
};
addEventListener('pointerup', () => {
  if (dragging) {
    const t = under(); document.querySelectorAll('.hupi-seat').forEach(s => s.classList.remove('hupi-seat'));
    root.classList.remove('drag'); fig.blur();
    if (t) { perch(t, x); express('joy', 1800); speak('Comfy spot! 😊', null, 2500); }
    else { toGround(x, false, { speed: 500 }); store.set('x', (x / innerWidth).toFixed(4)); express('happy', 10); }
    setTimeout(() => { dragging = false; }, 0); idleAt = Date.now();
  }
  down = null;
});

/* walk (or hop onto the card) next to something on the screen and point at it */
function showMe(el, note) {
  if (!el) return false;
  closePanel();
  el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  setTimeout(async () => {
    const r = el.getBoundingClientRect(), card = el.closest(TILE);
    let ms;
    if (card && tiles().includes(card) && r.top < innerHeight - 220) { ms = perch(card, r.right + 6 < innerWidth - W ? r.right + 6 : r.left - W - 6); }
    else { sitting(false); ms = moveTo(r.left + r.width / 2 - W / 2, groundY(false)); }
    await wait(ms + 80);
    root.classList.remove('swing'); root.classList.add('point'); el.classList.add('hupi-ping'); express('joy', 3000);
    if (note) speak(note, null, 5000);
    setTimeout(() => { root.classList.remove('point'); el.classList.remove('hupi-ping'); }, 3200);
  }, reduce ? 0 : 350);
  return true;
}
const visible = sel => [...document.querySelectorAll(sel)].find(e => e.offsetParent !== null && !e.closest('#hupi-panel'));
const goHash = h => { if (location.hash !== '#/' + h) location.hash = '#/' + h; };
/* the cursor coming close makes Hupi look up; a few quick taps make Hupi giggle */
addEventListener('pointermove', e => {
  if (off || dragging || face) return;
  const d = Math.hypot(e.clientX - (x + W / 2), e.clientY - (y + H / 2));
  if (d < 90 && !root.classList.contains('noticed')) { root.classList.add('noticed'); express('wink', 1100); setTimeout(() => root.classList.remove('noticed'), 9000); }
}, { passive: true });

/* ---------- today's briefing ---------- */
const pendingFor = () => [
  ...(S.leaves || []).filter(l => l.status === 'Pending' && l.emp !== S.me),
  ...(S.claims || []).filter(c => c.status === 'Pending' && c.emp !== S.me),
  ...(S.trips || []).filter(t => t.status === 'Pending' && t.emp !== S.me),
].length;
const mySlip = () => S.pay && Array.isArray(S.pay.slips) ? S.pay.slips.find(s => s.emp === S.me && s.status === 'Submitted') : null;
const nameOf = id => ((S.staff || []).find(p => p.id === id) || {}).name || id;
/* holiday names on some holiday lists are just the weekday; show the date alone then */
const holidayText = (d, name) => /^(mon|tues|wednes|thurs|fri|satur|sun)day$/i.test(String(name).trim()) || !name ? dayName(d) : `${name}, ${dayName(d)}`;
const dayName = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
function brief() {
  const t = today(), items = [], add = (icon, text, run, find, note) => items.push({ icon, text, run, find, note });
  const celebrate = (S.eng && S.eng.celebrate || []).filter(c => c.inDays <= 1 && c.emp !== S.me);
  const onLeave = (S.leaves || []).filter(l => l.status === 'Approved' && l.from <= t && l.to >= t && l.emp !== S.me);
  const survey = S.eng && (S.eng.surveys || []).find(s => s.status === 'Open' && !s.answered);
  const policy = S.eng && (S.eng.policies || []).find(p => p.status === 'Published' && !p.acked);
  const unread = (S.announcements || []).filter(a => !a.ack);
  if (!isEmp()) {
    const n = pendingFor();
    if (n) add('✅', `${n} request${n === 1 ? '' : 's'} waiting for your approval`, () => A.approvals && A.approvals(), '.bento .cell .btn.pri, [data-act=quick]', 'Approve right here, or open the Approval centre');
    const p = S.pay;
    if (p && p.period && p.step < 5 && new Date().getDate() >= 18) add('💰', `${new Date(p.period.start + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })} payroll is at step ${p.step + 1} of 5`, () => goHash('payroll'));
    const tickets = (S.tickets || []).filter(x => x.status !== 'Resolved').length;
    if (tickets) add('🎧', `${tickets} HR ticket${tickets === 1 ? '' : 's'} still open`, () => goHash('service/1'));
    const pre = (S.pre || []).filter(l => l.status === 'Waiting').length;
    if (pre) add('🧳', `${pre} new joiner${pre === 1 ? ' has' : 's have'} not sent pre-boarding details yet`, () => goHash('transitions/pre-boarding'));
    const flagged = S.tix ? S.tix.tickets.filter(x => x.status === 'Flagged').length : 0;
    if (flagged) add('✈️', `${flagged} travel ticket${flagged === 1 ? ' is' : 's are'} outside the entitlement`, () => goHash('expenses/travel-ticket-entitlement-and-reimbursement'));
    const certs = S.dev ? S.dev.cert.filter(c => c.expires && c.expires >= t && c.expires <= new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)).length : 0;
    if (certs) add('📜', `${certs} certification${certs === 1 ? ' expires' : 's expire'} in the next 30 days`, () => goHash('learning/1'));
  } else {
    const h = new Date().getHours();
    if (HX.canClock?.() !== false && !S.clockedAt && h < 15) add('⏰', /* NUI-51: remote employees only */ 'You have not clocked in yet', () => A.punch && A.punch(), '[data-act=punch]', 'Clock in here');
    if (HX.canClock?.() !== false && S.clockedAt && h >= 18) add('🌙', 'Clock out when you are done for the day', () => A.punch && A.punch(), '[data-act=punch]', 'Clock out here');
    const slip = mySlip();
    if (slip) add('💌', 'Your payslip is ready', () => A.payslip && A.payslip(S.me));
    const mine = (S.leaves || []).filter(l => l.emp === S.me && l.status === 'Pending').length;
    if (mine) add('⏳', mine === 1 ? 'Your leave request is waiting for approval' : `${mine} of your leave requests are waiting for approval`, () => goHash('leave'));
    const bal = Object.entries(S.leaveBal || {})[0];
    if (bal) add('🏖️', `${bal[1].total - bal[1].used} ${bal[0]} days left`, () => A['leave-new'] && A['leave-new'](), '[data-act=leave-new]', 'Apply for leave from here');
    const next = Object.keys(S.holidays || {}).filter(d => d >= t).sort()[0];
    if (next) add('🎉', `Next holiday: ${holidayText(next, S.holidays[next])}`, null);
    const oo = S.dev && S.dev.oneonone.find(r => r.emp === S.me && r.status === 'Scheduled' && r.date >= t);
    if (oo) add('🗓️', `One-to-one on ${dayName(oo.date)}: ${oo.topic}`, () => goHash('performance/continuous-feedback-and-one-to-ones'));
  }
  if (onLeave.length) add('🌴', `${onLeave.slice(0, 2).map(l => nameOf(l.emp).split(' ')[0]).join(' and ')}${onLeave.length > 2 ? ` and ${onLeave.length - 2} more` : ''} on leave today`, () => goHash('leave'));
  celebrate.slice(0, 2).forEach(c => add(c.kind === 'Birthday' ? '🎂' : '🏅', `${c.empName.split(' ')[0]}'s ${c.kind === 'Birthday' ? 'birthday' : `${c.years}-year work anniversary`} is ${c.inDays ? 'tomorrow' : 'today'}`,
    () => A.wish && A.wish(`${c.emp}|Celebration|${c.kind === 'Birthday' ? 'Happy birthday! Wishing you a wonderful year ahead.' : `Congratulations on ${c.years} year${c.years > 1 ? 's' : ''} at Huptle!`}`)));
  if (survey) add('📊', `Quick pulse survey: ${survey.title}`, () => A['survey-answer'] && A['survey-answer'](survey.id));
  if (policy) add('📘', `Please read and accept: ${policy.title}`, () => A['policy-open'] && A['policy-open'](policy.id));
  if (unread.length) add('📣', unread.length === 1 ? `New announcement: ${unread[0].t}` : `${unread.length} new announcements`, () => goHash('engage/announcements-and-internal-communication'));
  return items;
}

/* ---------- the panel: today, chat, settings ---------- */
let tab = 'today';
const greet = () => { const f = HX.festive && HX.festive.greeting(); if (f) return f; /* NUI-34: "Happy Pongal" on the day */ const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
function placePanel() {
  const w = Math.min(360, innerWidth - 24);
  panel.style.width = w + 'px';
  panel.style.left = Math.max(12, Math.min(innerWidth - w - 12, x + W / 2 - w / 2)) + 'px';
  /* above Hupi when there is room, otherwise below (Hupi may be sitting on a card near the top) */
  if (y > innerHeight * 0.45) { panel.style.bottom = Math.max(12, innerHeight - y + 8) + 'px'; panel.style.top = 'auto'; }
  else { panel.style.top = Math.min(innerHeight - 200, y + H + 8) + 'px'; panel.style.bottom = 'auto'; }
}
const QUICK = { emp: ['How many leave days do I have?', 'Show my payslip', 'Apply leave tomorrow'], hr: ['Show approvals', 'Go to payroll', 'Next holiday'] };
function render() {
  if (panel.hidden) return;
  const av = avatar(), items = brief();
  const head = `<header><span class="mini">${draw(av, isEmp(), {})}</span><span class="who"><b>${AVATARS[av]}</b><small>${isEmp() ? 'Your buddy at work' : 'Your HR buddy'}</small></span>
    <nav>${[['today', 'Today'], ['chat', 'Ask'], ['set', '⚙']].map(([k, l]) => `<button type="button" data-hp-tab="${k}" class="${tab === k ? 'on' : ''}" ${k === 'set' ? 'aria-label="Settings"' : ''}>${l}</button>`).join('')}</nav>
    <button type="button" class="close" aria-label="Close">×</button></header>`;
  let body = '';
  if (tab === 'today') {
    body = `<div class="hp-hello"><h3>${greet()}${first() ? ', ' + esc(first()) : ''}.</h3><p>${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · ${items.length ? `${items.length} thing${items.length === 1 ? '' : 's'} for you` : 'nothing waiting'}</p></div>
      <div class="hp-list">${items.map((it, i) => `<button type="button" class="hp-item" data-hp-item="${i}"><span class="ic">${it.icon}</span><span class="tx">${esc(it.text)}</span>${it.run || it.find ? '<span class="go">→</span>' : ''}</button>`).join('')
        || `<p class="hp-empty">${isEmp() ? 'All set for today. Enjoy your work! ☕' : 'All caught up. Time for tea ☕'}</p>`}</div>
      <div class="hp-actions">${isEmp() ? (HX.canClock?.() === false ? '' : '<button type="button" class="btn sm pri" data-hp-do="punch">' + (S.clockedAt ? 'Clock out' : 'Clock in') + '</button>') + '<button type="button" class="btn sm" data-hp-do="leave-new">Apply leave</button><button type="button" class="btn sm" data-hp-do="ticket-new">Ask HR</button>'
        : '<button type="button" class="btn sm pri" data-hp-do="approvals">Approval centre</button>' + (HX.canClock?.() === false ? '' : '<button type="button" class="btn sm" data-hp-do="punch">' + (S.clockedAt ? 'Clock out' : 'Clock in') + '</button>') + '<button type="button" class="btn sm" data-hp-do="kudos-new">Recognise</button>'}</div>`;
  } else if (tab === 'chat') {
    const all = S.chat || [], from = Math.max(0, all.length - 30);
    body = `<div class="hp-chat" aria-live="polite">${all.slice(from).map((m, i) => `<div class="msg ${m.me ? 'me' : ''}">${esc(m.me ? m.t : m.t.replace(/I am HAi, your Huptle AI assistant/, `I am ${AVATARS[av]}, your Huptle buddy`))}</div>${m.act && !m.me ? `<button type="button" class="btn sm hp-ticket" data-hp-ticket="${from + i}">Raise an HR ticket</button>` : ''}`).join('')}</div>
      <div class="hp-chips">${QUICK[side()].map(q => `<button type="button" class="chip">${q}</button>`).join('')}</div>
      <form class="hp-ask"><input id="hp-q" placeholder="Ask or tell me what to do" aria-label="Ask Hupi" autocomplete="off"><button class="btn pri">Send</button></form>
      <p class="hp-note">${S.hupiAI ? 'Ask about your company\'s policies: answers come from Huptle\'s own AI and name the policy section. Quick commands like "apply leave tomorrow" also work.' : 'Try "apply leave tomorrow" or "show my payslip". Smarter answers come with the AI update.'}</p>`;
  } else {
    body = `<div class="hp-set"><b>Choose your buddy</b><div class="hp-avs">${Object.keys(AVATARS).map(k => `<button type="button" data-hp-av="${k}" class="${k === av ? 'on' : ''}" aria-pressed="${k === av}">${draw(k, isEmp(), { held: isEmp() ? 'coffee' : 'clipboard' })}<span>${AVATARS[k]}</span></button>`).join('')}</div>
      <p class="hp-note">Saved for the ${isEmp() ? 'employee' : 'HR'} view on this device.</p>
      <label><input type="checkbox" data-hp-opt="roam" ${store.get('roam', 'on') === 'on' ? 'checked' : ''}> Stroll around the screen</label>
      <label><input type="checkbox" data-hp-opt="season" ${store.get('season', 'on') === 'on' ? 'checked' : ''}> Festival and weather looks (festival decorations, outfits for the local season)</label>
      ${HX.festive ? `<label class="hp-zone">Weather where I work<select data-hp-sel="zone"><option value="auto">${HX.festive.myLocation() ? 'From my HR record: ' + esc(HX.festive.myLocation()) : 'From my HR record'}</option>${HX.festive.zones().map(([k, l]) => `<option value="${k}" ${store.get('zone', 'auto') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}
      <label><input type="checkbox" data-hp-opt="brief" ${store.get('brief', 'on') === 'on' ? 'checked' : ''}> Show the briefing when I open Huptle each day</label>
      <div class="hp-actions"><button type="button" class="btn sm" data-hp-do="hide">Hide ${AVATARS[av]}</button></div></div>`;
  }
  panel.innerHTML = head + body;
  panel.classList.toggle('emp', isEmp());
  const chat = panel.querySelector('.hp-chat'); if (chat) chat.scrollTop = chat.scrollHeight;
}
function openPanel(t) {
  if (off) return;
  if (t) tab = t;
  say.classList.remove('on'); panel.hidden = false; fig.setAttribute('aria-expanded', 'true');
  placePanel(); render(); play('wave'); express('joy', 1500);
  requestAnimationFrame(() => panel.classList.add('on'));
  if (tab === 'chat') setTimeout(() => $('#hp-q')?.focus(), 50);
}
function closePanel() { if (panel.hidden) return; panel.classList.remove('on'); panel.hidden = true; fig.setAttribute('aria-expanded', 'false'); }
/* one click opens the panel; a double-click starts the zoomies instead */
let clickTimer = 0;
fig.addEventListener('click', () => { if (dragging) return; clearTimeout(clickTimer); clickTimer = setTimeout(() => { if (panel.hidden) openPanel(); else closePanel(); }, 260); });
fig.addEventListener('dblclick', e => { e.preventDefault(); clearTimeout(clickTimer); zoomies(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { closePanel(); fig.focus(); } });
addEventListener('hashchange', () => closePanel()); /* moving to another screen puts the panel away */
document.addEventListener('pointerdown', e => { if (!panel.hidden && !e.target.closest('#hupi-panel, #hupi, #layer, .modal, #toasts')) closePanel(); });

/* quick commands: open the right form before falling back to the scripted answers */
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const MODULES = { payroll: 'payroll', leave: 'leave', attendance: 'time', expense: 'expenses', expenses: 'expenses', travel: 'expenses/1', hiring: 'talent', recruit: 'talent', goals: 'performance', learning: 'learning', courses: 'learning', reports: 'analytics/standard-report-library', analytics: 'analytics', policies: 'core/3', people: 'core', directory: 'core', tickets: 'service/1', helpdesk: 'service/1', engagement: 'engage', announcements: 'engage/announcements-and-internal-communication', home: 'home' };
function command(q) {
  const t = q.toLowerCase();
  const reply = msg => { (S.chat = S.chat || []).push({ me: true, t: q }, { me: false, t: msg }); render(); };
  if (/\b(apply|take|book)\b.*\bleave\b|\bleave\b.*\b(tomorrow|today|monday|friday)\b/.test(t) && A['leave-new']) {
    const from = /tomorrow/.test(t) ? DAY(1) : /today/.test(t) ? DAY(0) : '';
    reply(from ? `Opening the leave form for ${dayName(from)}.` : 'Opening the leave form.'); closePanel(); A['leave-new']();
    if (from) setTimeout(() => { for (const n of ['from_date', 'to_date']) { const el = document.querySelector(`#leaveform [name=${n}]`); if (el) { el.value = from; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } } }, 80);
    return true;
  }
  if (/payslip|salary slip/.test(t) && A.payslip) { reply('Here is your payslip.'); closePanel(); A.payslip(S.me); return true; }
  if (/clock (in|out)|punch/.test(t) && A.punch) { reply(S.clockedAt ? 'Clocking you out.' : 'Clocking you in.'); A.punch(); return true; }
  if (/(claim|submit).*(expense|bill)|expense claim/.test(t) && A['claim-new']) { reply('Opening a new expense claim.'); closePanel(); A['claim-new'](); return true; }
  if (/(raise|open|new).*ticket|ask hr/.test(t) && A['ticket-new']) { reply('Opening a new HR ticket.'); closePanel(); A['ticket-new'](); return true; }
  if (/approv/.test(t) && !isEmp() && A.approvals) { reply('Here is everything waiting for you.'); closePanel(); A.approvals(); return true; }
  if (/recogni|kudos|thank/.test(t) && A['kudos-new']) { reply('Lovely! Opening the recognition form.'); closePanel(); A['kudos-new'](); return true; }
  if (/next holiday|holiday/.test(t)) { const n = Object.keys(S.holidays || {}).filter(d => d >= today()).sort()[0]; if (n) { reply(`Next holiday: ${holidayText(n, S.holidays[n])}.`); return true; } }
  if (/leave (days|balance)|how many leave/.test(t) && S.leaveBal) { const b = Object.entries(S.leaveBal); if (b.length) { reply('Your leave balance:\n' + b.map(([k, v]) => `${k}: ${v.total - v.used} of ${v.total}`).join('\n')); return true; } }
  const m = t.match(/\b(?:go to|open|show)\s+(?:the\s+)?(\w+)/);
  if (m && MODULES[m[1]]) { reply(`Taking you to ${m[1]}.`); closePanel(); goHash(MODULES[m[1]]); return true; }
  return false;
}
let ask = q => { q = q.trim(); if (!q) return; if (!command(q)) { if (A.ask) A.ask(q); render(); } };

panel.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.classList.contains('close')) return closePanel();
  if (b.dataset.hpTicket) { const m = (S.chat || [])[+b.dataset.hpTicket]; closePanel(); if (A['ticket-new']) A['ticket-new'](m && m.act); return; } /* NUI-41 */
  if (b.dataset.hpTab) { tab = b.dataset.hpTab; render(); if (tab === 'chat') $('#hp-q')?.focus(); return; }
  if (b.dataset.hpItem !== undefined) {
    const it = brief()[+b.dataset.hpItem]; if (!it) return;
    if (it.find && showMe(visible(it.find), it.note)) return;
    closePanel(); if (it.run) it.run(); return;
  }
  if (b.dataset.hpAv) { store.set('av-' + side(), b.dataset.hpAv); pose = ''; setPose(); render(); play('jump'); return; }
  if (b.dataset.hpDo === 'hide') { setOff(true); toast('Hupi is taking a break. Bring Hupi back from your account menu.'); return; }
  if (b.dataset.hpDo) { const a = b.dataset.hpDo; closePanel(); if (A[a]) A[a](); return; }
  if (b.classList.contains('chip')) ask(b.textContent);
});
panel.addEventListener('change', e => {
  const o = e.target.dataset.hpOpt; if (o) { store.set(o, e.target.checked ? 'on' : 'off'); if (o === 'season') { pose = ''; setPose(); if (HX.festive) HX.festive.refresh(); } }
  const z = e.target.dataset.hpSel; if (z) { store.set(z, e.target.value); pose = ''; setPose(); } /* NUI-34: the city for weather outfits */
});
/* NUI-34: festival day or season found (after the holiday list loads): change clothes */
document.addEventListener('hupi:look', () => { pose = ''; setPose(); });
panel.addEventListener('submit', e => { e.preventDefault(); const i = $('#hp-q'); const q = i.value; i.value = ''; ask(q); setTimeout(() => $('#hp-q')?.focus(), 0); });

/* the HAi tips elsewhere in the app open Hupi's chat instead */
const haiBtn = () => document.getElementById('botbtn');
A['hupi-chat'] = () => (HX.hupiOn() ? openPanel('chat') : haiBtn()?.click());

/* ---------- reacting to the app ---------- */
function update(key) {
  if (off) return;
  const emp = isEmp(), home = (key || '').startsWith('home');
  if (pose && pose.split('|')[1] !== String(emp)) { say.classList.remove('on'); sayAct = null; closePanel(); express('surprised', 1200); }
  if (emp) {
    const slip = mySlip(), t = today();
    base = 'happy';
    if (slip && !once.has('slip')) { once.add('slip'); setPose('envelope'); play('jump'); express('love', 4000); speak('Your payslip is ready! 💌', () => A.payslip && A.payslip(S.me), 9000); }
    else setPose((S.leaves || []).some(l => l.emp === S.me && l.status === 'Approved' && l.to >= t) ? 'coffee-shades' : 'coffee');
  } else {
    /* lots waiting makes Hupi a little worried; a few makes Hupi thoughtful; none is tea time */
    const n = pendingFor();
    base = n >= 5 ? 'worried' : n ? 'thinking' : 'happy';
    setPose(n ? 'clipboard' : 'tea');
  }
  render();
  if (!home) return;
  /* once a day: the briefing opens by itself; later visits get a short nudge */
  const items = brief();
  if (store.get('brief', 'on') === 'on' && store.get('seen-' + side(), '') !== today() && HX.hupiOn()) {
    store.set('seen-' + side(), today()); setTimeout(() => openPanel('today'), reduce ? 0 : 900); return;
  }
  const n = items.length;
  if (n && !once.has('nudge' + side() + n)) { once.add('nudge' + side() + n); speak(`${greet()}${first() ? ', ' + first() : ''}! ${n} thing${n === 1 ? '' : 's'} for you today ✨`, () => openPanel('today'), 8000); }
}
hooks.push((animate, view, key) => update(key));

const toasts = document.getElementById('toasts');
if (toasts) new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
  if (off || !n.textContent) return;
  const t = n.textContent;
  if (/^Clocked in/i.test(t)) { setPose('coffee'); play('wave'); express('joy'); speak('Good morning! Have a great day ☕'); }
  else if (/^Clocked out/i.test(t)) { play('wave'); express('relaxed', 4000); speak('See you tomorrow 👋'); }
  else if (/payroll for .* is approved|salary slips approved and published/i.test(t)) { play('jump'); confetti(); express('joy', 4000); speak('Payroll done! 🎉'); }
  else if (isEmp() && /leave/i.test(t) && /approved/i.test(t)) { setPose('coffee-shades'); play('jump'); express('cool', 4000); speak('Holiday mode 😎'); }
  else if (/recognition posted|thank|wish/i.test(t)) { play('jump'); confetti(); express('love', 3000); }
  else if (/approved|hired|offer saved|resolved|paid \(|all tasks complete|verified|published|saved|created/i.test(t)) { play('jump'); confetti(); express('joy', 2500); }
  else if (/rejected|removed|cancelled/i.test(t)) express('surprised', 1800);
  else if (/not |could not|cannot|failed|error|only |choose|enter |too many/i.test(t)) { play('look'); express('worried', 2600); }
}))).observe(toasts, { childList: true });

setPose('clipboard'); syncChat(); moveTo(homeX(), groundY(false), { instant: true });
setTimeout(() => { if (!tile) moveTo(homeX(), groundY(false), { instant: true }); }, 300); /* the dock settles after the first paint */
/* the chat shows Hupi thinking while it works out an answer */
const ask0 = ask; ask = q => { express('thinking', 700); ask0(q); };
/* NUI-32: the AI answer arrives word by word; repaint the open chat as it comes */
document.addEventListener('hupi:chat', e => {
  if (panel.hidden || tab !== 'chat') return;
  const box = panel.querySelector('.hp-chat'), last = box && box.querySelector('.msg:last-child');
  if (e.detail && e.detail.partial && last) { last.textContent = e.detail.text; box.scrollTop = box.scrollHeight; } /* NUI-33: no flicker while streaming */
  else render();
});
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { idleAt = Date.now(); }, { passive: true }));
})();
