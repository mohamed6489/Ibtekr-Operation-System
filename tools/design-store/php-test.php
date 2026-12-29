<?php
/**
 * اختبارات PHP في P1 من غير ووردبريس ولا قاعدة بيانات ولا نت: `php tools/design-store/php-test.php`
 *
 *  1. tools/wp-snippets/ibtekr-design.php — كل نداء للسيستم بيمشي بعنوان الموقع جوه الجسم الموقّع، وصفحة المنتج بتحمّل ملف البوب أب،
 *     و403 من السيرفر معناها مفيش زرار تصميم خالص (وزرار ووكومرس يرجع)، و5xx أو مفيش رد معناها القايمة زي ما هي.
 *  2. tools/wp-snippets/ibtekr-staging-quiet.php — النسخة التجريبية بتسكت (إيميل · HTTP · webhook · دفع · فهرسة · شريط)، وبتلغيّ
 *     نفسها على الدومين الحي.
 *
 * كل مود بيمشي في عملية لوحده عشان الخطّافات ماتختلطش. الستَبس تحت هي أقل حاجة الملفين بيستخدموها من ووردبريس.
 *
 * **عدد القيم:** كل خطّاف هنا بيتنادى بعدد القيم اللي ووردبريس وووكومرس بيبعتوها فعلًا (IB_REAL)، والستَب بيمشي زيهم بالظبط:
 * بيبعت للدالة `accepted_args` بس، و`ib_audit()` بيفحص إن مفيش دالة طالبة قيم أكتر من اللي بتوصلها. الفحص ده هو اللي كان
 * ناقص لما `woocommerce_webhook_delivery_url` (قيمتين) اتسجّل بدالة طالبة تلاتة.
 */

