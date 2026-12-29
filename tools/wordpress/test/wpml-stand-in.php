<?php
/* TEST ONLY — never on the real site. A stand-in for WPML (a paid plugin we cannot run here) on the throwaway WordPress run.sh makes.
   It copies the behaviour the bridge depends on, as WPML's own public code shows it (woocommerce-multilingual 5.9.3):
   - a term is keyed by its term_taxonomy_id ('tax_category'), a post by its id ('post_post');
   - get_term() answers with the current language's copy of the term, get_terms() and WP_Query are filtered by the current language;
   - a new post or term takes the current language; wpml_switch_language(null) goes back to the request's language. */
if (!defined('ABSPATH')) exit;

class IB_WPML_Stand_In {
  public $langs = array('en', 'ar');
  public $cur = 'en';
  public $first = 'en';
  private $busy = false;

  static function def() { return get_option('ib_stand_default', 'en'); }
  static function rows() { return get_option('ib_stand_rows', array()); }
  static function put($r) { update_option('ib_stand_rows', $r, false); }
  static function row($id, $type) { $r = self::rows(); $k = self::type($type) . ':' . (int) $id; return isset($r[$k]) ? $r[$k] : null; }
  static function type($t) { return in_array($t, array('category', 'post_tag'), true) ? 'tax_' . $t : (in_array($t, array('post', 'page'), true) ? 'post_' . $t : $t); }
  static function tt($term_id, $tax) { global $wpdb; return (int) $wpdb->get_var($wpdb->prepare("SELECT term_taxonomy_id FROM {$wpdb->term_taxonomy} WHERE term_id = %d AND taxonomy = %s", $term_id, $tax)); }
  static function term_of($tt) { global $wpdb; return (int) $wpdb->get_var($wpdb->prepare("SELECT term_id FROM {$wpdb->term_taxonomy} WHERE term_taxonomy_id = %d", $tt)); }

  static function set($a) {
    $r = self::rows(); $k = $a['element_type'] . ':' . (int) $a['element_id'];
    $trid = $a['trid'] ? (int) $a['trid'] : 1 + max(array_merge(array(0), array_column($r, 'trid')));
    foreach ($r as $kk => $x) if ($a['trid'] && $x['trid'] === $trid && $x['lang'] === $a['language_code'] && $kk !== $k) unset($r[$kk]); // one element per language
    $r[$k] = array('trid' => $trid, 'lang' => $a['language_code'], 'src' => isset($a['source_language_code']) ? $a['source_language_code'] : null);
    self::put($r);
  }
  static function twin($id, $type, $lang) {
    $me = self::row($id, $type); $type = self::type($type);
    if (!$me) return 0;
    if ($me['lang'] === $lang) return (int) $id;
    foreach (self::rows() as $k => $x) if ($x['trid'] === $me['trid'] && $x['lang'] === $lang && strpos($k, $type . ':') === 0) return (int) substr($k, strlen($type) + 1);
    return 0;
  }
  function elsewhere($type) { $no = array(); foreach (self::rows() as $k => $x) if (strpos($k, $type . ':') === 0 && $x['lang'] !== $this->cur) $no[] = (int) substr($k, strlen($type) + 1); return $no; }

