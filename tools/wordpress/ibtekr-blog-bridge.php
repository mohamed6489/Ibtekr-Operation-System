<?php
/**
 * Plugin Name: Ibtekr — Blog bridge
 * Description: جسر الكومبوزر لووردبريس: بيعمل المقال بنسختين مترابطتين (عربي/إنجليزي) في WPML، بيحط عنوان SEO ووصفه والكلمة المفتاحية في Rank Math، وبيضيف ويعدّل ويمسح أقسام المدونة في اللغتين. مابيلمسش أي مقال موجود غير اللي بيتبعت له رقمه.
 * Version: 1.0.0
 * Author: Ibtekr
 *
 * يتحط في: wp-content/mu-plugins/ibtekr-blog-bridge.php
 * بيمشي بتصريح الدخول اللي عندنا أصلاً (باسورد التطبيق): edit_posts للمقالات، manage_categories للأقسام.
 *
 * ليه محتاجينه: ووردبريس بيسمح بالقراية والكتابة من الـREST، لكن WPML مابيسمحش بربط ترجمة المقالات
 * من الـREST (الربط موجود للمنتجات بس). الجسر بيستخدم WPML API نفسه (wpml_set_element_language_details)
 * فالمقالين بيتولدوا في مجموعة ترجمة واحدة، ومحدش بيكتب في جداول WPML بإيده.
 *
 * اللي بيخرجه:
 *   GET    /wp-json/ibtekr/v1/check   → { ok, wpml, langs, default }
 *   POST   /wp-json/ibtekr/v1/post    → { id, link, status, lang, trid }
 *   GET    /wp-json/ibtekr/v1/cats    → [{ key, name_ar, name_en, count, ids: { ar, en } }]
 *   POST   /wp-json/ibtekr/v1/term    → نفس قايمة الأقسام بعد الإضافة/التعديل
 *   DELETE /wp-json/ibtekr/v1/term    → نفس القايمة بعد المسح (بيرفض لو القسم فيه مقالات)
 */

if (!defined('ABSPATH')) {
    exit;
}

define('IB_BRIDGE_NS', 'ibtekr/v1');

// ---------------------------------------------------------------- WPML helpers
function ib_bridge_langs() {
    $langs = apply_filters('wpml_active_languages', null, array('skip_missing' => 0));
    if (is_array($langs) && $langs) {
        return array_keys($langs);
    }
    return array('ar', 'en');
}

function ib_bridge_default_lang() {
    $d = apply_filters('wpml_default_language', null);
    return $d ? (string) $d : 'en';
}

function ib_bridge_trid($id, $type) {
    $trid = apply_filters('wpml_element_trid', null, (int) $id, $type);
    return $trid ? (int) $trid : 0;
}

function ib_bridge_lang_of($id, $type) {
    $l = apply_filters('wpml_element_language_code', null, array('element_id' => (int) $id, 'element_type' => $type));
    return $l ? (string) $l : '';
}

function ib_bridge_set_lang($id, $type, $trid, $lang, $source) {
    do_action('wpml_set_element_language_details', array(
        'element_id'            => (int) $id,
        'element_type'          => $type,
        'trid'                  => $trid ? (int) $trid : false,
        'language_code'         => $lang,
        'source_language_code'  => $source ? $source : null,
    ));
}

// القسم بالـkey بتاعه (slug في اللغة الافتراضية) → رقمه في اللغة المطلوبة
function ib_bridge_term_in($key, $lang) {
    $base = get_term_by('slug', sanitize_title($key), 'category');
    if (!$base) {
        return 0;
    }
    $id = (int) apply_filters('wpml_object_id', (int) $base->term_id, 'category', false, $lang);
    return $id ? $id : (int) $base->term_id;
}

