// SF-021 · «تخيّل»'s empty template: one mount, which the page's own code (loaded on a press, 21.8) fills inside a
// shadow root, and the line a reader without a script reads. The page draws nothing itself: it is the old site's code.
import { esc } from '../ui/escape.js';
import { imagineWords } from '../words/imagine.js';

/** The page whole: the mount the bundle looks for, and the sentence when there is no script. */
export function draw({ lang = 'en' } = {}) {
  const words = imagineWords(lang);
  return `<section class="sf-imagine" data-sf-imagine-page>
  <div class="sf-imagine-mount" id="ibtekr-imagine" data-sf-imagine-mount aria-busy="true">
    <p class="sf-note sf-imagine-wait">${esc(words.loading)}</p>
  </div>
  <noscript><p class="sf-note">${esc(words.noScript)}</p></noscript>
</section>`;
}
