<?php
/**
 * Plugin Name: Ibtekr — Blog bridge
 * Description: جسر الكومبوزر لووردبريس: بيعمل المقال بنسختين مترابطتين (عربي/إنجليزي) في WPML، بيحط عنوان SEO ووصفه والكلمة المفتاحية في Rank Math، وبيضيف ويعدّل ويمسح أقسام المدونة في اللغتين. مابيلمسش أي مقال موجود غير اللي السيستم عمله أو اتبعت له رقمه.
 * Version: 1.1.0
 * Author: Ibtekr
 *
 * يتحط في: wp-content/mu-plugins/ibtekr-blog-bridge.php
 * بيمشي بتصريح الدخول اللي عندنا أصلاً (باسورد التطبيق): edit_posts للمقالات، manage_categories للأقسام.
 *
 * ليه محتاجينه: ووردبريس بيسمح بالقراية والكتابة من الـREST، لكن WPML مابيسمحش بربط ترجمة المقالات
 * من الـREST (الربط موجود للمنتجات بس). الجسر بيستخدم WPML API نفسه (wpml_set_element_language_details)
 * فالمقالين بيتولدوا في مجموعة ترجمة واحدة، ومحدش بيكتب في جداول WPML بإيده.
 *
 * قاعدتين WPML اللي الملف ده كله ماشي عليهم (1.1.0 — اتجرّب على ووردبريس حقيقي، tools/wordpress/test):
 *   1. القسم عند WPML رقمه term_taxonomy_id مش term_id — على موقع قديم الرقمين بيختلفوا، والغلط بيربط قسم تاني خالص.
 *   2. أي قسم أو قايمة بتتقري بترجع بنسخة اللغة الحالية — فأي حاجة تخص لغة بتتعمل جوه ib_bridge_in(اللغة).
 *
 * اللي بيخرجه:
 *   GET    /wp-json/ibtekr/v1/check   → { ok, ver, wpml, langs, default }
 *   POST   /wp-json/ibtekr/v1/post    → { id, link, status, lang, trid, linked }
 *   GET    /wp-json/ibtekr/v1/cats    → [{ key, name_ar, name_en, count, ids: { ar, en } }]
 *   POST   /wp-json/ibtekr/v1/term    → نفس قايمة الأقسام بعد الإضافة/التعديل
 *   DELETE /wp-json/ibtekr/v1/term    → نفس القايمة بعد المسح (بيرفض لو القسم فيه مقالات)
 */

if (!defined('ABSPATH')) {
    exit;
}

define('IB_BRIDGE_NS', 'ibtekr/v1');
define('IB_BRIDGE_VER', '1.1.0');
define('IB_BRIDGE_REF', '_ibtekr_ref'); // رقم القطعة عندنا (كامبين:قطعة:لغة) على المقال — نفس الطلب مرتين = نفس المقال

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

// اللغة دي هي الحالية طول ما الدالة شغّالة، وبعدها اللي كانت (حتى لو حصل خطأ)
function ib_bridge_in($lang, $fn) {
    $was = apply_filters('wpml_current_language', null);
    do_action('wpml_switch_language', $lang);
    try {
        return $fn();
    } finally {
        do_action('wpml_switch_language', $was);
    }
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

// رقم القسم عند WPML (قاعدة 1)
function ib_bridge_tt($term_id) {
    global $wpdb;
    return (int) $wpdb->get_var($wpdb->prepare(
        "SELECT term_taxonomy_id FROM {$wpdb->term_taxonomy} WHERE term_id = %d AND taxonomy = 'category'",
        (int) $term_id
    ));
}

// القسم بالـkey بتاعه (slug في اللغة الافتراضية)
function ib_bridge_base($key) {
    $key = sanitize_title((string) $key);
    if ($key === '') {
        return null;
    }
    $t = ib_bridge_in(ib_bridge_default_lang(), function () use ($key) {
        return get_term_by('slug', $key, 'category');
    });
    return $t instanceof WP_Term ? $t : null;
}

// رقم نسخة القسم في لغة معيّنة — 0 لو مالوش نسخة فيها
function ib_bridge_cat_in($term_id, $lang) {
    if ($lang === ib_bridge_default_lang()) {
        return (int) $term_id;
    }
    return (int) apply_filters('wpml_object_id', (int) $term_id, 'category', false, $lang);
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
        'ver'     => IB_BRIDGE_VER,
        'wpml'    => function_exists('icl_object_id') || has_filter('wpml_default_language'),
        'langs'   => ib_bridge_langs(),
        'default' => ib_bridge_default_lang(),
        'wp'      => get_bloginfo('version'),
    );
}

