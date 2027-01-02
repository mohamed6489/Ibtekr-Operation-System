const add = document.querySelector('[data-sf-add]');
const bar = document.querySelector('[data-sf-buy-bar]');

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
