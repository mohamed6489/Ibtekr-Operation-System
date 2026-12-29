<?php
// installs and switches on the plugin's zip the way «إضافات › رفع إضافة» does (run.sh's «zip» and «both») — argv: the site's folder, the zip
$root = $argv[1]; $_SERVER['HTTP_HOST'] = '127.0.0.1'; $_SERVER['REQUEST_URI'] = '/wp-admin/'; define('FS_METHOD', 'direct');
require $root . '/wp-load.php'; require_once ABSPATH . 'wp-admin/includes/admin.php'; require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
wp_set_current_user(1); $up = new Plugin_Upgrader(new Automatic_Upgrader_Skin()); $ok = $up->install($argv[2]); $file = $up->plugin_info(); $act = activate_plugin($file);
$mine = array_keys(array_filter(get_plugins(), function ($p) { return strpos($p['Name'], 'Ibtekr') === 0; }));
fwrite(STDERR, json_encode(array('install' => $ok, 'activate' => is_wp_error($act) ? $act->get_error_message() : 'ok', 'active' => is_plugin_active($file), 'listed' => $mine)) . "\n");