$mode = isset( $argv[1] ) ? $argv[1] : 'all';
if ( 'all' === $mode ) {
	$bad = 0;
	foreach ( array( 'theme', 'refresh', 'quiet', 'host', 'live', 'livewww' ) as $one ) {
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

/** عدد القيم اللي ووردبريس وووكومرس بيبعتها لكل خطّاف — بالمصدر، مش باللي في الملف. */
const IB_REAL = array(
	'pre_wp_mail'                          => 2, // apply_filters( 'pre_wp_mail', null, $atts )
	'pre_http_request'                     => 3, // apply_filters( 'pre_http_request', false, $parsed_args, $url )
	'woocommerce_webhook_delivery_url'     => 2, // apply_filters( ..., $delivery_url, $this->get_id() ) — class-wc-webhook.php:803
	'woocommerce_available_payment_gateways' => 1,
	'woocommerce_after_checkout_validation' => 2, // do_action( ..., $data, $errors )
	'pre_option_blog_public'               => 3, // apply_filters( "pre_option_blog_public", false, 'blog_public', $default )
	'wp_robots'                            => 1,
	'robots_txt'                           => 2, // apply_filters( 'robots_txt', $output, $public )
	'send_headers'                         => 1,
	'wp_body_open'                         => 0,
	'admin_notices'                        => 0,
);

define( 'ABSPATH', __DIR__ . '/' );
define( 'MINUTE_IN_SECONDS', 60 );
$GLOBALS['ib_hooks']  = array();
$GLOBALS['ib_checks'] = array();
$GLOBALS['ib_sent']   = array();
$GLOBALS['ib_reply']  = array( 'code' => 200, 'body' => '{}' );

function ib_ok( $ok, $what, $detail = '' ) {
	$GLOBALS['ib_checks'][] = array( 'ok' => (bool) $ok, 'what' => $what, 'detail' => is_string( $detail ) ? $detail : json_encode( $detail ) );
}
function add_filter( $tag, $cb, $prio = 10, $args = 1 ) {
	$GLOBALS['ib_hooks'][ $tag ][] = array( 'cb' => $cb, 'args' => (int) $args, 'prio' => (int) $prio );
	return true;
}
function add_action( $tag, $cb, $prio = 10, $args = 1 ) {
	return add_filter( $tag, $cb, $prio, $args );
}
/** أول رد مش null بيكسب (زي ووردبريس في الفلاتر المهمة هنا)، والدالة بتاخد accepted_args بس زي ووردبريس. */
function ib_fire( $tag, ...$args ) {
	$real = isset( IB_REAL[ $tag ] ) ? IB_REAL[ $tag ] : count( $args );
	$args = array_slice( $args, 0, $real );
	$out  = null;
	foreach ( $GLOBALS['ib_hooks'][ $tag ] ?? array() as $one ) {
		$r = call_user_func_array( $one['cb'], array_slice( $args, 0, $one['args'] ) );
		if ( null !== $r ) {
			$out = $r;
		}
	}
	return $out;
}
function apply_filters( $tag, $value, ...$rest ) {
	$r = ib_fire( $tag, $value, ...$rest );
	return null === $r ? $value : $r;
}
function do_action( $tag, ...$args ) {
	ob_start();
	ib_fire( $tag, ...$args );
	return ob_get_clean();
}

/** كل خطّاف من خطّافات ملف السكوت: الدالة طالبة قيم قد إيه، واللي ووردبريس بيبعته قد إيه. اللي الاختبار مايعرفوش بيتخطّاه. */
function ib_audit() {
	$seen = 0;
	foreach ( $GLOBALS['ib_hooks'] as $tag => $list ) {
		if ( ! isset( IB_REAL[ $tag ] ) ) {
			continue;
		}
		foreach ( $list as $one ) {
			$seen++;
			$cb  = $one['cb'];
			$req = is_string( $cb ) ? ( new ReflectionFunction( $cb ) )->getNumberOfRequiredParameters() : 0;
			ib_ok( $req <= IB_REAL[ $tag ], "the callback on $tag asks for no more values than WordPress passes (" . IB_REAL[ $tag ] . ')', $req );
		}
	}
	ib_ok( $seen >= 5, 'the audit looked at the quiet file’s own hooks', $seen );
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
function wp_remote_post( $url, $args = array() ) {
	$GLOBALS['ib_sent'][] = array( 'url' => $url, 'args' => $args );
	return array( 'body' => $GLOBALS['ib_reply']['body'], 'response' => array( 'code' => $GLOBALS['ib_reply']['code'] ) );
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

	foreach ( array( 'pre_wp_mail', 'pre_http_request', 'woocommerce_webhook_delivery_url', 'woocommerce_available_payment_gateways', 'woocommerce_after_checkout_validation', 'wp_robots', 'robots_txt', 'send_headers', 'pre_option_blog_public', 'wp_body_open', 'admin_notices' ) as $tag ) {
		ib_ok( ! empty( $GLOBALS['ib_hooks'][ $tag ] ), "the staging copy registers $tag" );
	}
	ib_ok( true === ib_fire( 'pre_wp_mail', null, array( 'to' => 'buyer@example.test', 'subject' => 'x' ) ), 'an email is answered «sent» and never leaves' );
	ib_ok( PHP_INT_MAX === $GLOBALS['ib_hooks']['pre_wp_mail'][0]['prio'] && PHP_INT_MAX === $GLOBALS['ib_hooks']['pre_http_request'][0]['prio'], 'mail and HTTP are the last filters on their hooks: nothing gets past them' );
	ib_ok( is_wp_error( ib_fire( 'pre_http_request', false, array(), 'https://evil.example/x' ) ), 'a request to any other server is refused' );
	ib_ok( is_wp_error( ib_fire( 'pre_http_request', false, array(), 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design' ) ), 'a request to the live system is refused' );
	ib_ok( false === ib_fire( 'pre_http_request', false, array(), 'https://staging.supabase.co/functions/v1/design' ), 'a request to the staging server goes through' );
	ib_ok( false === ib_fire( 'pre_http_request', false, array(), 'https://stage.ibtekr.club/wp-json/' ), 'the site’s own addresses go through' );
	ib_ok( '' === ib_fire( 'woocommerce_webhook_delivery_url', 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-webhook', 7 ), 'a webhook to the live system is blanked' );
	ib_ok( 'https://staging.supabase.co/functions/v1/woo-webhook' === ib_fire( 'woocommerce_webhook_delivery_url', 'https://staging.supabase.co/functions/v1/woo-webhook', 7 ), 'a webhook to the staging system stays' );
	$gateways = ib_fire( 'woocommerce_available_payment_gateways', array( 'cod' => 'COD', 'paymob' => 'Paymob', 'stripe' => 'Stripe' ) );
	ib_ok( array( 'cod' ) === array_keys( (array) $gateways ), 'the checkout offers the cash on delivery alone', $gateways );
	$errors = new class() {
		public $said = array();
		public function add( $code, $text ) {
			$this->said[] = $text;
		}
	};
	$_POST['payment_method'] = 'paymob';
	ib_fire( 'woocommerce_after_checkout_validation', array(), $errors );
	ib_ok( 1 === count( $errors->said ), 'an order with another payment method is refused on the server', $errors->said );
	$_POST['payment_method'] = 'cod';
	ib_fire( 'woocommerce_after_checkout_validation', array(), $errors );
	ib_ok( 1 === count( $errors->said ), 'cash on delivery passes' );
	$robots = ib_fire( 'wp_robots', array( 'index' => true, 'follow' => true ) );
	ib_ok( ! empty( $robots['noindex'] ) && empty( $robots['index'] ), 'the pages say noindex', $robots );
	ib_ok( false !== strpos( (string) ib_fire( 'robots_txt', '', 1 ), 'Disallow: /' ), 'robots.txt says no' );
	ib_ok( 0 === ib_fire( 'pre_option_blog_public', 1, 'blog_public', 1 ), 'the site is not public' );
	ib_ok( false !== strpos( do_action( 'wp_body_open' ), 'نسخة تجريبية' ), 'every page carries the banner' );
	ib_ok( false !== strpos( do_action( 'admin_notices' ), 'نسخة تجريبية' ), 'and so does the WordPress admin' );
	ib_ok( in_array( 'stage.ibtekr.club', ibtekr_quiet_hosts(), true ), 'the site’s own address is the allowed list’s first name', ibtekr_quiet_hosts() );
	ib_ok( ! in_array( 'ibtekr.club', ibtekr_quiet_hosts(), true ), 'the live name is not in the allowed list at all', ibtekr_quiet_hosts() );
	ib_ok( false === ibtekr_quiet_here(), 'this copy is not the live one' );
	ib_audit();
	echo wp_json_encode( $GLOBALS['ib_checks'] );
	exit( 0 );
}

// نسخة تجريبية والطلب جاي بـ Host: ibtekr.club — الـ Host بييجي من اللي بيطلب، فالقرار من عنوان الموقع: تفضل ساكتة
if ( 'host' === $mode ) {
	$GLOBALS['ib_home'] = 'https://stage.ibtekr.club';
	$_SERVER['HTTP_HOST'] = 'ibtekr.club';
	define( 'IBTEKR_QUIET_ALLOWED', 'staging.supabase.co' );
	require __DIR__ . '/../wp-snippets/ibtekr-staging-quiet.php';
	ib_ok( false === ibtekr_quiet_here(), 'a request naming the live host does not turn the quiet copy into the live site' );
	ib_ok( ! empty( $GLOBALS['ib_hooks']['pre_wp_mail'] ) && ! empty( $GLOBALS['ib_hooks']['woocommerce_webhook_delivery_url'] ), 'the quiet copy is still on: its hooks are registered', array_keys( $GLOBALS['ib_hooks'] ) );
	ib_ok( false !== strpos( do_action( 'wp_body_open' ), 'نسخة تجريبية' ), 'and the page still carries the banner' );
	ib_ok( ! in_array( 'ibtekr.club', ibtekr_quiet_hosts(), true ), 'the live name is not allowed, even when the request names it', ibtekr_quiet_hosts() );
	ib_ok( is_wp_error( ib_fire( 'pre_http_request', false, array(), 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design' ) ), 'the live system is still refused on this request' );
	ib_audit();
	echo wp_json_encode( $GLOBALS['ib_checks'] );
	exit( 0 );
}

foreach ( array( 'live' => 'https://ibtekr.club', 'livewww' => 'https://www.ibtekr.club' ) as $one => $address ) {
	if ( $one !== $mode ) {
		continue;
	}
	$GLOBALS['ib_home'] = $address;
	$_SERVER['HTTP_HOST'] = parse_url( $address, PHP_URL_HOST );
	require __DIR__ . '/../wp-snippets/ibtekr-staging-quiet.php';
	ib_ok( array() === $GLOBALS['ib_hooks'], "on $address it registers nothing at all", array_keys( $GLOBALS['ib_hooks'] ) );
	ib_ok( true === ibtekr_quiet_live( 'ibtekr.club' ) && true === ibtekr_quiet_live( 'WWW.ibtekr.club:443' ) && false === ibtekr_quiet_live( 'stage.ibtekr.club' ), 'the live check knows the two names and only them' );
	ib_ok( true === ibtekr_quiet_here(), "the file sees $address as the live site" );
	echo wp_json_encode( $GLOBALS['ib_checks'] );
	exit( 0 );
}

if ( 'refresh' === $mode ) {
	$GLOBALS['ib_home'] = 'https://ibtekr.club';
	$_SERVER['HTTP_HOST'] = 'ibtekr.club';
	define( 'IBTEKR_DESIGN_API', 'https://staging.supabase.co/functions/v1/design' );
	define( 'IBTEKR_DESIGN_SECRET', 'test-secret' );
	require __DIR__ . '/../wp-snippets/ibtekr-design.php';

	$list = array( 'page' => 'https://design.ibtekr.club', 'ids' => array( 16, 17 ), 'at' => time() - 3600 );

	$GLOBALS['ib_options']['ibtekr_design_list'] = $list;
	$GLOBALS['ib_reply'] = array( 'code' => 403, 'body' => '{"error":"site"}' );
	ibtekr_design_refresh();
	$now = get_option( 'ibtekr_design_list' );
	ib_ok( '' === $now['page'] && array() === $now['ids'], 'the server refused this site (403): the list is empty', $now );
	ib_ok( false === ibtekr_design_is( 16 ), 'so the product goes back to the store’s own «Add to cart»' );

	$GLOBALS['ib_options']['ibtekr_design_list'] = $list;
	$GLOBALS['ib_reply'] = array( 'code' => 503, 'body' => 'down' );
	ibtekr_design_refresh();
	$now = get_option( 'ibtekr_design_list' );
	ib_ok( 'https://design.ibtekr.club' === $now['page'] && array( 16, 17 ) === $now['ids'], 'the server is down (503): the last list stays', $now );
	ib_ok( $now['at'] <= time() - 8 * MINUTE_IN_SECONDS, 'and it asks again in a minute', $now['at'] );

	$GLOBALS['ib_options']['ibtekr_design_list'] = $list;
	$GLOBALS['ib_reply'] = array( 'code' => 200, 'body' => '{"ids":[16,18],"page":"https://design.ibtekr.club"}' );
	ibtekr_design_refresh();
	$now = get_option( 'ibtekr_design_list' );
	ib_ok( array( 16, 18 ) === $now['ids'] && 'https://design.ibtekr.club' === $now['page'], '200: the list is the server’s own', $now );
	$now = get_option( 'ibtekr_design_list' );
	ib_ok( in_array( 18, $now['ids'], true ) && ! in_array( 17, $now['ids'], true ), 'the button follows the list the server gave', $now );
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
