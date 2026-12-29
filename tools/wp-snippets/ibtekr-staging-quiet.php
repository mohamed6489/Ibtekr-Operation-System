<?php
/**
 * ابتكر — النسخة التجريبية الساكتة (mu-plugin).
 *
 * بيتحط في `wp-content/mu-plugins/` على النسخة التجريبية بس، وبيلغيّ نفسه على الدومين الحي: لو الموقع `ibtekr.club` أو `www.ibtekr.club`
 * الملف مابيسجّلش ولا خطّاف واحد. الغرض إن النسخة التجريبية تبان وتشتغل زي الحقيقي من غير ما تلمس حد: مفيش إيميل طالع، مفيش طلب HTTP
 * برّه السيرفر التجريبي، مفيش webhook رايح للسيستم الحي، مفيش طريقة دفع غير الدفع عند الاستلام، ومفيش فهرسة، وشريط فوق كل صفحة بيقول
 * «نسخة تجريبية».
 *
 * التركيب: انسخ الملف في `wp-content/mu-plugins/`، وحدّد السيرفرات التجريبية المسموحة في `wp-config.php`:
 *     define( 'IBTEKR_QUIET_ALLOWED', 'staging-project.supabase.co,design.stage.ibtekr.club' );
 * اللي مش مكتوب هناك (ومش عنوان الموقع نفسه) بيتقفل. مفيش سر في الملف.
 */

defined( 'ABSPATH' ) || exit;

/** الدومين الحي — الملف بيرفض يشتغل عليه، مهما كان اللي مركّبه فاكر. */
function ibtekr_quiet_live( $host ) {
	$host = strtolower( preg_replace( '/:\d+$/', '', (string) $host ) );
	return in_array( $host, array( 'ibtekr.club', 'www.ibtekr.club' ), true );
}

/** السيستم الحي (Supabase) — ولا طلب واحد من نسخة تجريبية بيروح له. */
const IBTEKR_QUIET_LIVE_SYSTEM = 'fsynculhaupcktzkfkdd.supabase.co';

/** عنوان → host صغير من غير بورت، أو '' لو العنوان مش مفهوم. */
function ibtekr_quiet_host( $url ) {
	$host = wp_parse_url( (string) $url, PHP_URL_HOST );
	return is_string( $host ) ? strtolower( $host ) : '';
}

/** اللي مسموح للنسخة التجريبية تتكلم معاه: الموقع نفسه (من عنوان الموقع، مش من الطلب)، واللي في IBTEKR_QUIET_ALLOWED، وسيرفر التصميم لو متعرّف. */
function ibtekr_quiet_hosts() {
	static $list = null;
	if ( null === $list ) {
		// عنوان الموقع نفسه. الـ Host اللي في الطلب بييجي من اللي بيطلب، فمش دليل على إننا على الدومين الحي
		$list = array( ibtekr_quiet_host( home_url( '/' ) ) );
		if ( defined( 'IBTEKR_QUIET_ALLOWED' ) ) {
			foreach ( explode( ',', (string) IBTEKR_QUIET_ALLOWED ) as $one ) {
				$list[] = ibtekr_quiet_host( 'https://' . trim( $one ) );
			}
		}
		if ( defined( 'IBTEKR_DESIGN_API' ) ) {
			$list[] = ibtekr_quiet_host( IBTEKR_DESIGN_API );
		}
		$list = array_values( array_unique( array_filter( $list ) ) );
	}
	return $list;
}

/** host ده مسموح؟ (عنوان الموقع، أو سيرفر تجريبي مكتوب، ومن غير الحي ولا السيستم الحي) */
function ibtekr_quiet_allowed( $host ) {
	$host = strtolower( (string) $host );
	return '' !== $host && in_array( $host, ibtekr_quiet_hosts(), true ) && ! ibtekr_quiet_live( $host ) && IBTEKR_QUIET_LIVE_SYSTEM !== $host;
}

/** النسخة دي شغّالة على الدومين الحي؟ القرار من عنوان الموقع نفسه (home_url)، مش من HTTP_HOST اللي بيجي من الطلب. */
function ibtekr_quiet_here() {
	return ibtekr_quiet_live( ibtekr_quiet_host( home_url( '/' ) ) );
}

// على الدومين الحي: مفيش ولا خطّاف. الملف موجود، ومابيعملش حاجة.
if ( ibtekr_quiet_here() ) {
	return;
}

/* ------------------------------------------------------------------ 1. مفيش إيميل طالع */

// wp_mail بترجّع «اتبعت» من غير ما تبعت: WooCommerce وكل حاجة تانية بتفتكر إنه عدّى، ومحدش بيوصله حاجة.
add_filter( 'pre_wp_mail', 'ibtekr_quiet_mail', PHP_INT_MAX, 2 ); // آخر خطّاف: مفيش إضافة تانية بتعدّي بعده
function ibtekr_quiet_mail( $short, $atts ) {
	return true;
}

/* ------------------------------------------------------------------ 2. مفيش طلب HTTP برّه السيرفر التجريبي */

add_filter( 'pre_http_request', 'ibtekr_quiet_http', PHP_INT_MAX, 3 ); // آخر خطّاف: مفيش إضافة تانية بتعدّي بعده
function ibtekr_quiet_http( $pre, $args, $url ) {
	$host = ibtekr_quiet_host( $url );
	if ( '' !== $host && ibtekr_quiet_allowed( $host ) ) {
		return $pre; // السيرفر التجريبي: الطلب بيكمّل عادي
	}
	return new WP_Error( 'ibtekr_quiet', 'النسخة التجريبية مابتكلّمش حد برّه السيرفر التجريبي: ' . $host );
}