// ---------------------------------------------------------------- المقال
// المقال اللي اتعمل قبل كده لنفس القطعة ونفس اللغة (الرد الأول ضاع، والعضو داس تاني)
function ib_bridge_by_ref($ref) {
    global $wpdb;
    return (int) $wpdb->get_var($wpdb->prepare(
        "SELECT p.ID FROM {$wpdb->postmeta} m JOIN {$wpdb->posts} p ON p.ID = m.post_id
          WHERE m.meta_key = %s AND m.meta_value = %s AND p.post_type = 'post' AND p.post_status <> 'trash'
          ORDER BY p.ID DESC LIMIT 1",
        IB_BRIDGE_REF, $ref
    ));
}

function ib_bridge_post(WP_REST_Request $r) {
    $in = (array) $r->get_json_params();
    $langs = ib_bridge_langs();
    $lang = sanitize_key(isset($in['lang']) ? $in['lang'] : ib_bridge_default_lang());
    if (!in_array($lang, $langs, true)) {
        return new WP_Error('ib_lang', 'لغة مش موجودة على الموقع: ' . $lang, array('status' => 422));
    }

    $source = isset($in['translation_of']) ? absint($in['translation_of']) : 0;
    if ($source && get_post_type($source) !== 'post') {
        $source = 0;
    }
    $ref = isset($in['ref']) ? sanitize_text_field((string) $in['ref']) : '';

    // أنهي مقال: اللي اتبعت رقمه (ولسه موجود) ← اللي اتعمل لنفس القطعة ← نسخة اللغة دي للمقال الأصلي ← مقال جديد
    $id = isset($in['id']) ? absint($in['id']) : 0;
    if ($id && !get_post($id)) {
        $id = 0;
    }
    if (!$id && $ref !== '') {
        $id = ib_bridge_by_ref($ref);
    }
    if (!$id && $source) {
        $twin = (int) apply_filters('wpml_object_id', $source, 'post', false, $lang);
        $id = $twin && $twin !== $source ? $twin : 0;
    }
    if ($id && get_post_type($id) !== 'post') {
        return new WP_Error('ib_post', 'الصف ده مش مقال', array('status' => 404));
    }
    // 0325 review #7: تعديل مقال بالـid — والربط بمقال تاني (translation_of) — بصلاحية على المقال ده نفسه
    if ($id && !current_user_can('edit_post', $id)) {
        return new WP_Error('ib_forbidden', 'مش من حقك تعدّل المقال ده', array('status' => 403));
    }
    if ($source && !current_user_can('edit_post', $source)) {
        return new WP_Error('ib_forbidden', 'مش من حقك تربط بمقال مش بتاعك', array('status' => 403));
    }
    // مقال موجود بلغة تانية مايتكتبش من هنا — الترجمة بتتعمل بسطر جديد
    $had = $id ? ib_bridge_lang_of($id, 'post_post') : '';
    if ($had && $had !== $lang) {
        return new WP_Error('ib_lang', 'المقال ده لغته ' . $had . ' مش ' . $lang, array('status' => 409));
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
        'post_title'   => wp_strip_all_tags(isset($in['title']) ? (string) $in['title'] : ''),
        'post_content' => wp_kses_post(isset($in['content']) ? (string) $in['content'] : ''),
        'post_excerpt' => wp_strip_all_tags(isset($in['excerpt']) ? (string) $in['excerpt'] : ''),
    );
    if ($id) {
        $args['ID'] = $id;
    }
    if (!empty($in['slug'])) {
        $args['post_name'] = sanitize_title((string) $in['slug']);
    }

    // الميعاد بالتوقيتين ومعاه edit_date: من غيرهم ووردبريس بينزّل المسودة المجدولة فورًا، وبيسيب الميعاد القديم زي ما هو
    if ($status === 'future') {
        $ts = !empty($in['date']) ? strtotime((string) $in['date']) : false;
        if (!$ts) {
            return new WP_Error('ib_date', 'ميعاد النشر مش مظبوط', array('status' => 400));
        }
        if ($ts <= time()) {
            $status = 'publish';
        } else {
            $args['post_date_gmt'] = gmdate('Y-m-d H:i:s', $ts);
            $args['post_date'] = get_date_from_gmt($args['post_date_gmt']);
            $args['edit_date'] = true;
        }
    }
    // «انشر دلوقتي» لمقال كان مجدول: ميعاده القديم لازم يتشال، وإلا بيفضل مجدول
    if ($status === 'publish' && $id && get_post_status($id) === 'future') {
        $args['post_date'] = current_time('mysql');
        $args['post_date_gmt'] = current_time('mysql', true);
        $args['edit_date'] = true;
    }
    $args['post_status'] = $status;

    // القسم والغلاف بيتأكد منهم قبل ما أي حاجة تتكتب — المقال مايتعملش نصّه وبعدها يترفض
    if (!empty($in['categories'][0])) {
        $base = ib_bridge_base($in['categories'][0]);
        if (!$base) {
            return new WP_Error('ib_cat', 'القسم اللي متختار للمقال مش موجود على الموقع — اختار من «إدارة الأقسام»', array('status' => 400));
        }
        $in_lang = ib_bridge_cat_in($base->term_id, $lang);
        $args['post_category'] = array($in_lang ? $in_lang : (int) $base->term_id);
    }
    $cover = !empty($in['featured_media']) ? absint($in['featured_media']) : 0;
    // 0325 review #7: صورة الغلاف لازم تكون صورة — مش أي مرفق
    if ($cover && strpos((string) get_post_mime_type($cover), 'image/') !== 0) {
        return new WP_Error('ib_cover', 'صورة الغلاف لازم تكون صورة في مكتبة الموقع', array('status' => 400));
    }
    if (!empty($in['tags']) && is_array($in['tags'])) {
        $args['tags_input'] = array_map('sanitize_text_field', array_slice($in['tags'], 0, 5));
    }

    // جوه لغة المقال: القسم والتاجز بيتلاقوا بلغتهم، وWPML بيسجّل المقال الجديد باللغة الصح من الأول
    $res = ib_bridge_in($lang, function () use ($args, $id) {
        $args = wp_slash($args); // ووردبريس بيشيل الـ\ من اللي بيتبعتله، فبيتبعت متظبط زي ما الـREST نفسه بيعمل
        return $id ? wp_update_post($args, true) : wp_insert_post($args, true);
    });
    if (is_wp_error($res)) {
        return new WP_Error('ib_post', $res->get_error_message(), array('status' => 400));
    }
    $post_id = (int) $res;
    if ($ref !== '') {
        update_post_meta($post_id, IB_BRIDGE_REF, wp_slash($ref));
    }

    // WPML: اللغة ومجموعة الترجمة — مقال مربوط صح مابيتلمسش (كتابته تاني من غير مصدر كانت بتخلّي الترجمة «أصل»)
    $now = ib_bridge_lang_of($post_id, 'post_post');
    $mine = ib_bridge_trid($post_id, 'post_post');
    $group = $source ? ib_bridge_trid($source, 'post_post') : $mine;
    if ($now !== $lang || ($source && $group && $mine !== $group)) {
        ib_bridge_set_lang($post_id, 'post_post', $group, $lang, $source ? ib_bridge_lang_of($source, 'post_post') : '');
        $mine = ib_bridge_trid($post_id, 'post_post');
    }

    if ($cover) {
        set_post_thumbnail($post_id, $cover);
    }

    // Rank Math — العنوان والوصف والكلمة المفتاحية (مش مفتوحين للـREST، فبنكتبهم من هنا)
    $rm = isset($in['rank_math']) && is_array($in['rank_math']) ? $in['rank_math'] : array();
    foreach (array('title' => 'rank_math_title', 'description' => 'rank_math_description', 'focus_keyword' => 'rank_math_focus_keyword') as $k => $meta) {
        if (!empty($rm[$k])) {
            update_post_meta($post_id, $meta, wp_slash(sanitize_text_field((string) $rm[$k])));
        }
    }

    return array(
        'id'     => $post_id,
        'link'   => ib_bridge_in($lang, function () use ($post_id) { return get_permalink($post_id); }),
        'status' => get_post_status($post_id),
        'lang'   => ib_bridge_lang_of($post_id, 'post_post'),
        'trid'   => $mine,
        'linked' => $source ? ($mine > 0 && $mine === ib_bridge_trid($source, 'post_post')) : null,
    );
}

