/* eslint-disable -- static UI scripts, not part of the Next.js app */
/* NUI-34: festival looks and weather outfits.
   - Festivals: on a festival day the app dresses up (a garland or bunting along the top, lamps or a kolam in the
     corners of Home, a one-time burst such as Holi colours or New Year confetti) and Hupi wears or holds something
     for the day and greets the person ("Happy Pongal, Arun!").
     Which days: every day in the company's own holiday list whose name we recognise (so each company gets its
     regional festivals: Onam in Kerala, Durga Puja in Bengal, Pongal in Tamil Nadu ...), plus a built-in list of
     pan-India festivals (FEST_DATES, updated each year).
     Days of mourning or fasting (Good Friday, Muharram, Maha Shivaratri) never get a festive look.
   - Weather outfits: from the person's work location (branch in HR, or the city they pick in Hupi's settings) and the
     month, Hupi dresses for the local season: sun hat and a cold drink in summer, raincoat and umbrella in the monsoon,
     a woolly hat and tea in winter. No location or weather data leaves the browser.
   - Hupi's "Seasonal and festival looks" setting turns all of this off; reduced-motion turns off the animations.
   - Demo: add ?festival=diwali (or holi, eid, pongal ...) or ?weather=rain (hot, cold, cool) to the address. */
(() => {
const S = HX.S;
const store = { get: (k, d) => { try { const v = localStorage.getItem('huptle-hupi-' + k); return v === null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('huptle-hupi-' + k, v); } catch { /* private mode */ } } };
const enabled = () => store.get('season', 'on') === 'on';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* ---------- festivals ---------- */
/* match: words in a holiday name. decor: top = strip along the top, corner = Home's corners, burst = once a day */
const FESTIVALS = {
  pongal:      { match: /pongal|thai pongal/i, name: 'Pongal', emoji: '🌾', top: 'toran', corner: 'pongal', burst: null, held: 'kite' },
  sankranti:   { match: /sankranti|sankranthi|uttarayan|maghi|magh bihu|bhogali/i, name: 'Makar Sankranti', emoji: '🪁', top: 'toran', corner: null, burst: 'kites', held: 'kite' },
  lohri:       { match: /lohri/i, name: 'Lohri', emoji: '🔥', top: 'toran', corner: 'bonfire', burst: null },
  republic:    { match: /republic day/i, name: 'Republic Day', emoji: '🇮🇳', top: 'bunting', corner: null, burst: null, held: 'flag' },
  independence:{ match: /independence day/i, name: 'Independence Day', emoji: '🇮🇳', top: 'bunting', corner: null, burst: null, held: 'flag' },
  holi:        { match: /holi|dhuleti|dhulandi|rangwali/i, name: 'Holi', emoji: '🎨', top: 'colours', corner: null, burst: 'colours', held: 'pichkari' },
  eid:         { match: /\beid\b|\bid[- ]?ul|idul|ramzan|ramadan|bakrid|zuha|adha|fitr/i, name: 'Eid', greet: 'Eid Mubarak', emoji: '🌙', top: 'lanterns', corner: null, burst: null, held: 'lantern' },
  newyearIn:   { match: /ugadi|gudi padwa|puthandu|tamil new year|vishu|baisakhi|vaisakhi|bohag bihu|rongali|poila baishakh|navroz|nowruz|cheti chand|parsi new year/i, name: '', emoji: '🌼', top: 'toran', corner: 'lotus', burst: null },
  rakhi:       { match: /raksha bandhan|rakhi/i, name: 'Raksha Bandhan', emoji: '🪢', top: 'toran', corner: null, burst: null },
  janmashtami: { match: /janmashtami|janmastami|krishna jayanti|gokulashtami/i, name: 'Janmashtami', emoji: '🦚', top: 'peacock', corner: null, burst: null, hat: 'feather' },
  ganesh:      { match: /ganesh|vinayaka|vinayagar|vinayak/i, name: 'Ganesh Chaturthi', emoji: '🌺', top: 'toran', corner: null, burst: null },
  onam:        { match: /onam/i, name: 'Onam', emoji: '🌼', top: 'onam', corner: 'pookalam', burst: null },
  navratri:    { match: /navratri|navaratri|durga puja|durga ashtami|maha navami|ayudha puja|saraswati puja/i, name: '', emoji: '🪔', top: 'toran', corner: null, burst: null },
  dussehra:    { match: /dussehra|dasara|dussera|vijaya ?dashami/i, name: 'Dussehra', emoji: '🏹', top: 'toran', corner: null, burst: null },
  diwali:      { match: /diwali|deepavali|deepawali|lakshmi puja|govardhan|bhai dooj|bhai duj|narak chaturdashi|kali puja/i, name: 'Diwali', emoji: '🪔', top: 'lights', corner: 'diyas', burst: null, held: 'diya' },
  chhath:      { match: /chhath|chhat puja/i, name: 'Chhath Puja', emoji: '🌅', top: 'toran', corner: 'diyas', burst: null, held: 'diya' },
  gurpurab:    { match: /guru nanak|gurpurab|gurupurab|prakash (parv|utsav)/i, name: 'Gurpurab', emoji: '🪔', top: 'lights', corner: 'diyas', burst: null, held: 'diya' },
  buddha:      { match: /buddha purnima|buddha jayanti|vesak/i, name: 'Buddha Purnima', emoji: '🪷', top: null, corner: 'lotus', burst: null },
  mahavir:     { match: /mahavir/i, name: 'Mahavir Jayanti', emoji: '🪷', top: null, corner: 'lotus', burst: null },
  christmas:   { match: /christmas|xmas/i, name: 'Christmas', greet: 'Merry Christmas', emoji: '🎄', top: 'lights', corner: null, burst: 'snow', hat: 'santa' },
  newyear:     { match: /^new year|new year'?s day/i, name: 'New Year', emoji: '🎉', top: 'lights', corner: null, burst: 'confetti', hat: 'party', held: 'balloon' },
};
/* days that are not celebrations: no festive look, even if a festival rule above would match */
const SOLEMN = /good friday|milad|muharram|ashura|martyrdom|shaheedi|shivaratri|shivratri|holika dahan|mahalaya|ambedkar|gandhi|bakrid eve/i;

/* Built-in pan-India festival days. Lunar festivals move every year, and Eid depends on the moon: the company's
   own holiday list (set by HR) always wins over these. Update once a year. */
const FEST_DATES = {
  '2026-12-24': 'christmas', '2026-12-25': 'christmas', '2026-12-31': 'newyear',
  '2027-01-01': 'newyear', '2027-01-13': 'lohri', '2027-01-14': 'sankranti', '2027-01-15': 'sankranti',
  '2027-01-26': 'republic', '2027-03-10': 'eid', '2027-03-22': 'holi', '2027-03-23': 'holi',
  '2027-04-14': 'newyearIn', '2027-08-15': 'independence', '2027-08-17': 'rakhi', '2027-08-25': 'janmashtami',
  '2027-09-04': 'ganesh', '2027-09-12': 'onam', '2027-10-09': 'dussehra',
  '2027-10-28': 'diwali', '2027-10-29': 'diwali', '2027-10-30': 'diwali', '2027-11-14': 'gurpurab',
  '2027-12-24': 'christmas', '2027-12-25': 'christmas', '2027-12-31': 'newyear',
};
const NAMES_IN = { '2027-04-14': 'Baisakhi, Vishu and Puthandu' };

function fromName(name) {
  if (!name || SOLEMN.test(name)) return null;
  const key = Object.keys(FESTIVALS).find(k => FESTIVALS[k].match.test(name));
  return key ? { key, name } : null;
}

function festivalToday() {
  const q = new URLSearchParams(location.search).get('festival');
  if (q && FESTIVALS[q]) return { key: q, ...FESTIVALS[q], label: FESTIVALS[q].name || q, preview: true };
  if (!enabled()) return null;
  const today = iso(new Date());
  const listed = S.holidays && S.holidays[today];
  if (listed && SOLEMN.test(listed)) return null;
  const hit = fromName(listed) || (FEST_DATES[today] ? { key: FEST_DATES[today], name: NAMES_IN[today] || '' } : null);
  if (!hit) return null;
  const f = FESTIVALS[hit.key];
  return { key: hit.key, ...f, label: f.name || hit.name || listed || '' };
}

/* ---------- weather outfits (season by city and month) ---------- */
/* each zone: Jan..Dec as h(ot), r(ain), c(old), k (cool), m(ild) */
const ZONES = {
  north:      { label: 'North India (Delhi, Jaipur, Lucknow, Chandigarh)', months: 'ckmhhhrrrmkc' },
  westdry:    { label: 'Gujarat and central India (Ahmedabad, Nagpur, Indore)', months: 'kmhhhhrrrmmk' },
  westcoast:  { label: 'West coast (Mumbai, Goa, Mangaluru)', months: 'mmmhhrrrrmmm' },
  deccan:     { label: 'Deccan (Bengaluru, Hyderabad, Pune, Coimbatore)', months: 'kmhhhrrrrrmk' },
  tamilcoast: { label: 'Tamil Nadu and Andhra coast (Chennai, Madurai, Vizag)', months: 'mmhhhhhhmrrr' },
  kerala:     { label: 'Kerala (Kochi, Thiruvananthapuram, Kozhikode)', months: 'mmhhrrrrrrrm' },
  east:       { label: 'East and North-east (Kolkata, Bhubaneswar, Guwahati)', months: 'kmhhhrrrrmmk' },
  hills:      { label: 'Hill towns (Shimla, Dehradun, Darjeeling, Srinagar)', months: 'cckmmmrrmmkc' },
};
const CITY_ZONE = [
  [/delhi|gurugram|gurgaon|noida|faridabad|ghaziabad|lucknow|kanpur|jaipur|chandigarh|mohali|panchkula|ludhiana|amritsar|jalandhar|agra|varanasi|prayagraj|allahabad|meerut|patna|haryana|punjab|uttar pradesh|rajasthan|bihar/i, 'north'],
  [/ahmedabad|gandhinagar|surat|vadodara|baroda|rajkot|nagpur|indore|bhopal|raipur|gujarat|madhya pradesh/i, 'westdry'],
  [/mumbai|bombay|navi mumbai|thane|goa|panaji|mangaluru|mangalore|udupi|ratnagiri/i, 'westcoast'],
  [/bengaluru|bangalore|hyderabad|secunderabad|pune|mysuru|mysore|coimbatore|hubli|belagavi|nashik|aurangabad|karnataka|telangana|maharashtra/i, 'deccan'],
  [/chennai|madras|puducherry|pondicherry|madurai|tiruchirappalli|trichy|tirupattur|vellore|salem|tirunelveli|thanjavur|visakhapatnam|vizag|vijayawada|nellore|tamil nadu|andhra/i, 'tamilcoast'],
  [/kochi|cochin|ernakulam|thiruvananthapuram|trivandrum|kozhikode|calicut|thrissur|kollam|kerala/i, 'kerala'],
  [/kolkata|calcutta|howrah|bhubaneswar|cuttack|guwahati|ranchi|jamshedpur|siliguri|west bengal|odisha|orissa|assam/i, 'east'],
  [/shimla|dehradun|mussoorie|darjeeling|srinagar|shillong|gangtok|manali|ooty|udhagamandalam|kodaikanal|nainital|himachal|uttarakhand|kashmir|sikkim|meghalaya/i, 'hills'],
];
const myLocation = () => { const me = (S.staff || []).find(p => p.id === S.me) || S.self || {}; return String(me.loc || ''); };
function zone() {
  const picked = store.get('zone', 'auto');
  if (ZONES[picked]) return picked;
  const loc = myLocation();
  const hit = CITY_ZONE.find(([re]) => re.test(loc));
  return hit ? hit[1] : '';
}
const SEASON = { h: 'hot', r: 'rain', c: 'cold', k: 'cool', m: 'mild' };
function weather() {
  const q = new URLSearchParams(location.search).get('weather');
  const kind = q && Object.values(SEASON).includes(q) ? q : enabled() && zone() ? SEASON[ZONES[zone()].months[new Date().getMonth()]] : '';
  const h = new Date().getHours();
  switch (kind) {
    case 'hot': return { kind, hat: 'sunhat', held: h >= 11 && h < 17 ? 'cooldrink' : '', cool: h >= 11 && h < 17 };
    case 'rain': return { kind, hat: 'hood', held: 'umbrella' };
    case 'cold': return { kind, hat: 'beanie', held: 'tea' };
    case 'cool': return { kind, hat: 'beanie', held: '' };
    default: return null;
  }
}

/* ---------- decorations ---------- */
const svgUrl = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const rope = '<path d="M0 3 Q30 13 60 3 T120 3" stroke="#8d6e63" stroke-width="1.4" fill="none"/>';
const flower = (x, y, a, b) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${a}"/><circle cx="${x}" cy="${y}" r="2.6" fill="${b}"/>`;
const leaf = (x, y) => `<path d="M${x} ${y - 2}q5 7 0 16q-5-9 0-16z" fill="#3a8f3a"/>`;
const STRIPS = {
  toran: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="30">${rope}${flower(12, 10, '#f59e0b', '#ea580c')}${leaf(30, 9)}${flower(48, 12, '#fbbf24', '#f97316')}${flower(72, 12, '#f59e0b', '#ea580c')}${leaf(90, 9)}${flower(108, 10, '#fbbf24', '#f97316')}</svg>`,
  onam: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="30">${rope}${flower(12, 10, '#fde047', '#fff7cc')}${leaf(30, 9)}${flower(48, 12, '#ffffff', '#facc15')}${flower(72, 12, '#fde047', '#f97316')}${leaf(90, 9)}${flower(108, 10, '#ffffff', '#facc15')}</svg>`,
  peacock: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="30">${rope}${[14, 44, 74, 104].map(x => `<ellipse cx="${x}" cy="14" rx="5" ry="8" fill="#0f766e"/><ellipse cx="${x}" cy="15" rx="2.6" ry="4" fill="#1e3a8a"/><circle cx="${x}" cy="15" r="1.4" fill="#facc15"/>`).join('')}</svg>`,
  bunting: `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="24"><path d="M0 2h96" stroke="#9ca3af" stroke-width="1"/><path d="M2 2h26l-13 18z" fill="#FF9933"/><path d="M34 2h26l-13 18z" fill="#ffffff" stroke="#d1d5db" stroke-width=".6"/><path d="M66 2h26l-13 18z" fill="#138808"/></svg>`,
  lanterns: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="34"><path d="M0 2h120" stroke="#a16207" stroke-width="1"/><path d="M30 2v6M90 2v10" stroke="#a16207" stroke-width="1"/><path d="M24 8h12l3 6-3 12h-12l-3-12z" fill="#f59e0b"/><ellipse cx="30" cy="17" rx="3" ry="5" fill="#fff3c4"/><path d="M84 12h12l3 6-3 12h-12l-3-12z" fill="#0d9488"/><ellipse cx="90" cy="21" rx="3" ry="5" fill="#fff3c4"/><path d="M58 10l1.5 3.2 3.5.4-2.6 2.3.8 3.4-3.2-1.8-3.2 1.8.8-3.4-2.6-2.3 3.5-.4z" fill="#facc15"/></svg>`,
  lights: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="22"><path d="M0 3 Q30 12 60 3 T120 3" stroke="#6b7280" stroke-width="1" fill="none"/>${[[10, '#f43f5e'], [30, '#facc15'], [50, '#22c55e'], [70, '#38bdf8'], [90, '#f97316'], [110, '#a855f7']].map(([x, c], i) => `<ellipse cx="${x}" cy="${i % 2 ? 12 : 9}" rx="3.2" ry="4.6" fill="${c}"/>`).join('')}</svg>`,
  colours: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="20">${[[8, '#ec4899'], [26, '#facc15'], [44, '#22c55e'], [62, '#3b82f6'], [80, '#a855f7'], [98, '#f97316'], [114, '#06b6d4']].map(([x, c], i) => `<circle cx="${x}" cy="${6 + (i % 3) * 4}" r="${3 + (i % 2) * 2}" fill="${c}" opacity=".75"/>`).join('')}</svg>`,
};
const CORNERS = {
  diyas: `<svg viewBox="0 0 220 60" aria-hidden="true">${[20, 65, 110, 155, 200].map(x => `<path d="M${x - 16} 44q16 14 32 0z" fill="#b45309"/><path d="M${x - 12} 44q12 6 24 0" fill="#f59e0b"/><path class="fl" d="M${x} 40q-5-8 0-16q5 8 0 16z" fill="#fbbf24"/>`).join('')}</svg>`,
  pongal: '<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M18 118l6-96M102 118l-6-96" stroke="#7c3f1d" stroke-width="5"/><path d="M14 30l10-14 6 14M106 30l-10-14-6 14" fill="#3a8f3a"/><path d="M30 70q30-8 60 0l-4 40q-26 10-52 0z" fill="#c2410c"/><path d="M30 70q30-8 60 0" stroke="#fde68a" stroke-width="5" fill="none"/><path class="boil" d="M40 66q6-16 12-4q6-14 12 0q6-16 12-2" fill="#fff7ed" stroke="#fde68a" stroke-width="2"/><path d="M34 92h52" stroke="#facc15" stroke-width="4"/></svg>',
  bonfire: '<svg viewBox="0 0 120 110" aria-hidden="true"><path d="M20 104l80-18M20 86l80 18" stroke="#7c3f1d" stroke-width="7" stroke-linecap="round"/><path class="fl" d="M60 88q-26-14-8-46q2 16 12 10q-4-22 10-36q-2 26 12 40q10 20-26 32z" fill="#f97316"/><path class="fl" d="M60 88q-12-8-4-24q4 8 8 4q6 10 4 20z" fill="#fde047"/></svg>',
  pookalam: '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="#f97316"/><circle cx="60" cy="60" r="44" fill="#facc15"/><circle cx="60" cy="60" r="32" fill="#fef9c3"/><circle cx="60" cy="60" r="20" fill="#dc2626"/><circle cx="60" cy="60" r="9" fill="#16a34a"/>' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<ellipse cx="60" cy="10" rx="6" ry="9" fill="#fff" transform="rotate(${a} 60 60)"/>`).join('') + '</svg>',
  lotus: '<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M60 70q-30-6-40-36q22 4 40 30q18-26 40-30q-10 30-40 36z" fill="#f9a8d4"/><path d="M60 70q-12-24 0-56q12 32 0 56z" fill="#f472b6"/><path d="M20 72h80" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/></svg>',
};

let layer, top, corner;
function build() {
  if (layer) return;
  layer = document.createElement('div'); layer.id = 'festive'; layer.setAttribute('aria-hidden', 'true');
  top = document.createElement('div'); top.className = 'fest-top';
  corner = document.createElement('div'); corner.className = 'fest-corner';
  layer.append(top, corner);
  document.body.appendChild(layer);
}
const onHome = () => !location.hash || /^#\/?(home)?(\/0)?$/.test(location.hash);

function burst(kind) {
  if (still()) return;
  const box = document.createElement('div'); box.className = 'fest-burst ' + kind; box.setAttribute('aria-hidden', 'true');
  const N = { confetti: 70, snow: 60, colours: 9, kites: 4 }[kind] || 0;
  const COLS = ['#f43f5e', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#f97316', '#ec4899'];
  for (let i = 0; i < N; i++) {
    const p = document.createElement('i');
    p.style.left = Math.round(Math.random() * 100) + 'vw';
    p.style.animationDelay = (Math.random() * (kind === 'kites' ? 3 : 1.2)).toFixed(2) + 's';
    if (kind === 'confetti' || kind === 'colours') p.style.background = COLS[i % COLS.length];
    if (kind === 'colours') { p.style.top = Math.round(10 + Math.random() * 70) + 'vh'; p.style.width = p.style.height = (120 + Math.random() * 160) + 'px'; }
    if (kind === 'kites') { p.style.top = (6 + i * 9) + 'vh'; p.style.left = '-60px'; p.innerHTML = `<svg viewBox="0 0 40 60"><path d="M20 2l16 18-16 18-16-18z" fill="${COLS[i % COLS.length]}"/><path d="M20 2v36M4 20h32" stroke="#fff" stroke-width="1.2"/><path d="M20 38q4 10-2 20" stroke="#94a3b8" fill="none"/></svg>`; }
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), kind === 'kites' ? 16000 : kind === 'snow' ? 9000 : 4000);
}

function apply() {
  build();
  const f = festivalToday();
  document.body.classList.toggle('festive', !!f);
  document.body.dataset.festival = f ? f.key : '';
  top.style.backgroundImage = f && f.top ? svgUrl(STRIPS[f.top]) : '';
  top.className = 'fest-top' + (f && f.top ? ' on ' + f.top : '');
  corner.innerHTML = f && f.corner && onHome() ? CORNERS[f.corner] : '';
  corner.className = 'fest-corner' + (f && f.corner && onHome() ? ' on ' + f.corner : '');
  if (f && f.burst) {
    const k = 'burst-' + iso(new Date()) + '-' + f.key;
    if (f.preview || store.get(k, '') !== 'done') { store.set(k, 'done'); setTimeout(() => burst(f.burst), 600); }
  }
  document.dispatchEvent(new Event('hupi:look')); /* Hupi changes clothes */
}

HX.festive = {
  today: festivalToday,
  weather,
  greeting() { const f = festivalToday(); return f && f.label ? `${f.greet || 'Happy ' + f.label}` : ''; },
  emoji() { const f = festivalToday(); return f ? f.emoji : ''; },
  zones: () => Object.entries(ZONES).map(([k, z]) => [k, z.label]),
  zone, myLocation,
  refresh: apply,
};

/* the holiday list and the person's location load after start: apply again once they are there, then daily */
let tries = 0;
const wait = setInterval(() => { tries++; if (S.holidays || tries > 20) { clearInterval(wait); apply(); } }, 1500);
addEventListener('hashchange', () => { if (layer) { const f = festivalToday(); corner.innerHTML = f && f.corner && onHome() ? CORNERS[f.corner] : ''; corner.className = 'fest-corner' + (f && f.corner && onHome() ? ' on ' + f.corner : ''); } });
setInterval(apply, 30 * 60 * 1000);
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', apply); else apply();
})();
