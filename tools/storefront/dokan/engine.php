<?php
/**
 * Runs the ledger's golden cases through Dokan's own code (package storefront-0, output 6 —
 * docs/superpowers/plans/2026-12-28-storefront-0.md): a private WordPress with the versions of the live site, never the
 * site itself. For each case it builds the maker, the rates, the products and the orders with WooCommerce and Dokan, lets
 * the days pass, and writes down what Dokan did. README.md says how to set the private WordPress up.
 *
 *   wp eval-file engine.php <cases.json> <results.json>
 */
use WeDevs\Dokan\Commission\OrderCommission;

if ( ! defined( 'WP_HTTP_BLOCK_EXTERNAL' ) || 'localhost' !== wp_parse_url( home_url(), PHP_URL_HOST ) ) {
	WP_CLI::error( 'This only runs on the private WordPress (http://localhost with WP_HTTP_BLOCK_EXTERNAL).' );
}

[ $in, $out ] = $args;
global $wpdb;
$cases = json_decode( file_get_contents( $in ), true );
add_filter( 'pre_wp_mail', '__return_false' ); // no mail, whatever happens
$num = fn( $v ) => 0 + round( (float) $v, 4 );
$serial = 0;

$term = function ( $name, $parent = 0 ) {
	$t = wp_insert_term( $name . ' ' . wp_generate_password( 6, false ), 'product_cat', [ 'parent' => $parent ] );
	return (int) $t['term_id'];
};
$option = function ( $section, $values ) { update_option( $section, array_merge( (array) get_option( $section, [] ), $values ) ); };