// ---------------------------------------------------------------- الأقسام
// الاسم زي ما العضو كتبه («&» مش «&amp;»)
function ib_bridge_name($term) {
    return $term instanceof WP_Term ? html_entity_decode($term->name, ENT_QUOTES, 'UTF-8') : '';
}

function ib_bridge_cats() {
    $default = ib_bridge_default_lang();
    $langs = ib_bridge_langs();
    $terms = ib_bridge_in($default, function () {
        return get_terms(array('taxonomy' => 'category', 'hide_empty' => false));
    });
    if (is_wp_error($terms)) {
        return new WP_Error('ib_terms', $terms->get_error_message(), array('status' => 500));
    }
    $out = array();
    foreach ($terms as $t) {
        if (in_array($t->slug, array('uncategorized', 'uncategorized-ar'), true)) {
            continue;
        }
        $ids = array();
        $names = array('ar' => '', 'en' => '');
        foreach ($langs as $l) {
            $id = ib_bridge_cat_in($t->term_id, $l);
            $ids[$l] = $id;
            $names[$l] = $id ? ib_bridge_name($l === $default ? $t : ib_bridge_in($l, function () use ($id) {
                return get_term($id, 'category');
            })) : '';
        }
        $out[] = array(
            'key'     => $t->slug,
            'name_ar' => $names['ar'],
            'name_en' => $names['en'],
            'count'   => (int) $t->count,
            'ids'     => $ids,
        );
    }
    return $out;
}

