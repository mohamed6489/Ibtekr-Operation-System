<?php
/* TEST ONLY — installs the throwaway WordPress run.sh unpacked, and prints two application passwords (an admin and a contributor). */
$root = $argv[1]; $_SERVER['HTTP_HOST'] = '127.0.0.1'; $_SERVER['REQUEST_URI'] = '/';
if (!file_exists($root . '/installed')) {
  define('WP_INSTALLING', true); require $root . '/wp-load.php'; require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  wp_install('Bridge trial', 'boss', 'boss@example.test', false, '', wp_generate_password(24)); touch($root . '/installed'); exit;
}
require $root . '/wp-load.php'; global $wpdb;
update_option('permalink_structure', '/%postname%/'); update_option('timezone_string', 'Africa/Cairo'); flush_rewrite_rules();
// an old site: term ids and term_taxonomy ids drifted apart years ago
$wpdb->query("INSERT INTO {$wpdb->term_taxonomy} (term_taxonomy_id, term_id, taxonomy, description, parent, count) VALUES (500, 900001, 'gone_tax', '', 0, 0)");
IB_WPML_Stand_In::set(array('element_id' => IB_WPML_Stand_In::tt((int) get_option('default_category'), 'category'), 'element_type' => 'tax_category', 'trid' => false, 'language_code' => 'en'));
$w = wp_create_user('writer', wp_generate_password(24), 'writer@example.test'); (new WP_User($w))->set_role('contributor');
$pw = function ($u) { $x = WP_Application_Passwords::create_new_application_password($u, array('name' => 'trial')); return $x[0]; };
echo json_encode(array('boss' => $pw(1), 'writer' => $pw($w)));