  function boot() {
    $this->cur = $this->first = self::def();
    add_filter('wpml_active_languages', function () { return array('en' => array('code' => 'en'), 'ar' => array('code' => 'ar')); });
    add_filter('wpml_default_language', array(__CLASS__, 'def'));
    add_filter('wpml_current_language', function () { return $this->cur; });
    add_action('wpml_switch_language', function ($l) { if ($l === null) $this->cur = $this->first; elseif ($l === 'all' || in_array($l, $this->langs, true)) $this->cur = $l; });
    add_filter('wpml_element_trid', function ($n, $id, $type) { $x = self::row($id, $type); return $x ? $x['trid'] : null; }, 10, 3);
    add_filter('wpml_element_language_code', function ($n, $a) { $x = self::row($a['element_id'], $a['element_type']); return $x ? $x['lang'] : null; }, 10, 2);
    add_action('wpml_set_element_language_details', array(__CLASS__, 'set'));
    add_filter('wpml_object_id', function ($id, $type, $orig = false, $lang = null) {
      $lang = $lang ? $lang : $this->cur; $tax = strpos(self::type($type), 'tax_') === 0;
      $o = self::twin($tax ? self::tt($id, $type) : $id, $type, $lang);
      return $o ? ($tax ? self::term_of($o) : $o) : ($orig ? $id : null);
    }, 10, 4);
    add_filter('get_term', function ($term) {
      if ($this->busy || $this->cur === 'all' || !($term instanceof WP_Term) || $term->taxonomy !== 'category') return $term;
      $o = self::twin($term->term_taxonomy_id, 'category', $this->cur);
      if (!$o || $o === (int) $term->term_taxonomy_id) return $term;
      $this->busy = true; $t = WP_Term::get_instance(self::term_of($o), 'category'); $this->busy = false;
      return $t;
    }, 1, 1);
    add_filter('terms_clauses', function ($c, $tax) {
      $no = $this->cur !== 'all' && in_array('category', (array) $tax, true) ? $this->elsewhere('tax_category') : array();
      if ($no) $c['where'] .= ' AND tt.term_taxonomy_id NOT IN (' . implode(',', $no) . ')';
      return $c;
    }, 10, 2);
    add_filter('posts_where', function ($w) { global $wpdb; $no = $this->cur !== 'all' ? $this->elsewhere('post_post') : array(); return $no ? $w . " AND {$wpdb->posts}.ID NOT IN (" . implode(',', $no) . ')' : $w; });
    add_action('created_term', function ($t, $tt, $tax) { if ($tax === 'category' && !self::row($tt, 'category')) self::set(array('element_id' => $tt, 'element_type' => 'tax_category', 'trid' => false, 'language_code' => $this->cur)); }, 1, 3);
    add_action('save_post_post', function ($id, $p) { if ($p->post_status !== 'auto-draft' && !self::row($id, 'post')) self::set(array('element_id' => $id, 'element_type' => 'post_post', 'trid' => false, 'language_code' => $this->cur)); }, 1, 2);
    add_action('delete_term', function ($t, $tt, $tax) { $r = self::rows(); unset($r['tax_' . $tax . ':' . $tt]); self::put($r); }, 10, 3);
  }
}
$GLOBALS['ib_stand_in'] = new IB_WPML_Stand_In();
add_action('plugins_loaded', array($GLOBALS['ib_stand_in'], 'boot'), 1);
add_filter('pre_wp_mail', '__return_false');

/* what the tests read back, and the one setting they change — on the throwaway site only */
add_action('rest_api_init', function () {
  $ok = function () { return current_user_can('manage_options'); };
  register_rest_route('stand-in/v1', '/post/(?P<id>\d+)', array('methods' => 'GET', 'permission_callback' => $ok, 'callback' => function ($r) {
    $p = get_post((int) $r['id']); if (!$p) return array('gone' => true);
    $x = IB_WPML_Stand_In::row($p->ID, 'post');
    return array('title' => $p->post_title, 'content' => $p->post_content, 'status' => $p->post_status, 'date_gmt' => $p->post_date_gmt, 'slug' => $p->post_name, 'cats' => wp_get_object_terms($p->ID, 'category', array('fields' => 'ids', 'orderby' => 'none')) ?: array(),
      'rel' => array_map('intval', $GLOBALS['wpdb']->get_col($GLOBALS['wpdb']->prepare("SELECT tt.term_id FROM {$GLOBALS['wpdb']->term_relationships} r JOIN {$GLOBALS['wpdb']->term_taxonomy} tt USING (term_taxonomy_id) WHERE tt.taxonomy = 'category' AND r.object_id = %d", $p->ID))),
      'wpml' => $x, 'seo' => array(get_post_meta($p->ID, 'rank_math_title', true), get_post_meta($p->ID, 'rank_math_description', true), get_post_meta($p->ID, 'rank_math_focus_keyword', true)), 'cover' => (int) get_post_thumbnail_id($p->ID));
  }));
  register_rest_route('stand-in/v1', '/counts', array('methods' => 'GET', 'permission_callback' => $ok, 'callback' => function () { global $wpdb;
    return array('cats' => (int) $wpdb->get_var("SELECT count(*) FROM {$wpdb->term_taxonomy} WHERE taxonomy = 'category'"), 'posts' => (int) $wpdb->get_var("SELECT count(*) FROM {$wpdb->posts} WHERE post_type = 'post' AND post_status NOT IN ('auto-draft', 'trash')")); }));
  register_rest_route('stand-in/v1', '/default', array('methods' => 'POST', 'permission_callback' => $ok, 'callback' => function ($r) { update_option('ib_stand_default', $r['lang'] === 'ar' ? 'ar' : 'en'); return IB_WPML_Stand_In::def(); }));
});
