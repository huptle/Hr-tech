/* eslint-disable -- Back button at the left of the top bar, before the logo. On Home that slot stays empty, so the logo never moves. */
(function () {
  let moved = false;                       // true once the person has navigated inside the app
  addEventListener('hashchange', () => { moved = true; });
  const onHome = () => !location.hash || /^#\/(home)?\/?$/.test(location.hash);
  const BACK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
  HX.hooks.push(() => {
    const bar = document.getElementById('topbar'); if (!bar) return;
    let b = bar.querySelector('.backbtn');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.className = 'backbtn';
      b.onclick = () => { if (moved && history.length > 1) history.back(); else HX.go('home'); };
      bar.prepend(b);
    }
    const home = onHome();               // on Home the slot stays empty so the logo never moves
    b.disabled = home; b.tabIndex = home ? -1 : 0;
    b.classList.toggle('is-home', home);
    b.title = 'Back'; b.setAttribute('aria-label', 'Go back'); b.setAttribute('aria-hidden', home ? 'true' : 'false');
    b.innerHTML = BACK;
  });
})();