// قسم جديد في لغة واحدة: الاسم المتكرر في نفس اللغة بيترفض، والـslug بيبقى فاضي في كل اللغات
// (ووردبريس لو لقى نفس الـslug في لغة تانية بيمسح اللي لسه عامله ويرجّع القسم القديم على إنه الجديد)
function ib_bridge_new_cat($name, $lang) {
    return ib_bridge_in($lang, function () use ($name, $lang) {
        global $wpdb;
        if (get_terms(array('taxonomy' => 'category', 'name' => $name, 'hide_empty' => false, 'fields' => 'ids'))) {
            return new WP_Error('ib_term_exists', 'فيه قسم بالاسم ده بالفعل');
        }
        $slug = sanitize_title($name);
        for ($n = 1, $try = $slug; $n < 100; $n++) {
            $used = $wpdb->get_var($wpdb->prepare(
                "SELECT t.term_id FROM {$wpdb->terms} t JOIN {$wpdb->term_taxonomy} tt ON tt.term_id = t.term_id
                  WHERE tt.taxonomy = 'category' AND t.slug = %s LIMIT 1",
                $try
            ));
            if (!$used) {
                break;
            }
            $try = $slug . '-' . $lang . ($n > 1 ? '-' . $n : '');
        }
        return wp_insert_term(wp_slash($name), 'category', array('slug' => $try));
    });
}

