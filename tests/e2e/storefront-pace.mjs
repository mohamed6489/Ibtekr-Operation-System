// SF-009 · test v1 · on e7f16421 · 2026-12-29 · its place in the repository: tests/e2e/storefront-pace.mjs
// What a screen is looked at with while its pictures come: whether it jumps, what was asked too large, and a scroll to
// the bottom at a finger's pace.

/** Adds up in `window.jump`, from before the page opens, every move of the layout the visitor did not ask for. */
export const watchJumps = (page) =>
  page.addInitScript(() => {
    window.jump = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.jump += entry.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });

/** The pictures drawn from a file far larger than the room they are shown in. */
export const oversized = (page) =>
  page.evaluate(() => {
    const shown = [...document.images].filter((image) => image.checkVisibility() && image.currentSrc && image.srcset);
    const measured = shown.map((image) => {
      const width = Number(image.currentSrc.match(/-(\d+)x\d+\.\w+$/)?.[1] ?? image.getAttribute('width'));
      return { file: image.currentSrc.split('/').pop(), width, room: image.getBoundingClientRect().width };
    });
    return measured.filter((picture) => picture.width > Math.max(420, picture.room * 2.1));
  });

/** Scrolls to the bottom at a finger's pace: four frames are drawn between one step and the next. */
export const scrollThrough = (page) =>
  page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) {
      scrollTo(0, y);
      for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame);
    }
  });
