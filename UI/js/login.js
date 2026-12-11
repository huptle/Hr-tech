/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* Behaviour for login.html and login-email.html */
(() => {
  const A = window.HuptleAuth;
  const $ = (s, r = document) => r.querySelector(s);
  const enter = () => location.replace('index.html#/home');

  /* NUI-1: already signed in on the server? go straight to the app */
  fetch('/api/v1/me', { credentials: 'same-origin' }).then(r => { if (r.ok) enter(); }).catch(() => {});

  /* theme toggle: same storage key as the app */
  const sun = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const moon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>';
  const themeBtn = $('#theme');
  const paintTheme = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    themeBtn.innerHTML = dark ? sun : moon;
    themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  };
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('huptle-theme', next); } catch (e) {}
    paintTheme();
  });
  paintTheme();

  /* NUI-1: Google and Microsoft are not connected yet; point people to email sign-in instead of a demo user */
  document.querySelectorAll('[data-sso]').forEach(btn => btn.addEventListener('click', () => {
    const note = $('#sso-note');
    if (note) { note.innerHTML = `<b>${btn.dataset.sso} sign-in is not available yet.</b> Use Sign in with Email with your Huptle HR account.`; note.classList.add('on'); }
  }));

  /* email and password */
  const form = $('#email-form');
  if (form) {
    const email = $('#email'), pass = $('#password'), err = $('#err'), go = $('#go');
    const show = msg => { err.textContent = msg; err.classList.add('on'); };
    $('#eye').addEventListener('click', e => {
      const hidden = pass.type === 'password'; pass.type = hidden ? 'text' : 'password';
      e.currentTarget.textContent = hidden ? 'Hide' : 'Show'; e.currentTarget.setAttribute('aria-pressed', hidden);
    });
    [email, pass].forEach(i => i.addEventListener('input', () => { err.classList.remove('on'); i.removeAttribute('aria-invalid'); }));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const v = email.value.trim();
      if (!A.validEmail(v)) { email.setAttribute('aria-invalid', 'true'); email.focus(); return show('Enter a valid work email, like name@company.com.'); }
      if (pass.value.length < 8) { pass.setAttribute('aria-invalid', 'true'); pass.focus(); return show('Your password must be at least 8 characters.'); }
      go.disabled = true;
      const label = go.innerHTML;
      go.innerHTML = '<span class="spin"></span><span>Signing in…</span>';
      /* NUI-1: real sign-in against the HR portal accounts */
      A.signIn(v.toLowerCase(), pass.value).then(error => {
        if (!error) return enter();
        go.disabled = false; go.innerHTML = label; pass.value = ''; pass.focus(); show(error);
      });
    });
    email.focus();
  }
})();