/* ------------------------------------------------------------------ 3. مفيش webhook رايح للسيستم الحي */

// ووكومرس بينادي الفلتر ده بقيمتين بس (class-wc-webhook.php: العنوان ورقم الـ webhook). تلاتة هنا = ArgumentCountError على أي صفحة بتقرا عنوان webhook
add_filter( 'woocommerce_webhook_delivery_url', 'ibtekr_quiet_webhook', 10, 2 );
function ibtekr_quiet_webhook( $url, $id ) {
	return ibtekr_quiet_allowed( ibtekr_quiet_host( $url ) ) ? $url : '';
}

/* ------------------------------------------------------------------ 4. الدفع عند الاستلام بس */

add_filter( 'woocommerce_available_payment_gateways', 'ibtekr_quiet_gateways', 20 );
function ibtekr_quiet_gateways( $gateways ) {
	$out = array();
	if ( isset( $gateways['cod'] ) ) {
		$out['cod'] = $gateways['cod'];
	}
	return $out;
}

// حتى لو الطريقة وصلت من فورم قديم أو من الـ Store API: الأوردر مابيتعملش بغير الدفع عند الاستلام
add_action( 'woocommerce_after_checkout_validation', 'ibtekr_quiet_checkout', 10, 2 );
function ibtekr_quiet_checkout( $data, $errors ) {
	$method = isset( $_POST['payment_method'] ) ? sanitize_key( wp_unslash( $_POST['payment_method'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
	if ( 'cod' !== $method && is_object( $errors ) && method_exists( $errors, 'add' ) ) {
		$errors->add( 'ibtekr_quiet', 'النسخة التجريبية بتقبل الدفع عند الاستلام بس.' );
	}
}

/* ------------------------------------------------------------------ 5. مفيش فهرسة */

add_filter( 'pre_option_blog_public', '__return_zero' );
add_filter(
	'wp_robots',
	function ( $robots ) {
		$robots['noindex'] = true;
		$robots['nofollow'] = true;
		unset( $robots['index'], $robots['follow'] );
		return $robots;
	}
);
add_filter(
	'robots_txt',
	function () {
		return "User-agent: *\nDisallow: /\n";
	}
);
add_action(
	'send_headers',
	function () {
		if ( ! headers_sent() ) {
			header( 'X-Robots-Tag: noindex, nofollow', true );
		}
	}
);

/* ------------------------------------------------------------------ 6. شريط فوق كل صفحة */

add_action( 'wp_body_open', 'ibtekr_quiet_banner', 1 );
function ibtekr_quiet_banner() {
	static $once = false;
	if ( $once ) {
		return;
	}
	$once = true;
	echo '<div id="ibtekr-quiet" dir="rtl" role="status" style="position:fixed;top:0;inset-inline:0;z-index:2147483647;padding:6px 12px;'
		. 'background:#8e0a07;color:#fff7ef;font:700 13px/1.5 Cairo,system-ui,Tahoma,sans-serif;text-align:center;pointer-events:none">'
		. esc_html__( 'نسخة تجريبية', 'ibtekr' ) . '</div>';
}

// ونفس الشريط في لوحة ووردبريس: اللي بيدخل يظبّط النسخة التجريبية يعرف إنها ساكتة
add_action( 'admin_notices', 'ibtekr_quiet_admin' );
function ibtekr_quiet_admin() {
	echo '<div class="notice notice-error" dir="rtl"><p><strong>' . esc_html__( 'نسخة تجريبية', 'ibtekr' ) . '</strong> — '
		. esc_html__( 'مفيش إيميل طالع، ومفيش طلب برّه السيرفر التجريبي، والدفع عند الاستلام بس، ومفيش فهرسة.', 'ibtekr' ) . '</p></div>';
}

/* ------------------------------------------------------------------ 7. المحافظات */

// إضافة بوسطة بتجيب المحافظات من بوسطة، والاتصال ده مقفول هنا، فالقايمة بتطلع فاضية والأوردر مابيكملش. دي نفس القايمة بنفس أكوادها.
add_filter( 'woocommerce_states', 'ibtekr_quiet_states', PHP_INT_MAX );
function ibtekr_quiet_states( $states ) {
	if ( is_array( $states ) && empty( $states['EG'] ) ) {
		$states['EG'] = array( 'EG-01' => 'Cairo', 'EG-02' => 'Alexandria', 'EG-03' => 'North Coast', 'EG-04' => 'Behira', 'EG-05' => 'Dakahlia', 'EG-06' => 'El Kalioubia', 'EG-07' => 'Gharbia', 'EG-08' => 'Kafr Alsheikh', 'EG-09' => 'Monufia', 'EG-10' => 'Sharqia', 'EG-11' => 'Ismailia', 'EG-12' => 'Suez', 'EG-13' => 'Port Said', 'EG-14' => 'Damietta', 'EG-15' => 'Fayoum', 'EG-16' => 'Bani Suif', 'EG-17' => 'Assuit', 'EG-18' => 'Sohag', 'EG-19' => 'Menya', 'EG-20' => 'Qena', 'EG-21' => 'Aswan', 'EG-22' => 'Luxor', 'EG-23' => 'Red Sea', 'EG-24' => 'New Valley', 'EG-25' => 'Giza', 'EG-26' => 'South Sinai', 'EG-28' => 'Matrouh' );
	}
	return $states;
}