// ---------------------------------------------------------------- routes
add_action('rest_api_init', function () {
    register_rest_route(IB_BRIDGE_NS, '/check', array(
        'methods'             => 'GET',
        'permission_callback' => function () { return current_user_can('edit_posts'); },
        'callback'            => 'ib_bridge_check',
    ));
    register_rest_route(IB_BRIDGE_NS, '/post', array(
        'methods'             => 'POST',
        'permission_callback' => function () { return current_user_can('edit_posts'); },
        'callback'            => 'ib_bridge_post',
    ));
    register_rest_route(IB_BRIDGE_NS, '/cats', array(
        'methods'             => 'GET',
        'permission_callback' => function () { return current_user_can('edit_posts'); },
        'callback'            => 'ib_bridge_cats',
    ));
    register_rest_route(IB_BRIDGE_NS, '/term', array(
        array(
            'methods'             => 'POST',
            'permission_callback' => function () { return current_user_can('manage_categories'); },
            'callback'            => 'ib_bridge_term_save',
        ),
        array(
            'methods'             => 'DELETE',
            'permission_callback' => function () { return current_user_can('manage_categories'); },
            'callback'            => 'ib_bridge_term_delete',
        ),
    ));
});

function ib_bridge_check() {
    return array(
        'ok'      => true,
        'wpml'    => function_exists('icl_object_id') || has_filter('wpml_default_language'),
        'langs'   => ib_bridge_langs(),
        'default' => ib_bridge_default_lang(),
        'wp'      => get_bloginfo('version'),
    );
}

