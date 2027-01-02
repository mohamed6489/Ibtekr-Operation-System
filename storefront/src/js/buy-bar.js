// SF-011 · the bar at the foot of a phone: it appears when the add button has left the screen, carries the price, and
// presses the same button. It never covers the message button or the shell's own bottom bar (spec §2 row 35).
const add = document.querySelector('[data-sf-add]');
const bar = document.querySelector('[data-sf-buy-bar]');

/** Shows the bar while the add button is out of sight, and hides it the moment it is back. */
function watch() {
  if (!add || !bar) return;
  if (typeof IntersectionObserver !== 'function') return;
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) bar.hidden = entry.isIntersecting;
  }, { threshold: 0 });
  seen.observe(add);
}

if (add && bar) {
  bar.querySelector('[data-sf-buy-bar-add]')?.addEventListener('click', () => add.click());
  watch();
}
