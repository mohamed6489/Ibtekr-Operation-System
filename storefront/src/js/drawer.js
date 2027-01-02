// The drawer a phone opens: the ✕, Back, Escape and a press outside it — and the page stays where the visitor left it.
const dlg = document.querySelector('[data-sf-drawer]');
const openBtn = document.querySelector('[data-sf-open]');
let pushed = false;

function shutDrawer() {
  if (!dlg || !dlg.open) return;
  dlg.close();
  if (!pushed) return;
  pushed = false;
  history.back();
}

function openDrawer() {
  if (!dlg || dlg.open) return;
  const at = scrollY;
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
  // the browser puts the focus in the dialog and takes the page with it: put the page back where the visitor left it
  const back = () => {
    if (scrollY !== at) scrollTo(0, at);
  };
  back();
  requestAnimationFrame(back);
  setTimeout(back, 0);
  try {
    history.pushState({ sfDrawer: 1 }, '');
    pushed = true;
  } catch (e) {
    pushed = false;
  }
}

/** What can turn by itself may turn; everything behind the drawer does not. */
function still(event) {
  if (!dlg || !dlg.open) return;
  for (let t = event.target; t && t !== document.body; t = t.parentElement) {
    const over = getComputedStyle(t).overflowY;
    if ((over === 'auto' || over === 'scroll') && t.scrollHeight > t.clientHeight + 2) return;
  }
  event.preventDefault();
}

if (openBtn) {
  openBtn.addEventListener('click', (event) => {
    event.preventDefault();
    openDrawer();
  });
}
if (dlg) {
  dlg.addEventListener('click', (event) => {
    const shut = event.target.closest ? event.target.closest('[data-sf-close]') : null;
    if (!shut && event.target !== dlg) return;
    event.preventDefault();
    shutDrawer();
  });
  dlg.addEventListener('cancel', (event) => {
    event.preventDefault();
    shutDrawer();
  });
}
addEventListener('wheel', still, { passive: false, capture: true });
addEventListener('touchmove', still, { passive: false, capture: true });
addEventListener('popstate', () => {
  if (!dlg || !dlg.open) return;
  dlg.close();
  pushed = false;
});
