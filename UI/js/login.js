/* eslint-disable -- static prototype scripts, not part of the Next.js app */
/* Behaviour for login.html and login-email.html */
(() => {
  const A = window.HuptleAuth;
  const $ = (s, r = document) => r.querySelector(s);
  const DEMO_USER = 'rahul.verma@huptle.com';
  const enter = () => location.replace('index.html#/home');

  if (A.get()) return enter();            // already signed in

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

  /* Google and Microsoft: no real provider connection yet, so this signs in the demo user */
  document.querySelectorAll('[data-sso]').forEach(btn => btn.addEventListener('click', () => {
    const via = btn.dataset.sso;
    document.querySelectorAll('[data-sso],.mail').forEach(b => b.disabled = true);
    const icon = btn.querySelector('svg'); const spin = document.createElement('span'); spin.className = 'spin';
    icon.replaceWith(spin);
    btn.lastElementChild.textContent = `Connecting to ${via}…`;
    setTimeout(() => { A.signIn(DEMO_USER, via); enter(); }, 900);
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
      go.innerHTML = '<span class="spin"></span><span>Signing in…</span>';
      setTimeout(() => { A.signIn(v.toLowerCase(), 'email'); enter(); }, 800);
    });
    email.focus();
  }
})();