// ---------------------------------------------------------------- المقال
function ib_bridge_post(WP_REST_Request $r) {
    $in = (array) $r->get_json_params();
    $langs = ib_bridge_langs();
    $lang = sanitize_key(isset($in['lang']) ? $in['lang'] : ib_bridge_default_lang());
    if (!in_array($lang, $langs, true)) {
        return new WP_Error('ib_lang', 'لغة مش موجودة على الموقع: ' . $lang, array('status' => 422));
    }

    $id = isset($in['id']) ? absint($in['id']) : 0;
    if ($id && get_post_type($id) !== 'post') {
        return new WP_Error('ib_post', 'الصف ده مش مقال', array('status' => 404));
    }
    // 0325 review #7: تعديل مقال بالـid — والربط بمقال تاني (translation_of) — بصلاحية على المقال ده نفسه
    if ($id && !current_user_can('edit_post', $id)) {
        return new WP_Error('ib_forbidden', 'مش من حقك تعدّل المقال ده', array('status' => 403));
    }
    $sourceIn = isset($in['translation_of']) ? absint($in['translation_of']) : 0;
    if ($sourceIn && get_post_type($sourceIn) === 'post' && !current_user_can('edit_post', $sourceIn)) {
        return new WP_Error('ib_forbidden', 'مش من حقك تربط بمقال مش بتاعك', array('status' => 403));
    }
    // مقال موجود بلغة تانية مايتكتبش من هنا — الترجمة بتتعمل بسطر جديد
    if ($id && ib_bridge_lang_of($id, 'post_post') && ib_bridge_lang_of($id, 'post_post') !== $lang) {
        return new WP_Error('ib_lang', 'المقال ده لغته ' . ib_bridge_lang_of($id, 'post_post') . ' مش ' . $lang, array('status' => 409));
    }

    $status = isset($in['status']) ? sanitize_key($in['status']) : 'draft';
    if (!in_array($status, array('draft', 'publish', 'future', 'pending'), true)) {
        $status = 'draft';
    }
    // 0325 review #7: النشر أو الجدولة بصلاحية النشر — «محرر» بيكتب مسودة بس، مش بينشر
    if (in_array($status, array('publish', 'future'), true) && !current_user_can('publish_posts')) {
        return new WP_Error('ib_forbidden', 'النشر أو الجدولة محتاجين صلاحية النشر — احفظ مسودة أو اطلب من الأدمن', array('status' => 403));
    }

    $args = array(
        'post_type'    => 'post',
        'post_title'   => wp_strip_all_tags(isset($in['title']) ? $in['title'] : ''),
        'post_content' => wp_kses_post(isset($in['content']) ? $in['content'] : ''),
        'post_excerpt' => wp_strip_all_tags(isset($in['excerpt']) ? $in['excerpt'] : ''),
        'post_status'  => $status,
    );
    if ($id) {
        $args['ID'] = $id;
    }
    if (!empty($in['slug'])) {
        $args['post_name'] = sanitize_title($in['slug']);
    }
    if ($status === 'future' && !empty($in['date'])) {
        $ts = strtotime($in['date']);
        if ($ts) {
            $args['post_date'] = get_date_from_gmt(gmdate('Y-m-d H:i:s', $ts), 'Y-m-d H:i:s');
        }
    }
    if (!empty($in['categories'][0])) {
        $term = ib_bridge_term_in($in['categories'][0], $lang);
        if ($term) {
            $args['post_category'] = array($term);
        }
    }
    if (!empty($in['tags']) && is_array($in['tags'])) {
        $args['tags_input'] = array_map('sanitize_text_field', array_slice($in['tags'], 0, 5));
    }

    $res = $id ? wp_update_post($args, true) : wp_insert_post($args, true);
    if (is_wp_error($res)) {
        return new WP_Error('ib_post', $res->get_error_message(), array('status' => 400));
    }
    $post_id = (int) $res;

    // WPML: اللغة ومجموعة الترجمة — النسخة التانية بتتبعت بـtranslation_of فبتقع في نفس الـtrid
    $source = isset($in['translation_of']) ? absint($in['translation_of']) : 0;
    $trid = $source ? ib_bridge_trid($source, 'post_post') : ib_bridge_trid($post_id, 'post_post');
    ib_bridge_set_lang($post_id, 'post_post', $trid, $lang, $source ? ib_bridge_lang_of($source, 'post_post') : '');

    if (!empty($in['featured_media'])) {
        $mid = absint($in['featured_media']);
        // 0325 review #7: صورة الغلاف لازم تكون صورة — مش أي مرفق
        if (!$mid || strpos((string) get_post_mime_type($mid), 'image/') !== 0) {
            return new WP_Error('ib_cover', 'صورة الغلاف لازم تكون صورة في مكتبة الموقع', array('status' => 400));
        }
        set_post_thumbnail($post_id, $mid);
    }

    // Rank Math — العنوان والوصف والكلمة المفتاحية (مش مفتوحين للـREST، فبنكتبهم من هنا)
    $rm = isset($in['rank_math']) && is_array($in['rank_math']) ? $in['rank_math'] : array();
    if (!empty($rm['title'])) {
        update_post_meta($post_id, 'rank_math_title', sanitize_text_field($rm['title']));
    }
    if (!empty($rm['description'])) {
        update_post_meta($post_id, 'rank_math_description', sanitize_text_field($rm['description']));
    }
    if (!empty($rm['focus_keyword'])) {
        update_post_meta($post_id, 'rank_math_focus_keyword', sanitize_text_field($rm['focus_keyword']));
    }

    return array(
        'id'     => $post_id,
        'link'   => get_permalink($post_id),
        'status' => get_post_status($post_id),
        'lang'   => ib_bridge_lang_of($post_id, 'post_post'),
        'trid'   => ib_bridge_trid($post_id, 'post_post'),
    );
}

// ---------------------------------------------------------------- الأقسام
function ib_bridge_cats() {
    $default = ib_bridge_default_lang();
    $langs = ib_bridge_langs();
    $out = array();
    $terms = get_terms(array('taxonomy' => 'category', 'hide_empty' => false, 'lang' => $default));
    if (is_wp_error($terms)) {
        return new WP_Error('ib_terms', $terms->get_error_message(), array('status' => 500));
    }
    foreach ($terms as $t) {
        if (in_array($t->slug, array('uncategorized', 'uncategorized-ar'), true)) {
            continue;
        }
        $ids = array();
        foreach ($langs as $l) {
            $ids[$l] = (int) apply_filters('wpml_object_id', (int) $t->term_id, 'category', false, $l);
        }
        $name_of = function ($l) use ($ids, $t) {
            if (empty($ids[$l])) {
                return '';
            }
            $term = get_term($ids[$l], 'category');
            return ($term && !is_wp_error($term)) ? $term->name : '';
        };
        $out[] = array(
            'key'     => $t->slug,
            'name_ar' => $name_of('ar'),
            'name_en' => $name_of('en'),
            'count'   => (int) $t->count,
            'ids'     => $ids,
        );
    }
    return $out;
}

