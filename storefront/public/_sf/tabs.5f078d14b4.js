const groups = [...document.querySelectorAll('[data-sf-tabs]')];

const partsOf = (group) => ({
  tabs: [...group.querySelectorAll('[role=tab]')],
  panels: [...group.querySelectorAll('[role=tabpanel]')],
});

function open(group, at) {
  const { tabs, panels } = partsOf(group);
  tabs.forEach((tab, i) => tab.setAttribute('aria-selected', i === at ? 'true' : 'false'));
  panels.forEach((panel, i) => {
    panel.hidden = i !== at;
  });
}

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
