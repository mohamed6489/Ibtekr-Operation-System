<?php
// A small store like the real one: pounds, Arabic, guest checkout, cash on delivery, two makers, two products of the first and one of the second,
// and the Arabic twin of the mug (the site's WPML is a paid plugin: its twin is played by a second product, linked in our own mirror).
update_option( 'woocommerce_store_address', 'x' ); update_option( 'woocommerce_default_country', 'EG:EGC' ); update_option( 'woocommerce_currency', 'EGP' );
update_option( 'woocommerce_enable_guest_checkout', 'yes' ); update_option( 'woocommerce_calc_taxes', 'no' ); update_option( 'woocommerce_coming_soon', 'no' );
update_option( 'woocommerce_cod_settings', array( 'enabled' => 'yes', 'title' => 'الدفع عند الاستلام', 'enable_for_methods' => array(), 'enable_for_virtual' => 'yes' ) );
update_option( 'woocommerce_onboarding_profile', array( 'skipped' => true ) ); update_option( 'dokan_admin_setup_wizard_ready', false );
update_option( 'permalink_structure', '/%postname%/' );
WC_Install::create_pages();
$makers = array();
foreach ( array( 'maker-a' => 'ورشة نور', 'maker-b' => 'بيت الخشب' ) as $login => $name ) {
	$u = get_user_by( 'login', $login );
	$id = $u ? $u->ID : wp_insert_user( array( 'user_login' => $login, 'user_pass' => getenv( 'PASS' ), 'user_email' => $login . '@example.test', 'role' => 'seller' ) );
	update_user_meta( $id, 'dokan_enable_selling', 'yes' ); update_user_meta( $id, 'dokan_store_name', $name );
	update_user_meta( $id, 'dokan_profile_settings', array( 'store_name' => $name, 'address' => array( 'street_1' => 'x', 'city' => 'القاهرة', 'country' => 'EG', 'state' => 'EGC', 'zip' => '1' ), 'phone' => '0100000000' ) );
	$makers[ $login ] = $id;
}
$make = function ( $sku, $name, $price, $maker, $type = 'simple' ) use ( $makers ) {
	$id = wc_get_product_id_by_sku( $sku ); $p = $id ? wc_get_product( $id ) : ( 'variable' === $type ? new WC_Product_Variable() : new WC_Product_Simple() );
	$p->set_name( $name ); $p->set_sku( $sku ); if ( 'simple' === $type ) { $p->set_regular_price( $price ); } $p->set_status( 'publish' ); $id = $p->save();
	wp_update_post( array( 'ID' => $id, 'post_author' => $makers[ $maker ] ) ); return $id;
};
$out = array( 'makers' => $makers );
$out['mug_en'] = $make( 'MUG', 'Magic mug', '250', 'maker-a' ); $out['mug_ar'] = $make( 'MUG-AR', 'المج السحري', '250', 'maker-a' );
$out['board'] = $make( 'BOARD', 'Engraved board', '390', 'maker-b' ); $out['plain'] = $make( 'PLAIN', 'Plain candle', '90', 'maker-b' );
$tee = $make( 'TEE', 'T-shirt', '', 'maker-a', 'variable' ); $p = wc_get_product( $tee );
$a = new WC_Product_Attribute(); $a->set_name( 'Size' ); $a->set_options( array( 'M', 'L' ) ); $a->set_visible( true ); $a->set_variation( true ); $p->set_attributes( array( $a ) ); $p->save();
foreach ( array( 'M' => '420', 'L' => '450' ) as $size => $price ) { $sku = 'TEE-' . $size; $vid = wc_get_product_id_by_sku( $sku ); $v = $vid ? wc_get_product( $vid ) : new WC_Product_Variation(); $v->set_parent_id( $tee ); $v->set_attributes( array( 'size' => $size ) ); $v->set_regular_price( $price ); $v->set_sku( $sku ); $v->set_status( 'publish' ); $out[ 'tee_' . $size ] = $v->save(); }
WC_Product_Variable::sync( $tee ); $out['tee'] = $tee;
// classic cart and checkout, as on the live site (WoodMart)
foreach ( array( 'cart' => '[woocommerce_cart]', 'checkout' => '[woocommerce_checkout]' ) as $k => $code ) { wp_update_post( array( 'ID' => wc_get_page_id( $k ), 'post_content' => $code ) ); }
$zone = new WC_Shipping_Zone( 0 ); if ( ! $zone->get_shipping_methods() ) { $zone->add_shipping_method( 'free_shipping' ); }
flush_rewrite_rules();
// the key the system reads the store with
global $wpdb;
$admin = get_users( array( 'role' => 'administrator', 'number' => 1 ) )[0]->ID;
$ck    = 'ck_' . getenv( 'CK' );
$wpdb->insert( $wpdb->prefix . 'woocommerce_api_keys', array( 'user_id' => $admin, 'description' => 'local', 'permissions' => 'read_write', 'consumer_key' => wc_api_hash( $ck ), 'consumer_secret' => 'cs_' . getenv( 'CS' ), 'truncated_key' => substr( $ck, -7 ) ) );
echo "\n", wp_json_encode( $out ), "\n";
