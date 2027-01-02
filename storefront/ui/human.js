// SF-018 · the box the human check renders in. It is empty until the page asks for it, and it carries the sitekey the
// server was configured with, never a literal. Brief: brief-SF-018-v1.md §2 (403 `human`), 18.9.
import { esc } from './escape.js';

/** The box the widget fills, and the line that says what it is for. */
export function humanBoxHtml(sitekey, say) {
  if (!sitekey) return '';
  const attr = esc(sitekey);
  return '<div class="human" data-sf-human>' +
    '<div class="hbox" data-sf-sitekey="' + attr + '"></div>' +
    '<p class="hsay" data-sf-say-for="human">' + esc(say || '') + '</p>' +
    '</div>';
}
