/* NUI-22: pre-boarding page for a new joiner. The link carries a one-time token; the details go straight to the
   employee record in the HR system and the link stops working once they are sent. */
(() => {
  const $ = s => document.querySelector(s);
  const t = new URLSearchParams(location.search).get('t') || '';
  const sub = $('#sub'), form = $('#pre-form'), err = $('#err'), go = $('#go');
  const show = msg => { err.textContent = msg; err.classList.add('on'); err.scrollIntoView({ block: 'nearest' }); };
  const theme = $('#theme');
  const paint = () => { const dark = document.documentElement.dataset.theme === 'dark'; theme.innerHTML = dark
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>'; };
  if (theme) { paint(); theme.addEventListener('click', () => { const n = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem('huptle-theme', n); } catch (e) {} paint(); }); }
  const day = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  fetch('/api/v1/preboard/form?t=' + encodeURIComponent(t), { credentials: 'same-origin' })
    .then(async r => ({ ok: r.ok, j: await r.json().catch(() => ({})) }))
    .then(({ ok, j }) => {
      if (!ok) { sub.textContent = j.error || 'This link is not valid.'; return; }
      $('#title').textContent = `Welcome, ${j.name}!`;
      sub.textContent = `${j.company} is looking forward to having you${j.joining ? ' from ' + day(j.joining) : ''}. A few details help HR get everything ready for your first day.`;
      if (j.email) $('#personal_email').value = j.email;
      form.hidden = false;
    })
    .catch(() => { sub.textContent = 'Could not reach Huptle. Check your connection and reload.'; });
  $('#same').addEventListener('change', e => { if (e.target.checked) $('#permanent_address').value = $('#current_address').value; });
  form.addEventListener('submit', e => {
    e.preventDefault(); err.classList.remove('on');
    const body = Object.fromEntries(new FormData(form)); body.t = t;
    if ((body.bank_ac_no || '') !== (body.bank_ac_no_confirm || '')) return show('The account numbers do not match.');
    go.disabled = true; const label = go.innerHTML; go.innerHTML = '<span class="spin"></span><span>Sending…</span>';
    fetch('/api/v1/preboard/form', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send your details.'); form.hidden = true; sub.hidden = true; $('#done').classList.add('on'); })
      .catch(e2 => { go.disabled = false; go.innerHTML = label; show(e2.message); });
  });
})();
