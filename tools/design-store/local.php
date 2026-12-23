<?php // this machine only: our own test addresses are «outside» addresses, with a certificate of our own
if ( isset( $_SERVER['HTTP_X_FORWARDED_PROTO'] ) && 'https' === $_SERVER['HTTP_X_FORWARDED_PROTO'] ) { $_SERVER['HTTPS'] = 'on'; }
add_filter( 'http_request_host_is_external', fn( $x, $host ) => ( str_ends_with( $host, 'ibtekr.test' ) || 'localtest.supabase.co' === $host ) ? true : $x, 10, 2 );
add_filter( 'http_request_args', function ( $a, $url ) { if ( ( str_contains( $url, 'ibtekr.test' ) || str_contains( $url, 'localtest.supabase.co' ) ) ) { $a['sslverify'] = false; } return $a; }, 10, 2 );
add_filter( 'pre_wp_mail', '__return_true' );
// WPML's current language, played by the address: the Arabic twin of the mug has an Arabic address
add_filter( 'wpml_current_language', fn() => preg_match( '/%d8|%d9|[?&]lang=ar/i', $_SERVER['REQUEST_URI'] ?? '' ) || ! empty( $_COOKIE['local_ar'] ) ? 'ar' : 'en' );
// a theme's sticky bar and quick view (WoodMart) call WooCommerce's template functions themselves
add_action( 'wp_footer', function () { if ( isset( $_GET['sticky'] ) && is_product() ) { global $product; $product = wc_get_product( get_queried_object_id() ); echo '<div id="sticky">'; $product->is_type( 'variable' ) ? woocommerce_single_variation_add_to_cart_button() : woocommerce_simple_add_to_cart(); echo '</div>'; } } );
add_action( 'clean_post_cache', function ( $id ) { file_put_contents( WP_CONTENT_DIR . '/purged.log', $id . "\n", FILE_APPEND ); } );
