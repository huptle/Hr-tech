/* eslint-disable -- Dock auto-hide: slides away while reading (scroll down), returns on scroll up, near the bottom edge, or when a menu is open. */
(function () {
  let last = scrollY, hidden = false, tick = false;
  const dock = () => document.getElementById('dock');
  const fab = () => document.getElementById('botbtn');
  const menuOpen = () => !!document.querySelector('#dock .tray, #dock .dockbar button.open');
  function set(h) {
    if (h === hidden) return; hidden = h;
    document.body.classList.toggle('dock-away', h);
  }
  addEventListener('scroll', () => {
    if (tick) return; tick = true;
    requestAnimationFrame(() => {
      tick = false;
      const y = scrollY, dy = y - last;
      if (y < 80 || menuOpen()) set(false);
      else if (dy > 8) set(true);
      else if (dy < -8) set(false);
      if (Math.abs(dy) > 8) last = y;
    });
  }, { passive: true });
  addEventListener('mousemove', e => { if (hidden && innerHeight - e.clientY < 70) set(false); }, { passive: true });
  addEventListener('hashchange', () => { set(false); last = scrollY; });
  addEventListener('keydown', e => { if (e.key === 'Tab') set(false); });
})();
