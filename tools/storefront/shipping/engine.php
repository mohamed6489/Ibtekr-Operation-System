<?php
/**
 * Asks WooCommerce's own flat rate for the price of every cart in every zone of build.mjs (package storefront-0,
 * docs/superpowers/plans/2026-12-28-storefront-0.md section 4). It runs on the private WordPress of ../dokan/README.md, never on the site.
 *
 *   wp eval-file engine.php <ask.json> <answers.json>
 */
if ( ! defined( 'WP_HTTP_BLOCK_EXTERNAL' ) || 'localhost' !== wp_parse_url( home_url(), PHP_URL_HOST ) ) {
	WP_CLI::error( 'This only runs on the private WordPress (http://localhost with WP_HTTP_BLOCK_EXTERNAL).' );
}

[ $in, $out ] = $args;
$ask = json_decode( file_get_contents( $in ), true );

$term = [];
foreach ( $ask['kinds'] as $kind ) {
	$term[ $kind ] = (int) wp_insert_term( $kind . ' ' . wp_generate_password( 6, false ), 'product_shipping_class' )['term_id'];
}
$product = [];
foreach ( [ 'plain' => 0 ] + $term as $kind => $class ) {
	$p = new WC_Product_Simple();
	$p->set_name( $kind );
	$p->set_regular_price( '1000' );
	$p->set_shipping_class_id( $class );
	$p->save();
	$product[ $kind ] = $p;
}

$answers = [];
foreach ( $ask['zones'] as $zone ) {
	$z = new WC_Shipping_Zone();
	$z->set_zone_name( $zone['key'] );
	$z->save();
	$id  = $z->add_shipping_method( 'flat_rate' );
	$box = [ 'title' => 'flat', 'tax_status' => 'none', 'cost' => (string) $zone['cost'], 'no_class_cost' => (string) $zone['plain'], 'type' => $zone['sum'] ? 'class' : 'order' ];
	foreach ( $term as $kind => $class ) {
		$box[ 'class_cost_' . $class ] = (string) $zone['classes'][ $kind ];
	}
	update_option( "woocommerce_flat_rate_{$id}_settings", $box );
	foreach ( $ask['carts'] as $cart ) {
		$lines = [];
		foreach ( $cart as $kind => $qty ) {
			$lines[ $kind ] = [ 'data' => $product[ $kind ], 'product_id' => $product[ $kind ]->get_id(), 'quantity' => $qty, 'line_total' => 1000 * $qty ];
		}
		$m        = WC_Shipping_Zones::get_shipping_method( $id );
		$m->rates = [];
		$m->calculate_shipping( [ 'contents' => $lines, 'contents_cost' => array_sum( array_column( $lines, 'line_total' ) ), 'destination' => [] ] );
		$answers[] = [ 'zone' => $zone['key'], 'cart' => $cart, 'price' => $m->rates ? 0 + array_values( $m->rates )[0]->get_cost() : null ];
	}
	$z->delete();
}
foreach ( $product as $p ) { $p->delete( true ); }
foreach ( $term as $class ) { wp_delete_term( $class, 'product_shipping_class' ); }

file_put_contents( $out, wp_json_encode( [ 'woocommerce' => WC()->version, 'answers' => $answers ] ) );
WP_CLI::success( count( $answers ) . ' answers' );
