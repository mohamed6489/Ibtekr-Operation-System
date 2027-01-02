const strip = document.querySelector('[data-sf-slides]');
const thumbs = [...document.querySelectorAll('[data-sf-thumb]')];
const dots = [...document.querySelectorAll('[data-sf-dot]')];
const counter = document.querySelector('[data-sf-pics]');

function slidesOf() {
  return [...(strip ? strip.children : [])];
}

function paint() {
  if (!strip) return;
  const width = strip.clientWidth || 1;
  const at = Math.round(strip.scrollLeft / width);
  for (const dot of dots) dot.classList.toggle('sf-dot-on', Number(dot.dataset.sfDot) === at);
  for (const thumb of thumbs) thumb.parentElement.classList.toggle('sf-thumb-on', Number(thumb.dataset.sfThumb) === at);
  if (counter) counter.textContent = `${at + 1} / ${slidesOf().length}`;
}

function goTo(index) {
  if (!strip) return;
  const width = strip.clientWidth || 1;
  strip.scrollTo({ left: Math.round(index * width), behavior: 'smooth' });
}

strip?.addEventListener('scroll', paint, { passive: true });
for (const dot of dots) dot.addEventListener('click', () => goTo(Number(dot.dataset.sfDot)));
for (const thumb of thumbs) {
  thumb.addEventListener('click', (event) => {
    event.preventDefault();
    goTo(Number(thumb.dataset.sfThumb));
  });
}
paint();

function openViewer(index) {
  const dialog = document.querySelector('[data-sf-viewer]');
  if (!dialog) return null;
  let at = index;
  const image = dialog.querySelector('[data-sf-viewer-img]');
  const show = (next) => {
    const ones = slidesOf();
    at = (next + ones.length) % ones.length;
    const src = ones[at]?.querySelector('img')?.currentSrc || ones[at]?.querySelector('img')?.src || '';
    if (image) image.src = src;
    dialog.dataset.sfAt = String(at);
  };
  dialog.dataset.sfOpen = '1';
  show(index);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  return { dialog, show };
}

const zoom = document.querySelector('[data-sf-zoom]');
if (zoom) {
  zoom.addEventListener('click', (event) => {
    event.preventDefault();
    openViewer(0);
  });
}

const viewer = document.querySelector('[data-sf-viewer]');
if (viewer) {
  viewer.addEventListener('click', (event) => {
    const at = Number(viewer.dataset.sfAt || 0);
    if (event.target === viewer || event.target.closest('[data-sf-viewer-close]')) {
      event.preventDefault();
      viewer.close();
    } else if (event.target.closest('[data-sf-viewer-prev]')) {
      event.preventDefault();
      openViewer((at - 1 + slidesOf().length) % slidesOf().length);
    } else if (event.target.closest('[data-sf-viewer-next]')) {
      event.preventDefault();
      openViewer((at + 1) % slidesOf().length);
    }
  });
  viewer.addEventListener('cancel', (event) => {
    event.preventDefault();
    viewer.close();
  });
}