function ib_bridge_term_save(WP_REST_Request $r) {
    $in = (array) $r->get_json_params();
    $default = ib_bridge_default_lang();
    $langs = ib_bridge_langs();
    $key = isset($in['key']) ? sanitize_title($in['key']) : '';
    $names = array(
        'ar' => isset($in['name_ar']) ? sanitize_text_field($in['name_ar']) : '',
        'en' => isset($in['name_en']) ? sanitize_text_field($in['name_en']) : '',
    );
    if (!$names['ar'] && !$names['en']) {
        return new WP_Error('ib_term', 'اكتب اسم القسم بالعربي أو الإنجليزي', array('status' => 400));
    }
    if (!$names[$default]) {
        $names[$default] = $names['ar'] ? $names['ar'] : $names['en'];
    }

    $base = $key ? get_term_by('slug', $key, 'category') : null;
    if ($base) {
        wp_update_term((int) $base->term_id, 'category', array('name' => $names[$default]));
        $base_id = (int) $base->term_id;
        $trid = ib_bridge_trid($base_id, 'tax_category');
    } else {
        $slug = sanitize_title($names[$default]);
        $made = wp_insert_term($names[$default], 'category', array('slug' => $slug));
        if (is_wp_error($made)) {
            return new WP_Error('ib_term', $made->get_error_message(), array('status' => 400));
        }
        $base_id = (int) $made['term_id'];
        ib_bridge_set_lang($base_id, 'tax_category', 0, $default, '');
        $trid = ib_bridge_trid($base_id, 'tax_category');
    }

    foreach ($langs as $l) {
        if ($l === $default) {
            continue;
        }
        $name = $names[$l] ? $names[$l] : $names[$default];
        $tid = (int) apply_filters('wpml_object_id', $base_id, 'category', false, $l);
        if ($tid) {
            wp_update_term($tid, 'category', array('name' => $name));
            continue;
        }
        $made = wp_insert_term($name, 'category', array('slug' => sanitize_title($name)));
        if (!is_wp_error($made)) {
            ib_bridge_set_lang((int) $made['term_id'], 'tax_category', $trid, $l, $default);
        }
    }

    return ib_bridge_cats();
}

function ib_bridge_term_delete(WP_REST_Request $r) {
    $in = (array) $r->get_json_params();
    $key = isset($in['key']) ? sanitize_title($in['key']) : '';
    $base = $key ? get_term_by('slug', $key, 'category') : null;
    if (!$base) {
        return new WP_Error('ib_term', 'القسم مش موجود', array('status' => 404));
    }
    // قسم فيه مقالات مايتسمحش — المسح بيضيّع المقالات من غير ما حد ياخد باله
    $counts = array();
    $total = 0;
    foreach (ib_bridge_langs() as $l) {
        $tid = (int) apply_filters('wpml_object_id', (int) $base->term_id, 'category', false, $l);
        if (!$tid) {
            continue;
        }
        // 0325 review #7: العدد بيتحسب بالمسودات كمان — عدّاد ووردبريس بيسيبها بره، فقسم فيه مسودات كان بيتمسح
        $q = get_posts(array(
            'post_type'      => 'post',
            'post_status'    => array('publish', 'draft', 'pending', 'future', 'private'),
            'cat'            => (int) $tid,
            'numberposts'    => 1,
            'fields'         => 'ids',
            'suppress_filters' => false,
        ));
        $n = count($q);
        $counts[$l] = $n;
        $total += $n;
    }
    if ($total > 0) {
        return new WP_Error('ib_term_used', 'القسم فيه ' . $total . ' مقال — انقلهم لقسم تاني الأول', array('status' => 409, 'counts' => $counts));
    }
    foreach (ib_bridge_langs() as $l) {
        $tid = (int) apply_filters('wpml_object_id', (int) $base->term_id, 'category', false, $l);
        if ($tid) {
            wp_delete_term($tid, 'category');
        }
    }
    return ib_bridge_cats();
}