function ib_bridge_term_save(WP_REST_Request $r) {
    $in = (array) $r->get_json_params();
    $default = ib_bridge_default_lang();
    $key = isset($in['key']) ? sanitize_title((string) $in['key']) : '';
    $names = array(
        'ar' => isset($in['name_ar']) ? sanitize_text_field((string) $in['name_ar']) : '',
        'en' => isset($in['name_en']) ? sanitize_text_field((string) $in['name_en']) : '',
    );
    $any = $names['ar'] !== '' ? $names['ar'] : $names['en'];
    if ($any === '') {
        return new WP_Error('ib_term', 'اكتب اسم القسم بالعربي أو الإنجليزي', array('status' => 400));
    }
    $base = $key !== '' ? ib_bridge_base($key) : null;
    if ($key !== '' && !$base) {
        return new WP_Error('ib_term', 'القسم ده مابقاش موجود على الموقع — افتح «إدارة الأقسام» من الأول', array('status' => 404));
    }

    $new = 0;
    if (!$base) {
        $name = !empty($names[$default]) ? $names[$default] : $any;
        $made = ib_bridge_new_cat($name, $default);
        if (is_wp_error($made)) {
            return new WP_Error('ib_term', $made->get_error_message(), array('status' => 400));
        }
        $new = (int) $made['term_id'];
    }
    $base_id = $new ? $new : (int) $base->term_id;
    $tt = ib_bridge_tt($base_id);
    if (ib_bridge_lang_of($tt, 'tax_category') !== $default || !ib_bridge_trid($tt, 'tax_category')) {
        ib_bridge_set_lang($tt, 'tax_category', 0, $default, '');
    }
    $trid = ib_bridge_trid($tt, 'tax_category');

    foreach (ib_bridge_langs() as $l) {
        $name = !empty($names[$l]) ? $names[$l] : '';
        $id = ib_bridge_cat_in($base_id, $l);
        if ($id) {
            // قسم موجود في اللغة دي: اسم مااتكتبش = يفضل زي ما هو
            $res = $name === '' || $id === $new ? null : ib_bridge_in($l, function () use ($id, $name) {
                return wp_update_term($id, 'category', array('name' => wp_slash($name)));
            });
        } else {
            $res = ib_bridge_new_cat($name !== '' ? $name : $any, $l);
            if (!is_wp_error($res)) {
                ib_bridge_set_lang((int) $res['term_taxonomy_id'], 'tax_category', $trid, $l, $default);
            }
        }
        if (is_wp_error($res)) {
            // القسم الجديد بيتعمل باللغتين أو مابيتعملش — مفيش نص قسم بيفضل على الموقع
            if ($new) {
                ib_bridge_in($default, function () use ($new) { return wp_delete_term($new, 'category'); });
            }
            return new WP_Error('ib_term', 'الموقع رفض الاسم ' . ($l === 'ar' ? 'العربي' : ($l === 'en' ? 'الإنجليزي' : $l)) . ': ' . $res->get_error_message(), array('status' => 400));
        }
    }

    return ib_bridge_cats();
}

function ib_bridge_term_delete(WP_REST_Request $r) {
    $in = (array) $r->get_json_params();
    $base = isset($in['key']) ? ib_bridge_base($in['key']) : null;
    if (!$base) {
        return new WP_Error('ib_term', 'القسم مش موجود', array('status' => 404));
    }
    $ids = array();
    foreach (ib_bridge_langs() as $l) {
        $id = ib_bridge_cat_in($base->term_id, $l);
        if ($id) {
            $ids[$l] = $id;
        }
    }

    $posts = array();
    foreach ($ids as $l => $id) {
        $holds = ib_bridge_in($l, function () use ($id) {
            return array(
                'default' => (int) get_option('default_category') === $id,
                'kids'    => get_terms(array('taxonomy' => 'category', 'parent' => $id, 'hide_empty' => false, 'fields' => 'ids')),
            );
        });
        if ($holds['default']) {
            return new WP_Error('ib_term_default', 'ده القسم الافتراضي على الموقع — مايتمسحش', array('status' => 409));
        }
        if (is_array($holds['kids']) && $holds['kids']) {
            return new WP_Error('ib_term_kids', 'القسم ده تحته أقسام فرعية — انقلهم الأول', array('status' => 409));
        }
        // قسم فيه مقالات مايتسمحش. من علاقات القسم نفسها: عدّاد ووردبريس بيسيب المسودات بره (0325 review #7)، وأي قايمة مقالات WPML بيفلترها باللغة
        foreach ((array) get_objects_in_term($id, 'category') as $pid) {
            $st = get_post_status((int) $pid);
            if ($st && !in_array($st, array('trash', 'auto-draft', 'inherit'), true)) {
                $posts[(int) $pid] = $l;
            }
        }
    }
    if ($posts) {
        return new WP_Error('ib_term_used', 'القسم فيه مقالات (' . count($posts) . ') — انقلهم لقسم تاني الأول', array('status' => 409, 'counts' => array_count_values($posts)));
    }

    foreach ($ids as $l => $id) {
        $gone = ib_bridge_in($l, function () use ($id) { return wp_delete_term($id, 'category'); });
        // WPML ممكن يكون مسح الترجمة مع أصلها — اللي مابقاش موجود مش خطأ
        if ($gone !== true && ib_bridge_tt($id)) {
            return new WP_Error('ib_term', is_wp_error($gone) ? $gone->get_error_message() : 'الموقع مامسحش القسم', array('status' => 500));
        }
    }
    return ib_bridge_cats();
}
