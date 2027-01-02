const runs = [...document.querySelectorAll('[data-sf-run]')];
const RTL = document.documentElement.dir === 'rtl';

const trackOf = (run) => run.querySelector('[data-sf-track]') || run;

const mostOf = (track) => Math.max(0, track.scrollWidth - track.clientWidth);

function endsOf(track) {
  const at = Math.abs(track.scrollLeft);
  const most = mostOf(track);
  return { start: at <= 2, end: at >= most - 2 };
}

function go(track, by) {
  const at = track.scrollLeft;
  const most = mostOf(track);
  const want = at + by;
  const far = by > 0 ? Math.min(want, most) : Math.max(want, -most);
  track.scrollTo({ left: far, behavior: 'smooth' });
}

function paintArrows(run) {
  const track = trackOf(run);
  const back = run.querySelector('[data-sf-back]');
  const next = run.querySelector('[data-sf-next]');
  const { start, end } = endsOf(track);
  if (back) back.hidden = start;
  if (next) next.hidden = end;
}

for (const run of runs) {
  const track = trackOf(run);
  const back = run.querySelector('[data-sf-back]');
  const next = run.querySelector('[data-sf-next]');
  const page = () => (RTL ? -track.clientWidth : track.clientWidth);
  if (next) next.addEventListener('click', () => go(track, page()));
  if (back) back.addEventListener('click', () => go(track, -page()));
  track.addEventListener('scroll', () => paintArrows(run), { passive: true });
  addEventListener('resize', () => paintArrows(run));
  paintArrows(run);
}
