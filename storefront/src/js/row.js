// A row of products that runs sideways: the arrows a mouse gets, one page of cards at a time, and they stop where the
// row stops. Without a script the row still runs under the finger, and no arrow is drawn.
const runs = [...document.querySelectorAll('[data-sf-run]')];
const RTL = document.documentElement.dir === 'rtl';

/** The element that scrolls inside a row: its track, or the row itself when there is no track. */
const trackOf = (run) => run.querySelector('[data-sf-track]') || run;

/** How far a row can go: nothing when its cards fit in sight. */
const mostOf = (track) => Math.max(0, track.scrollWidth - track.clientWidth);

/** Where a row stands: at its start, at its end, or between the two — the same in both directions. */
function endsOf(track) {
  const at = Math.abs(track.scrollLeft);
  const most = mostOf(track);
  return { start: at <= 2, end: at >= most - 2 };
}

/** One press: as wide as the row is, and never past the last card. */
function go(track, by) {
  const at = track.scrollLeft;
  const most = mostOf(track);
  const want = at + by;
  const far = by > 0 ? Math.min(want, most) : Math.max(want, -most);
  track.scrollTo({ left: far, behavior: 'smooth' });
}

/** Puts the arrows where the row stands: one at a side that has more cards, none at a side that has none. */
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
