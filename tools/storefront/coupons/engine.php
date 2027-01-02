<?php
/**
 * Asks WooCommerce's own cart what a coupon takes off, for every cart and every set of coupons of build.mjs (package SF-015).
 * It runs on the private WordPress of ../dokan/README.md, never on the site.
 *
 *   wp eval-file engine.php <ask.json> <answers.json> --skip-plugins=dokan-lite
 *
 * Without Dokan: it does not let the author of a product buy it, and here nobody is signed in.
 */
if ( ! defined( 'WP_HTTP_BLOCK_EXTERNAL' ) || 'localhost' !== wp_parse_url( home_url(), PHP_URL_HOST ) ) {
	WP_CLI::error( 'This only runs on the private WordPress (http://localhost with WP_HTTP_BLOCK_EXTERNAL).' );
}

[ $in, $out ] = $args;
$ask   = json_decode( file_get_contents( $in ), true );
$salt  = strtolower( wp_generate_password( 6, false ) );
$group = [];
foreach ( $ask['groups'] as $key ) {
	$group[ $key ] = (int) wp_insert_term( "$key $salt", 'product_cat' )['term_id'];
}

$product = [];
foreach ( $ask['products'] as $key => $one ) {
	$p = new WC_Product_Simple();
	$p->set_name( $key );
	$p->set_regular_price( (string) ( $one['was'] ?? $one['price'] ) );
	if ( isset( $one['was'] ) ) {
		$p->set_sale_price( (string) $one['price'] );
	}
	$p->set_category_ids( array_map( fn( $g ) => $group[ $g ], $one['groups'] ) );
	$p->save();
	$product[ $key ] = $p->get_id();
}

foreach ( $ask['coupons'] as $code => $one ) {
	$c = new WC_Coupon();
	$c->set_code( "$code-$salt" );
	$c->set_discount_type( 'cart' === $one['kind'] ? 'fixed_cart' : 'percent' );
	$c->set_amount( (string) $one['amount'] );
	$c->set_individual_use( ! empty( $one['alone'] ) );
	$c->set_exclude_sale_items( ! empty( $one['no_sale'] ) );
	$c->set_minimum_amount( isset( $one['least'] ) ? (string) $one['least'] : '' );
	$c->set_maximum_amount( isset( $one['most'] ) ? (string) $one['most'] : '' );
	$c->set_product_categories( array_map( fn( $g ) => $group[ $g ], $one['groups'] ?? [] ) );
	$c->set_excluded_product_categories( array_map( fn( $g ) => $group[ $g ], $one['not_groups'] ?? [] ) );
	$c->set_product_ids( array_map( fn( $p ) => $product[ $p ], $one['products'] ?? [] ) );
	$c->set_usage_limit( $one['uses'] ?? 0 );
	$c->set_usage_count( $one['used'] ?? 0 );
	if ( ! empty( $one['old'] ) ) {
		$c->set_date_expires( time() - DAY_IN_SECONDS );
	}
	$c->save();
	$made[] = $c;
}

/** Why a coupon was refused, in the word the new shop uses, out of the sentence WooCommerce writes. */
function refusal( string $code ): string {
	$check = ( new WC_Discounts( WC()->cart ) )->is_coupon_valid( new WC_Coupon( $code ) );
	if ( ! is_wp_error( $check ) ) {
		return 'beside';
	}
	$said = $check->get_error_message();
	$words = [
		'expired'       => 'old',
		'usage limit'   => 'used',
		'minimum spend' => 'least',
		'maximum spend' => 'most',
		'not applicable' => 'not_these',
		'not valid for sale' => 'not_these',
	];
	foreach ( $words as $part => $word ) {
		if ( false !== stripos( $said, $part ) ) {
			return $word;
		}
	}
	WP_CLI::error( "a refusal with no word: $said" );
}

wc_load_cart();
$answers = [];
foreach ( $ask['cases'] as $case ) {
	WC()->cart->empty_cart();
	wc_clear_notices();
	foreach ( $case['cart'] as [ $key, $qty ] ) {
		if ( ! WC()->cart->add_to_cart( $product[ $key ], $qty ) ) {
			WP_CLI::error( "$key did not go in the cart: " . wp_json_encode( wc_get_notices( 'error' ) ) );
		}
	}
	WC()->cart->calculate_totals();
	$refused = [];
	foreach ( $case['coupons'] as $code ) {
		if ( ! WC()->cart->apply_coupon( "$code-$salt" ) ) {
			$refused[ $code ] = refusal( "$code-$salt" );
		}
	}
	WC()->cart->calculate_totals();
	$lines = [];
	foreach ( WC()->cart->get_cart() as $line ) {
		$lines[] = [ $line['line_subtotal'] + 0, $line['line_total'] + 0 ];
	}
	$off = [];
	foreach ( WC()->cart->get_coupon_discount_totals() as $code => $sum ) {
		$off[ str_replace( "-$salt", '', $code ) ] = $sum + 0;
	}
	$answers[] = [ 'lines' => $lines, 'off' => (object) $off, 'refused' => (object) $refused, 'total' => WC()->cart->get_total( 'edit' ) + 0 ];
}

foreach ( $made as $c ) { $c->delete( true ); }
foreach ( $product as $id ) { wp_delete_post( $id, true ); }
foreach ( $group as $id ) { wp_delete_term( $id, 'product_cat' ); }

file_put_contents( $out, wp_json_encode( [ 'woocommerce' => WC()->version, 'answers' => $answers ] ) );
WP_CLI::success( count( $answers ) . ' answers' );
