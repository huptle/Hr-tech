/* eslint-disable -- HAi button interactions: cursor-aware lean and a one-time friendly prompt with quick questions. */
(function () {
  const fab = document.getElementById('botbtn'); if (!fab) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Lean toward the cursor when it comes near
  if (!reduce && matchMedia('(hover:hover)').matches) {
    addEventListener('mousemove', e => {
      const r = fab.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy);
      if (d < 160) { const k = (1 - d / 160) * 0.16; fab.style.setProperty('--lx', dx * k + 'px'); fab.style.setProperty('--ly', dy * k + 'px'); }
      else { fab.style.setProperty('--lx', '0px'); fab.style.setProperty('--ly', '0px'); }
    }, { passive: true });
  }

  // One-time prompt per browser session
  let tip = null;
  const hide = () => { if (tip) { tip.classList.remove('show'); const t = tip; tip = null; setTimeout(() => t.remove(), 250); } };
  function show() {
    if (tip || sessionStorage.getItem('huptle-hai-tip') || !document.getElementById('bot').hidden) return;
    sessionStorage.setItem('huptle-hai-tip', '1');
    tip = document.createElement('div'); tip.id = 'haitip'; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-label', 'HAi suggestions');
    tip.innerHTML = '<button type="button" class="x" aria-label="Dismiss">×</button><b>Hi, I’m HAi.</b><span>Ask me about leave, payslips or holidays.</span><div class="q"><button type="button">My leave balance</button><button type="button">Next holiday</button></div>';
    document.body.append(tip);
    requestAnimationFrame(() => tip && tip.classList.add('show'));
    setTimeout(hide, 15000); /* NUI-60: the greeting goes away by itself so it does not keep covering the page */
    tip.querySelector('.x').onclick = hide;
    tip.querySelectorAll('.q button').forEach(b => b.onclick = () => {
      const text = b.textContent; hide();
      if (document.getElementById('bot').hidden) fab.click();
      const chip = [...document.querySelectorAll('#bot .chip')].find(c => c.textContent === text); if (chip) chip.click();
    });
  }
  setTimeout(show, 6000);
  fab.addEventListener('click', hide);
  addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  new MutationObserver(() => document.body.classList.contains('dock-away') && hide()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
