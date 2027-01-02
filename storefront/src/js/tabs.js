// The tabs of a list of products: a press opens its list where the first one stood, and the arrow keys walk them. With
// no script every tab is a link to its own list, which is what it is without the press.
const groups = [...document.querySelectorAll('[data-sf-tabs]')];

/** The tabs and the panels of one group. */
const partsOf = (group) => ({
  tabs: [...group.querySelectorAll('[role=tab]')],
  panels: [...group.querySelectorAll('[role=tabpanel]')],
});

/** Opens one tab: its list in place of the others, and the tab that owns it marked as the one open. */
function open(group, at) {
  const { tabs, panels } = partsOf(group);
  tabs.forEach((tab, i) => tab.setAttribute('aria-selected', i === at ? 'true' : 'false'));
  panels.forEach((panel, i) => {
    panel.hidden = i !== at;
  });
}

/** Where a key takes the tabs: the first, the last, or the one beside — the way the page reads. */
function movedBy(key, at, count) {
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const forward = document.documentElement.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  if (key === forward) return (at + 1) % count;
  if (key !== (forward === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight')) return null;
  return (at - 1 + count) % count;
}

for (const group of groups) {
  const { tabs } = partsOf(group);
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', (event) => {
      event.preventDefault();
      open(group, i);
    });
    tab.addEventListener('keydown', (event) => {
      const at = movedBy(event.key, i, tabs.length);
      if (at === null) return;
      event.preventDefault();
      open(group, at);
      tabs[at].focus();
    });
  });
}
