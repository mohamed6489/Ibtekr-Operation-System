// SF-013 · which old widget becomes which block of the new site, and which ones the new site does not draw at all.
// One table, so the import never guesses: a widget that is not here stops the run with the page's own address
// (brief §3). The shapes of the blocks are the ones spec §5 names.
//
// `takes` says what the widget brings: words, a picture, a link, a number — the block builder reads them in that order.

/** The widgets whose words become prose: a heading over a paragraph is the commonest section of the old site. */
const TEXT = ['heading.default', 'text-editor.default', 'wd_text_block.default', 'wd_title.default'];

/** The widgets that bring one picture, and nothing else. */
const PICTURE = ['image.default', 'wd_image_or_svg.default'];

/**
 * Every widget of the old site, and what the new one does with it:
 *   prose · picture · feature · points · team · look · video · quotes · faq · form · products · tiles · banner ·
 *   club · posts · story · photos — a block of spec §5; or `skip`, which the new site does not draw at all.
 */
export const WIDGETS = {
  'heading.default': 'prose',
  'text-editor.default': 'prose',
  'wd_text_block.default': 'prose',
  'wd_title.default': 'prose',
  // a picture on its own is words with a picture in them: the nine kinds have no kind of their own for it
  'image.default': 'prose',
  'wd_image_or_svg.default': 'prose',
  'button.default': 'prose',
  'icon.default': 'skip',
  'wd_list.default': 'prose',
  'wd_infobox.default': 'points',
  'social-icons.default': 'skip',
  'sidebar.default': 'skip',
  'wpml-language-switcher.default': 'skip',
  'wd_extra_menu_list.default': 'skip',
  'wd_marquee.default': 'skip',
  'wd_action-icon.default': 'skip',
  'shortcode.default': 'unknown',
  'html.default': 'unknown',
  'nested-carousel.default': 'unknown',
  'wd_slider.default': 'unknown',
  'divider.default': 'skip',
  'icon-box.default': 'points',
  'video.default': 'video',
  'counter.default': 'points',
  'form.default': 'form',
  'call-to-action.default': 'feature',
  'wd_product_categories.default': 'tiles',
  'wd_button.default': 'prose',
  'wd_instagram.default': 'skip',
  'wd_shop_archive_orderby.default': 'skip',
  'wd_archive_products.default': 'products',
  'wd_shop_archive_view.default': 'skip',
  'wd_shop_archive_result_count.default': 'skip',
  'wd_wc_breadcrumb.default': 'skip',
  'wd_wc_notices.default': 'skip',
  'wd_page_title.default': 'skip',
  'wd_builder_off_canvas_column_btn.default': 'skip',
  'wd_products_brands.default': 'tiles',
  'wd_video.default': 'video',
  'price-table.default': 'points',
  'testimonial.default': 'quotes',
  'wd_accordion.default': 'faq',
  'toggle.default': 'faq',
  'wd_contact_form_7.default': 'form',
  'wd_blog.default': 'posts',
  'wd_nested_carousel.default': 'through',
  'wd_popup.default': 'skip',
  'wd_timeline.default': 'points',
  'wd_banner_carousel.default': 'banner',
  'wd_products_tabs.default': 'products',
  'wd_products.default': 'products',
  'wd_image_hotspot.default': 'look',
  'wd_images_gallery.default': 'photos',
};

/**
 * The widgets that only carry other things: a slider, a carousel, a tab strip, a saved template pulled in by a
 * shortcode. Their own content is read as if it stood in the page, and the wrapper itself makes no block.
 */
export const PASS_THROUGH = ['nested-carousel', 'wd_nested_carousel', 'shortcode', 'wd_slider', 'wd_tabs'];

/** Whether a widget is a wrapper to read through, rather than a block of its own. */
export const passesThrough = (kind) => PASS_THROUGH.includes(baseOf(kind));

/** What one widget is, by its own name: its kind as the page writes it, without the `.default` suffix. */
export const baseOf = (kind) => String(kind || '').split('.')[0];

/**
 * What the new site does with one widget: a block kind, `skip`, or `unknown` when the table has not met it. The raw
 * HTML widget is the shop's own hand-written section, so what it holds is read before it is called anything.
 */
export function blockOfWidget(kind, html = '') {
  if (passesThrough(kind)) return 'through';
  if (kind === 'html.default') {
    if (/ibtekr-categor(y|ies)/.test(html)) return 'tiles';
    if (/ibtekr-(ar-)?color-categories/.test(html)) return 'tiles';
    return 'unknown';
  }
  return WIDGETS[String(kind)] || WIDGETS[`${baseOf(kind)}.default`] || 'unknown';
}

/** The blocks a box makes: the kinds of its widgets, in the order they stand, with the repeated ones kept. */
export const blocksOfBox = (box) => (box.widgets || []).map((widget) => blockOfWidget(widget.kind, widget.html));

/** Whether a box draws nothing at all: every widget in it is one the new site skips. */
export const boxSkips = (box) => blocksOfBox(box).every((one) => one === 'skip');
