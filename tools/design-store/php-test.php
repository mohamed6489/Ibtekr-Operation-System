<?php
/**
 * الاختبارين بتوع PHP في P1 من غير ووردبريس ولا قاعدة بيانات ولا نت: `php tools/design-store/php-test.php`
 *
 *  1. tools/wp-snippets/ibtekr-design.php — كل نداء للسيستم بيمشي بعنوان الموقع جوه الجسم الموقّع، وصفحة المنتج بتحمّل ملف البوب أب.
 *  2. tools/wp-snippets/ibtekr-staging-quiet.php — النسخة التجريبية بتسكت (إيميل · HTTP · webhook · دفع · فهرسة · شريط)، وبتلغيّ
 *     نفسها على الدومين الحي.
 *
 * كل مود بيمشي في عملية لوحده عشان الخطّافات ماتختلطش. الستَبس تحت هي أقل حاجة الملفين بيستخدموها من ووردبريس.
 */

$mode = isset( $argv[1] ) ? $argv[1] : 'all';
if ( 'all' === $mode ) {
	$bad = 0;
	foreach ( array( 'theme', 'quiet', 'live' ) as $one ) {
		$out = array();
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __FILE__ ) . ' ' . $one . ' 2>&1', $out, $code );
		$json = json_decode( implode( "\n", $out ), true );
		if ( ! is_array( $json ) ) {
			echo "FAIL  $one: the mode said nothing\n" . implode( "\n", $out ) . "\n";
			$bad++;
			continue;
		}
		echo "== $one\n";
		foreach ( $json as $c ) {
			echo ( $c['ok'] ? '  ok   ' : '  FAIL ' ) . $c['what'] . ( $c['ok'] || '' === $c['detail'] ? '' : ' — ' . $c['detail'] ) . "\n";
			if ( ! $c['ok'] ) {
				$bad++;
			}
		}
	}
	echo $bad ? "$bad FAILED\n" : "all good\n";
	exit( $bad ? 1 : 0 );
}

define( 'ABSPATH', __DIR__ . '/' );
define( 'MINUTE_IN_SECONDS', 60 );
$GLOBALS['ib_hooks'] = array();
$GLOBALS['ib_checks'] = array();
$GLOBALS['ib_sent'] = array();

