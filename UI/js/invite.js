/* NUI-15: personal invite page. The link carries a one-time token; the person sets their name and password and is signed in. */
(() => {
  const $ = s => document.querySelector(s);
  const t = new URLSearchParams(location.search).get('t') || '';
  const sub = $('#sub'), form = $('#invite-form'), err = $('#err'), go = $('#go');
  const show = msg => { err.textContent = msg; err.classList.add('on'); };
  const theme = $('#theme');
  const paint = () => { const dark = document.documentElement.dataset.theme === 'dark'; theme.innerHTML = dark
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>'; };
  if (theme) { paint(); theme.addEventListener('click', () => { const n = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem('huptle-theme', n); } catch (e) {} paint(); }); }
  fetch('/api/v1/invites/accept?t=' + encodeURIComponent(t), { credentials: 'same-origin' })
    .then(async r => ({ ok: r.ok, j: await r.json().catch(() => ({})) }))
    .then(({ ok, j }) => {
      if (!ok) { sub.textContent = j.error || 'This invite link is not valid.'; return; }
      sub.textContent = j.by ? `${j.by} invited you. Set your name and a password to get started.` : 'Set your name and a password to get started.';
      $('#email').value = j.email; $('#name').value = j.name || ''; form.hidden = false;
      ($('#name').value ? $('#password') : $('#name')).focus();
    })
    .catch(() => { sub.textContent = 'Could not reach Huptle. Check your connection and reload.'; });
  $('#eye').addEventListener('click', e => { const p = $('#password'), h = p.type === 'password'; p.type = h ? 'text' : 'password'; e.currentTarget.textContent = h ? 'Hide' : 'Show'; e.currentTarget.setAttribute('aria-pressed', h); });
  form.addEventListener('submit', e => {
    e.preventDefault(); err.classList.remove('on');
    const name = $('#name').value.trim(), password = $('#password').value;
    if (name.length < 2) { $('#name').focus(); return show('Enter your name.'); }
    if (password.length < 8) { $('#password').focus(); return show('Your password must be at least 8 characters.'); }
    go.disabled = true; const label = go.innerHTML; go.innerHTML = '<span class="spin"></span><span>Creating your account…</span>';
    fetch('/api/v1/invites/accept', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t, name, password }) })
      .then(async r => { if (r.ok) return location.replace('index.html#/home'); const j = await r.json().catch(() => ({})); throw new Error(j.error || 'Could not create the account.'); })
      .catch(e2 => { go.disabled = false; go.innerHTML = label; show(e2.message); });
  });
})();