$results = [];
foreach ( $cases as $case ) {
	$g = $case['given'];
	$serial++;
	// the categories of the case: name → id, a name with «parent» under it
	$cats = [];
	foreach ( $g['categories'] ?? [] as $name => $parent ) { $cats[ $name ] = $term( $name, $parent ? $cats[ $parent ] : 0 ); }
	$byCat = function ( $rates ) use ( $cats ) {
		$items = [];
		foreach ( $rates['by_category'] ?? [] as $name => $r ) { $items[ $cats[ $name ] ] = [ 'percentage' => (string) ( $r['percent'] ?? '' ), 'flat' => (string) ( $r['fee'] ?? '' ) ]; }
		return [ 'all' => [ 'percentage' => (string) ( $rates['percent'] ?? '' ), 'flat' => (string) ( $rates['fee'] ?? '' ) ], 'items' => $items ];
	};
	$site = $g['site'] ?? [];
	$option( 'dokan_selling', [
		'commission_type' => ! empty( $site['by_category'] ) ? 'category_based' : 'fixed',
		'admin_percentage' => (string) ( $site['percent'] ?? '' ),
		'additional_fee' => (string) ( $site['fee'] ?? '' ),
		'commission_category_based_values' => $byCat( $site ),
		'shipping_fee_recipient' => $g['shipping_to'] ?? 'seller',
		'tax_fee_recipient' => 'seller',
		'shipping_tax_fee_recipient' => 'seller',
		'product_category_style' => $g['category_style'] ?? 'multiple',
	] );
	$option( 'dokan_withdraw', [
		'withdraw_date_limit' => (int) ( $g['wait_days'] ?? 0 ),
		'withdraw_order_status' => array_combine( $s = $g['due_statuses'] ?? [ 'wc-completed' ], $s ),
		'exclude_cod_payment' => ! empty( $g['cod_excluded'] ) ? 'on' : 'off',
		'withdraw_methods' => [ 'bank' => 'bank', 'paypal' => 'paypal' ],
		'withdraw_limit' => (string) ( $g['least_withdraw'] ?? 0 ),
	] );
	wp_cache_flush();

	$makers = [];
	foreach ( $g['makers'] ?? [ 'A' => [] ] as $key => $rates ) {
		$id = wp_insert_user( [ 'user_login' => "maker$serial$key" . wp_generate_password( 4, false ), 'user_pass' => wp_generate_password(), 'user_email' => "m$serial$key" . wp_generate_password( 4, false ) . '@example.com', 'role' => 'seller' ] );
		update_user_meta( $id, 'dokan_enable_selling', 'yes' );
		if ( $rates ) {
			update_user_meta( $id, 'dokan_admin_percentage_type', ! empty( $rates['by_category'] ) ? 'category_based' : 'fixed' );
			update_user_meta( $id, 'dokan_admin_percentage', (string) ( $rates['percent'] ?? '' ) );
			update_user_meta( $id, 'dokan_admin_additional_fee', (string) ( $rates['fee'] ?? '' ) );
			if ( ! empty( $rates['by_category'] ) ) { update_user_meta( $id, 'admin_category_commission', $byCat( $rates ) ); }
		}
		$makers[ $key ] = $id;
	}
	$first = array_key_first( $makers );

	$product = function ( $line ) use ( $makers, $first, $cats ) {
		$p = new WC_Product_Simple();
		$p->set_name( 'P' ); $p->set_status( 'publish' ); $p->set_regular_price( (string) $line['price'] );
		if ( ! empty( $line['categories'] ) ) { $p->set_category_ids( array_map( fn( $c ) => $cats[ $c ], $line['categories'] ) ); }
		$id = $p->save();
		wp_update_post( [ 'ID' => $id, 'post_author' => $makers[ $line['maker'] ?? $first ] ] );
		if ( ! empty( $line['chosen'] ) ) { update_post_meta( $id, 'chosen_product_cat', array_map( fn( $c ) => $cats[ $c ], $line['chosen'] ) ); }
		if ( ! empty( $line['own'] ) ) {
			update_post_meta( $id, '_per_product_admin_commission', (string) ( $line['own']['percent'] ?? '' ) );
			update_post_meta( $id, '_per_product_admin_commission_type', 'fixed' );
			update_post_meta( $id, '_per_product_admin_additional_fee', (string) ( $line['own']['fee'] ?? '' ) );
		}
		return wc_get_product( $id );
	};

	$orders = []; $items = []; $withdraws = []; $seen = [];
	$order = function ( $o ) use ( &$orders, &$items, $product, $makers, $first ) {
		$order = wc_create_order( [ 'status' => 'pending' ] );
		$order->set_payment_method( $o['payment'] ?? 'cod' );
		foreach ( $o['lines'] as $line ) {
			$p = $product( $line ); $full = $line['price'] * $line['qty']; $off = $line['discount'] ?? 0;
			$item = new WC_Order_Item_Product();
			$item->set_product( $p ); $item->set_quantity( $line['qty'] ); $item->set_subtotal( (string) $full ); $item->set_total( (string) ( $full - $off ) );
			if ( $off ) {
				$from = [ 'ibtekr' => 'from_admin', 'maker' => 'from_vendor', 'shared' => 'shared_coupon' ][ $line['discount_from'] ];
				$item->add_meta_data( '_dokan_coupon_info', [ 'code' => [ 'discount' => $off, 'coupon_code' => 'code', 'per_qty_amount' => $off / $line['qty'], 'quantity' => $line['qty'], 'admin_coupons_enabled_for_vendor' => 'yes', 'coupon_commissions_type' => $from, 'admin_shared_coupon_type' => $line['shared_type'] ?? 'percentage', 'admin_shared_coupon_amount' => (string) ( $line['shared'] ?? '' ) ] ], true );
			}
			$order->add_item( $item );
		}
		if ( ! empty( $o['shipping'] ) ) { $ship = new WC_Order_Item_Shipping(); $ship->set_method_title( 'S' ); $ship->set_method_id( 'flat_rate' ); $ship->set_total( (string) $o['shipping'] ); $order->add_item( $ship ); }
		if ( ! empty( $o['fee'] ) ) { $fee = new WC_Order_Item_Fee(); $fee->set_name( 'F' ); $fee->set_total( (string) $o['fee'] ); $order->add_item( $fee ); }
		$order->calculate_totals( false );
		$order->save();
		dokan()->order->maybe_split_orders( $order->get_id() ); // gives a one-maker order its maker, splits the others
		dokan_sync_insert_order( $order->get_id() );
		$orders[ $o['id'] ] = $order->get_id();
	};
	// what Dokan says about an order (or its sub-orders, one per maker)
	$read = function ( $id ) use ( $wpdb, $num, $makers ) {
		$o = wc_get_order( $id ); $kids = dokan()->order->get_child_orders( $id ); $out = [];
		foreach ( $kids ?: [ $o ] as $x ) {
			$x = wc_get_order( $x->get_id() );
			$c = dokan_get_container()->get( OrderCommission::class ); $c->set_order( $x ); $c->calculate();
			$lines = [];
			foreach ( $x->get_items() as $item_id => $item ) {
				$l = $c->get_commission_for_line_item( $item_id );
				$lines[] = [ 'percent' => (string) $item->get_meta( '_dokan_commission_rate' ), 'fee' => (string) $item->get_meta( '_dokan_additional_fee' ), 'from' => (string) $item->get_meta( '_dokan_commission_source' ), 'ibtekr' => $num( $l->get_admin_net_commission() ), 'maker' => $num( $l->get_vendor_net_earning() ) ];
			}
			$row = $wpdb->get_row( $wpdb->prepare( "select net_amount, order_total from {$wpdb->prefix}dokan_orders where order_id = %d", $x->get_id() ) );
			$out[] = [ 'maker_key' => array_search( (int) $x->get_meta( '_dokan_vendor_id' ), $makers, true ) ?: null, 'total' => $num( $x->get_total() ), 'lines' => $lines, 'ibtekr' => $num( $c->get_admin_commission() ), 'maker' => $num( $c->get_vendor_earning() ), 'maker_due_written' => $row ? $num( $row->net_amount ) : null ];
		}
		usort( $out, fn( $a, $b ) => strcmp( (string) $a['maker_key'], (string) $b['maker_key'] ) ); // parts made in the same second come back in any order
		return $out;
	};
	$balance = function () use ( $makers, $num ) { wp_cache_flush(); $b = []; foreach ( $makers as $k => $id ) { $b[ $k ] = $num( dokan()->vendor->get( $id )->get_balance( false ) ); } return $b; };

	$day = 0; $timeline = [];
	foreach ( $g['events'] as $e ) {
		if ( $e['day'] > $day ) { // the days pass: every row of the balance gets older
			$n = $e['day'] - $day; $day = $e['day'];
			$wpdb->query( $wpdb->prepare( "update {$wpdb->prefix}dokan_vendor_balance set trn_date = trn_date - interval %d day, balance_date = balance_date - interval %d day where vendor_id in (" . implode( ',', array_map( 'intval', $makers ) ) . ')', $n, $n ) );
		}
		$note = null;
		switch ( $e['do'] ) {
			case 'order': $order( $e ); break;
			case 'status': wc_get_order( $orders[ $e['id'] ] )->update_status( $e['to'] ); break;
			case 'refund':
				$target = wc_get_order( $orders[ $e['id'] ] ); $kids = dokan()->order->get_child_orders( $target->get_id() ); if ( $kids && isset( $e['maker'] ) ) { foreach ( $kids as $k ) { if ( (int) $k->get_meta( '_dokan_vendor_id' ) === $makers[ $e['maker'] ] ) { $target = $k; } } }
				$ids = array_keys( $target->get_items() ); $line_items = [];
				foreach ( $e['lines'] ?? [] as $i => $r ) { $line_items[ $ids[ $i ] ] = [ 'qty' => $r['qty'] ?? 0, 'refund_total' => $r['amount'] ]; }
				if ( isset( $e['shipping'] ) ) { foreach ( array_keys( $target->get_items( 'shipping' ) ) as $sid ) { $line_items[ $sid ] = [ 'qty' => 0, 'refund_total' => $e['shipping'] ]; } }
				$sum = array_sum( array_column( $e['lines'] ?? [], 'amount' ) ) + ( $e['shipping'] ?? 0 );
				$r = wc_create_refund( [ 'order_id' => $target->get_id(), 'amount' => $sum, 'line_items' => $line_items, 'reason' => '' ] );
				$note = is_wp_error( $r ) ? $r->get_error_code() : null; break;
			case 'withdraw':
				$who = $makers[ $e['maker'] ?? $first ]; update_user_meta( $who, 'dokan_profile_settings', [ 'payment' => [ 'bank' => [ 'ac_name' => 'x', 'ac_number' => '1' ], 'paypal' => [ 'email' => 'x@example.com' ] ] ] );
				wp_cache_flush();
				$ok = dokan()->withdraw->is_valid_approval_request( [ 'user_id' => $who, 'amount' => $e['amount'], 'method' => 'bank' ] );
				if ( is_wp_error( $ok ) ) { $note = $ok->get_error_code(); break; }
				$w = dokan()->withdraw->create( [ 'user_id' => $who, 'amount' => $e['amount'], 'date' => current_time( 'mysql' ), 'status' => 0, 'method' => 'bank', 'note' => '', 'ip' => '' ] );
				$note = is_wp_error( $w ) ? $w->get_error_code() : 'pending'; if ( ! is_wp_error( $w ) ) { $withdraws[ $e['id'] ] = $w->get_id(); } break;
			case 'approve': case 'reject':
				$w = dokan()->withdraw->get( $withdraws[ $e['id'] ] ); $w->set_status( dokan()->withdraw->get_status_code( 'approve' === $e['do'] ? 'approved' : 'cancelled' ) ); $r = $w->save(); $note = is_wp_error( $r ) ? $r->get_error_code() : null; break;
			case 'look': break;
		}
		$timeline[] = array_filter( [ 'day' => $day, 'after' => $e['do'] . ( isset( $e['id'] ) ? ' ' . $e['id'] : '' ) . ( isset( $e['to'] ) ? ' ' . $e['to'] : '' ), 'answer' => $note, 'balance' => $balance() ], fn( $v ) => null !== $v );
	}
	$results[] = [ 'id' => $case['id'], 'orders' => array_map( $read, $orders ), 'timeline' => $timeline ];
}
file_put_contents( $out, json_encode( [ 'engine' => [ 'wordpress' => get_bloginfo( 'version' ), 'woocommerce' => WC()->version, 'dokan_lite' => dokan()->version, 'decimals' => wc_get_price_decimals() ], 'results' => $results ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE ) . "\n" );
WP_CLI::success( count( $results ) . ' cases' );