function ib_ok( $ok, $what, $detail = '' ) {
	$GLOBALS['ib_checks'][] = array( 'ok' => (bool) $ok, 'what' => $what, 'detail' => is_string( $detail ) ? $detail : json_encode( $detail ) );
}
function add_filter( $tag, $cb, $prio = 10, $args = 1 ) {
	$GLOBALS['ib_hooks'][ $tag ][] = $cb;
	return true;
}
function add_action( $tag, $cb, $prio = 10, $args = 1 ) {
	return add_filter( $tag, $cb, $prio, $args );
}
/** أول رد مش null بيكسب (زي ووردبريس في الفلاتر المهمة هنا). */
function ib_apply( $tag, ...$args ) {
	$out = null;
	foreach ( $GLOBALS['ib_hooks'][ $tag ] ?? array() as $cb ) {
		$r = call_user_func_array( $cb, $args );
		if ( null !== $r ) {
			$out = $r;
		}
	}
	return $out;
}
function apply_filters( $tag, $value, ...$rest ) {
	$r = ib_apply( $tag, $value, ...$rest );
	return null === $r ? $value : $r;
}
function do_action( $tag, ...$args ) {
	ob_start();
	ib_apply( $tag, ...$args );
	return ob_get_clean();
}
function __return_zero() {
	return 0;
}
class WP_Error {
	public $code;
	public $message;
	public function __construct( $code = '', $message = '' ) {
		$this->code = $code;
		$this->message = $message;
	}
	public function get_error_code() {
		return $this->code;
	}
}
function is_wp_error( $v ) {
	return $v instanceof WP_Error;
}
function wp_parse_url( $url, $part = -1 ) {
	return -1 === $part ? parse_url( $url ) : parse_url( $url, $part );
}
function esc_html__( $s, $d = '' ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' );
}
function esc_html( $s ) {
	return esc_html__( $s );
}
function esc_attr( $s ) {
	return esc_html__( $s );
}
function esc_url( $s ) {
	return filter_var( (string) $s, FILTER_SANITIZE_URL );
}
function esc_url_raw( $s ) {
	return (string) $s;
}
function sanitize_key( $s ) {
	return strtolower( preg_replace( '/[^a-z0-9_\-]/i', '', (string) $s ) );
}
function wp_unslash( $s ) {
	return is_string( $s ) ? stripslashes( $s ) : $s;
}
function absint( $n ) {
	return abs( (int) $n );
}
function wp_json_encode( $v ) {
	return json_encode( $v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
}
function home_url( $path = '' ) {
	return rtrim( $GLOBALS['ib_home'], '/' ) . ( '' === $path ? '' : '/' . ltrim( $path, '/' ) );
}
function get_option( $name, $default = false ) {
	return $GLOBALS['ib_options'][ $name ] ?? $default;
}
function update_option( $name, $value, $auto = null ) {
	$GLOBALS['ib_options'][ $name ] = $value;
	return true;
}
function determine_locale() {
	return 'ar';
}
function is_product() {
	return true;
}
function get_queried_object_id() {
	return 16;
}
function function_exists_is_product() {
	return true;
}
function wp_remote_post( $url, $args = array() ) {
	$GLOBALS['ib_sent'][] = array( 'url' => $url, 'args' => $args );
	return array( 'body' => '{}', 'response' => array( 'code' => 200 ) );
}
function wp_remote_retrieve_body( $r ) {
	return $r['body'] ?? '';
}
function wp_remote_retrieve_response_code( $r ) {
	return $r['response']['code'] ?? 0;
}
function get_transient( $k ) {
	return false;
}
function set_transient( $k, $v, $t ) {
	return true;
}
function clean_post_cache( $id ) {
	return true;
}
function wp_safe_redirect( $u ) {
	return true;
}
function add_query_arg( $args, $url ) {
	$sep = false === strpos( $url, '?' ) ? '?' : '&';
	return $url . $sep . http_build_query( $args );
}
function wc_add_notice( $m, $t = 'success' ) {
	return true;
}

/* ------------------------------------------------------------------ المودات */

if ( 'quiet' === $mode ) {
	$GLOBALS['ib_home'] = 'https://stage.ibtekr.club';
	$_SERVER['HTTP_HOST'] = 'stage.ibtekr.club';
	define( 'IBTEKR_QUIET_ALLOWED', 'staging.supabase.co' );
	require __DIR__ . '/../wp-snippets/ibtekr-staging-quiet.php';

	foreach ( array( 'pre_wp_mail', 'pre_http_request', 'woocommerce_webhook_delivery_url', 'woocommerce_available_payment_gateways', 'woocommerce_after_checkout_validation', 'wp_robots', 'robots_txt', 'send_headers', 'pre_option_blog_public', 'wp_body_open' ) as $tag ) {
		ib_ok( ! empty( $GLOBALS['ib_hooks'][ $tag ] ), "the staging copy registers $tag" );
	}
	ib_ok( true === ib_apply( 'pre_wp_mail', null, array( 'to' => 'buyer@example.test', 'subject' => 'x' ) ), 'an email is answered «sent» and never leaves' );
	ib_ok( is_wp_error( ib_apply( 'pre_http_request', false, array(), 'https://evil.example/x' ) ), 'a request to any other server is refused' );
	ib_ok( is_wp_error( ib_apply( 'pre_http_request', false, array(), 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design' ) ), 'a request to the live system is refused' );
	ib_ok( false === ib_apply( 'pre_http_request', false, array(), 'https://staging.supabase.co/functions/v1/design' ), 'a request to the staging server goes through' );
	ib_ok( false === ib_apply( 'pre_http_request', false, array(), 'https://stage.ibtekr.club/wp-json/' ), 'the site’s own addresses go through' );
	ib_ok( '' === ib_apply( 'woocommerce_webhook_delivery_url', 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-webhook', 7, 'order.created' ), 'a webhook to the live system is blanked' );
	ib_ok( 'https://staging.supabase.co/functions/v1/woo-webhook' === ib_apply( 'woocommerce_webhook_delivery_url', 'https://staging.supabase.co/functions/v1/woo-webhook', 7, 'order.created' ), 'a webhook to the staging system stays' );
	$gateways = ib_apply( 'woocommerce_available_payment_gateways', array( 'cod' => 'COD', 'paymob' => 'Paymob', 'stripe' => 'Stripe' ) );
	ib_ok( array( 'cod' ) === array_keys( (array) $gateways ), 'the checkout offers the cash on delivery alone', $gateways );
	$errors = new class() {
		public $said = array();
		public function add( $code, $text ) {
			$this->said[] = $text;
		}
	};
	$_POST['payment_method'] = 'paymob';
	ib_apply( 'woocommerce_after_checkout_validation', array(), $errors );
	ib_ok( 1 === count( $errors->said ), 'an order with another payment method is refused on the server', $errors->said );
	$_POST['payment_method'] = 'cod';
	ib_apply( 'woocommerce_after_checkout_validation', array(), $errors );
	ib_ok( 1 === count( $errors->said ), 'cash on delivery passes' );
	$robots = ib_apply( 'wp_robots', array( 'index' => true, 'follow' => true ) );
	ib_ok( ! empty( $robots['noindex'] ) && empty( $robots['index'] ), 'the pages say noindex', $robots );
	ib_ok( false !== strpos( (string) ib_apply( 'robots_txt', '' ), 'Disallow: /' ), 'robots.txt says no' );
	ib_ok( 0 === ib_apply( 'pre_option_blog_public', 1 ), 'the site is not public' );
	ib_ok( false !== strpos( do_action( 'wp_body_open' ), 'نسخة تجريبية' ), 'every page carries the banner' );
	echo wp_json_encode( $GLOBALS['ib_checks'] );
	exit( 0 );
}

if ( 'live' === $mode ) {
	$GLOBALS['ib_home'] = 'https://www.ibtekr.club';
	$_SERVER['HTTP_HOST'] = 'www.ibtekr.club';
	require __DIR__ . '/../wp-snippets/ibtekr-staging-quiet.php';
	ib_ok( array() === $GLOBALS['ib_hooks'], 'on the live domain it registers nothing at all', array_keys( $GLOBALS['ib_hooks'] ) );
	ib_ok( true === ibtekr_quiet_live( 'ibtekr.club' ) && true === ibtekr_quiet_live( 'WWW.ibtekr.club:443' ) && false === ibtekr_quiet_live( 'stage.ibtekr.club' ), 'the live check knows the two names and only them' );
	echo wp_json_encode( $GLOBALS['ib_checks'] );
	exit( 0 );
}

if ( 'theme' === $mode ) {
	$GLOBALS['ib_home'] = 'https://ibtekr.club';
	$_SERVER['HTTP_HOST'] = 'ibtekr.club';
	define( 'IBTEKR_DESIGN_API', 'https://staging.supabase.co/functions/v1/design' );
	define( 'IBTEKR_DESIGN_SECRET', 'test-secret' );
	$GLOBALS['ib_options']['ibtekr_design_list'] = array( 'page' => 'https://design.ibtekr.club', 'ids' => array( 16 ), 'at' => time() );
	require __DIR__ . '/../wp-snippets/ibtekr-design.php';

	$GLOBALS['ib_sent'] = array();
	$res = ibtekr_design_call( 'products' );
	$sent = $GLOBALS['ib_sent'][0] ?? array();
	$body = isset( $sent['args']['body'] ) ? $sent['args']['body'] : '';
	$args = json_decode( $body, true );
	ib_ok( 'https://staging.supabase.co/functions/v1/design' === ( $sent['url'] ?? '' ), 'the call goes to the design function', $sent['url'] ?? '' );
	ib_ok( isset( $args['site'] ) && 'https://ibtekr.club/' === $args['site'], 'the site’s own address travels in the body', $args['site'] ?? null );
	ib_ok( 'products' === ( $args['action'] ?? '' ), 'and the action is there too' );
	$time = $sent['args']['headers']['X-Ibtekr-Time'] ?? '';
	$sign = $sent['args']['headers']['X-Ibtekr-Sign'] ?? '';
	ib_ok( hash_equals( hash_hmac( 'sha256', "ibtekr-design.v1\n$time\n$body", 'test-secret' ), (string) $sign ), 'the signature covers the body that names the site' );
	ib_ok( 200 === ( $res['code'] ?? 0 ), 'a 200 comes back as it is' );

	$GLOBALS['ib_options']['ibtekr_design_list']['at'] = time();
	$html = do_action( 'wp_footer' );
	ib_ok( false !== strpos( $html, 'https://design.ibtekr.club/js/popup.js' ), 'the product page loads the popup file from the design page', $html );
	ib_ok( false !== strpos( $html, 'data-ibtekr-design' ), 'and still carries the chosen option with the button' );
	echo wp_json_encode( $GLOBALS['ib_checks'] );
	exit( 0 );
}

echo 'unknown mode';
exit( 2 );
