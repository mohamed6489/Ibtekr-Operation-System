<?php
/**
 * ابتكر — «ابدأ التصميم»: المنتج اللي بيتصمم بيروح لصفحة التصميم، وبيرجع للسلة بتصميمه، ورقم التصميم بيتحفظ على سطر الأوردر.
 * الخطة: docs/superpowers/plans/2026-12-23-design-editor.md (المرحلة 1 — الربط).
 *
 * التركيب: الملف ده في فولدر الـ child theme، وسطر واحد في functions.php بتاعه:
 *     require_once get_stylesheet_directory() . '/ibtekr-design.php';
 * مفيش سر بيتكتب بالإيد: العنوان والسر بييجوا من الـ webhook «ibtekr-ops:…» اللي السيستم مسجّله على الموقع أصلًا.
 * لو السيستم مش مربوط بالموقع، أو مفيش منتجات بتتصمم، الملف مابيغيّرش أي حاجة.
 *
 *  - السعر والمخزون والدفع كلهم من ووكومرس زي ما هم. صفحة التصميم مابتبعتش أي سعر.
 *  - السيرفر هو اللي بيقول التصميم ده بتاع أنهي منتج. اللي جاي في اللينك رقم بيشتغل مرة واحدة بس.
 *  - السيرفر لو ماردّش: صفحات المنتجات والدفع مابتستناهوش، والإضافة للسلة بتقول «جرّب تاني».
 */

defined( 'ABSPATH' ) || exit;

const IBTEKR_DESIGN_SIGN  = 'ibtekr-design.v1';
const IBTEKR_DESIGN_PARAM = 'ibtekr-design';
const IBTEKR_DESIGN_META  = '_ibtekr_design_id';
const IBTEKR_DESIGN_NO    = '_ibtekr_design_no';
const IBTEKR_DESIGN_LIST  = 'ibtekr_design_list';

/** النص بلغة الصفحة. */
function ibtekr_design_t( $ar, $en ) {
	return 'en' === ibtekr_design_lang() ? $en : $ar;
}

function ibtekr_design_lang() {
	$lang = apply_filters( 'wpml_current_language', null );
	if ( ! is_string( $lang ) || '' === $lang ) {
		$lang = determine_locale();
	}
	return 0 === strpos( $lang, 'en' ) ? 'en' : 'ar';
}

/* ------------------------------------------------------------------ السيرفر */

/** عنوان السيرفر والسر: من الـ webhook بتاعنا، أو من wp-config.php على نسخة تجربة. */
function ibtekr_design_api() {
	static $api = null;
	if ( null !== $api ) {
		return $api;
	}
	$api = array();
	if ( defined( 'IBTEKR_DESIGN_API' ) && defined( 'IBTEKR_DESIGN_SECRET' ) ) {
		$api = array( 'url' => IBTEKR_DESIGN_API, 'secret' => IBTEKR_DESIGN_SECRET );
		return $api;
	}
	if ( ! class_exists( 'WC_Data_Store' ) || ! function_exists( 'wc_get_webhook' ) ) {
		return $api;
	}
	foreach ( WC_Data_Store::load( 'webhook' )->get_webhooks_ids( 'active' ) as $id ) {
		$hook = wc_get_webhook( $id );
		if ( ! $hook || 0 !== strpos( (string) $hook->get_name(), 'ibtekr-ops:' ) || '' === (string) $hook->get_secret() ) {
			continue;
		}
		// نسخة تجريبية من الموقع فيها الـ webhooks المنسوخة من الحي كمان: اللي السيرفر بتاعها مش مسموح هناك مابيتاخدش
		if ( function_exists( 'ibtekr_quiet_allowed' ) && ! ibtekr_quiet_allowed( wp_parse_url( (string) $hook->get_delivery_url(), PHP_URL_HOST ) ) ) {
			continue;
		}
		if ( preg_match( '~^(https://[a-z0-9]+\.supabase\.co/functions/v1/)woo-webhook$~', (string) $hook->get_delivery_url(), $m ) ) {
			$api = array( 'url' => $m[1] . 'design', 'secret' => $hook->get_secret() );
			break;
		}
	}
	return $api;
}

/** نداء واحد موقّع. الرد array( code, data )، أو null لو السيرفر ماردّش. */
function ibtekr_design_call( $action, $args = array(), $timeout = 8 ) {
	$api = ibtekr_design_api();
	if ( ! $api ) {
		return null;
	}
	// عنوان الموقع جوه الجسم الموقّع: السيرفر بيرد 403 لو الـ host مش هو الموقع المربوط، فنسخة تانية بنفس السر ماتتكلمش باسمه
	$body = wp_json_encode( array_merge( array( 'action' => $action, 'site' => home_url( '/' ) ), $args ) );
	$time = (string) time();
	$res  = wp_remote_post(
		$api['url'],
		array(
			'timeout'     => $timeout,
			'redirection' => 0,
			'headers'     => array(
				'Content-Type'  => 'application/json',
				'X-Ibtekr-Time' => $time,
				'X-Ibtekr-Sign' => hash_hmac( 'sha256', IBTEKR_DESIGN_SIGN . "\n" . $time . "\n" . $body, $api['secret'] ),
			),
			'body'        => $body,
		)
	);
	if ( is_wp_error( $res ) ) {
		return null;
	}
	$data = json_decode( wp_remote_retrieve_body( $res ), true );
	return array( 'code' => (int) wp_remote_retrieve_response_code( $res ), 'data' => is_array( $data ) ? $data : array() );
}

/** يشغّل حاجة بعد ما الصفحة توصل للزبون، عشان مايستناش السيرفر. */
function ibtekr_design_after( $job ) {
	static $jobs = array();
	if ( ! $jobs ) {
		add_action(
			'shutdown',
			function () use ( &$jobs ) {
				if ( function_exists( 'fastcgi_finish_request' ) ) {
					fastcgi_finish_request();
				} elseif ( function_exists( 'litespeed_finish_request' ) ) {
					litespeed_finish_request();
				}
				foreach ( $jobs as $one ) {
					call_user_func( $one );
				}
			},
			99
		);
	}
	$jobs[] = $job;
}

/* ------------------------------------------------------------------ أنهي منتجات بتتصمم */

/** كلام الزرار من إعدادات السيستم: نص عادي وقصير، وأي حاجة تانية = الكلام الأصلي. */
function ibtekr_design_words( $btn ) {
	$out = array();
	foreach ( array( 'ar', 'en' ) as $l ) {
		$text = is_array( $btn ) && isset( $btn[ $l ] ) && is_string( $btn[ $l ] ) ? trim( sanitize_text_field( $btn[ $l ] ) ) : '';
		if ( '' !== $text ) {
			$out[ $l ] = mb_substr( $text, 0, 24 );
		}
	}
	return $out;
}

function ibtekr_design_refresh() {
	$old = get_option( IBTEKR_DESIGN_LIST );
	$old = is_array( $old ) && isset( $old['page'], $old['ids'] ) ? $old : array( 'page' => '', 'ids' => array() );
	$btn = isset( $old['btn'] ) && is_array( $old['btn'] ) ? $old['btn'] : array();
	$new = array( 'page' => $old['page'], 'ids' => $old['ids'], 'btn' => $btn, 'at' => time() - 9 * MINUTE_IN_SECONDS ); // السيرفر ماردّش: آخر قايمة شغّالة، وبنسأله تاني بعد دقيقة
	$res = ibtekr_design_call( 'products', array(), 4 );
	if ( $res && 200 === $res['code'] && isset( $res['data']['ids'], $res['data']['page'] ) && is_array( $res['data']['ids'] ) ) {
		$new = array( 'page' => esc_url_raw( (string) $res['data']['page'] ), 'ids' => array_values( array_filter( array_map( 'absint', $res['data']['ids'] ) ) ), 'btn' => ibtekr_design_words( isset( $res['data']['btn'] ) ? $res['data']['btn'] : null ), 'at' => time() );
	} elseif ( $res && 403 === $res['code'] ) {
		// السيرفر رفض عنوان الموقع ده (نسخة تانية بنفس السر): مفيش زرار تصميم خالص، وزرار ووكومرس بيرجع مكانه بدل ما يودّي العميل لصفحة حية
		$new = array( 'page' => '', 'ids' => array(), 'btn' => $btn, 'at' => time() );
	}
	update_option( IBTEKR_DESIGN_LIST, $new, true );
	// المنتج اللي اتفتح أو اتقفل للتصميم: صفحته المحفوظة في الكاش (WP Rocket) بتتعمل من جديد بالزرار الصح
	$same = $new['page'] === $old['page'] && $new['btn'] === $btn ? array_intersect( $new['ids'], $old['ids'] ) : array();
	foreach ( array_diff( array_unique( array_merge( $new['ids'], $old['ids'] ) ), $same ) as $id ) {
		clean_post_cache( $id );
	}
	return $new;
}

/** القايمة من الموقع نفسه، وبتتجدد كل 10 دقايق بعد ما الصفحة تتبعت. */
function ibtekr_design_list() {
	static $list = null;
	if ( null !== $list ) {
		return $list;
	}
	$list = get_option( IBTEKR_DESIGN_LIST );
	if ( ! is_array( $list ) || ! isset( $list['at'], $list['ids'], $list['page'] ) ) {
		$list = ibtekr_design_api() ? ibtekr_design_refresh() : array( 'page' => '', 'ids' => array(), 'at' => 0 );
	} elseif ( time() - (int) $list['at'] > 10 * MINUTE_IN_SECONDS && ! get_transient( 'ibtekr_design_busy' ) ) {
		set_transient( 'ibtekr_design_busy', 1, 30 );
		ibtekr_design_after( 'ibtekr_design_refresh' );
	}
	return $list;
}

function ibtekr_design_is( $product_id ) {
	$list = ibtekr_design_list();
	return '' !== $list['page'] && in_array( (int) $product_id, $list['ids'], true );
}

/* ------------------------------------------------------------------ الزرار */

/** الكلام اللي على الزرار بلغة الصفحة. */
function ibtekr_design_word() {
	$list = ibtekr_design_list();
	$btn  = isset( $list['btn'] ) && is_array( $list['btn'] ) ? $list['btn'] : array();
	return ibtekr_design_t( isset( $btn['ar'] ) ? $btn['ar'] : 'ابدأ التصميم', isset( $btn['en'] ) ? $btn['en'] : 'Start designing' );
}

function ibtekr_design_button( $product ) {
	$list = ibtekr_design_list();
	$url  = add_query_arg( array( 'product' => $product->get_id(), 'lang' => ibtekr_design_lang() ), $list['page'] . '/' );
	return sprintf(
		'<a class="button alt elementor-button ibtekr-design-button" data-ibtekr-design href="%s">%s</a>',
		esc_url( $url ),
		esc_html( ibtekr_design_word() )
	);
}

// زرارنا مكان زرار ووكومرس في أي مكان القالب بيرسمه (الصفحة، الشريط الثابت، العرض السريع): كلهم بينادوا نفس القالبين.
//  - منتج بسيط: مكان فورم الإضافة كله (الكمية بتتغيّر في السلة)
//  - منتج بمقاسات أو ألوان: الاختيارات زي ما هي، وزرارنا مكان «أضف للسلة»
function ibtekr_design_swap( $name ) {
	global $product;
	$ours = array( 'single-product/add-to-cart/simple.php', 'single-product/add-to-cart/variation-add-to-cart-button.php' );
	return in_array( $name, $ours, true ) && $product instanceof WC_Product && ibtekr_design_is( $product->get_id() );
}
add_action(
	'woocommerce_before_template_part',
	function ( $name ) {
		if ( ibtekr_design_swap( $name ) ) {
			ob_start();
		}
	},
	0
);
add_action(
	'woocommerce_after_template_part',
	function ( $name ) {
		global $product;
		if ( ! ibtekr_design_swap( $name ) ) {
			return;
		}
		ob_end_clean();
		if ( 'single-product/add-to-cart/simple.php' !== $name ) {
			echo '<div class="woocommerce-variation-add-to-cart variations_button">' . ibtekr_design_button( $product ) . '<input type="hidden" name="variation_id" class="variation_id" value="0" /></div>'; // phpcs:ignore WordPress.Security.EscapeOutput
		} elseif ( $product->is_purchasable() ) {
			echo wc_get_stock_html( $product ); // phpcs:ignore WordPress.Security.EscapeOutput
			echo $product->is_in_stock() ? '<div class="cart ibtekr-design-cart">' . ibtekr_design_button( $product ) . '</div>' : ''; // phpcs:ignore WordPress.Security.EscapeOutput
		}
	},
	PHP_INT_MAX
);
// الاختيار اللي الزبون حدده بيروح مع اللينك (من غير السكريبت ده الزرار شغّال برضه، والاختيار بيتسأل في صفحة التصميم)
add_action(
	'wp_footer',
	function () {
		if ( ! function_exists( 'is_product' ) || ! is_product() || ! ibtekr_design_is( get_queried_object_id() ) ) {
			return;
		}
		// الاختيار اللي الزبون حدده بيروح مع اللينك، والبوب أب (ملف صفحة التصميم) بيفتحها فوق الصفحة. لو الملف ماتحمّلش، الزرار لينك عادي.
		echo '<script nowprocket data-no-optimize="1" data-cfasync="false">document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("[data-ibtekr-design]");if(!a)return;var f=a.closest("form.cart"),v=f&&f.querySelector("[name=variation_id]"),u=new URL(a.href);if(v&&+v.value)u.searchParams.set("variation",v.value);else u.searchParams.delete("variation");a.href=u.toString()},true)</script>' . "\n";
		// العرض كله زي «أضف للسلة»، واللون والخط من إعدادات أزرار Elementor (كلاس elementor-button)
		echo '<style>.ibtekr-design-cart .ibtekr-design-button,.variations_button .ibtekr-design-button{display:flex;align-items:center;justify-content:center;flex:1 1 auto;width:100%;min-height:42px;text-align:center}</style>' . "\n";
		echo '<script src="' . esc_url( ibtekr_design_list()['page'] . '/js/popup.js' ) . '" data-page="' . esc_url( ibtekr_design_list()['page'] ) . '" defer data-cfasync="false" nowprocket data-no-optimize="1"></script>' . "\n";
	}
);
// WP Rocket مابياخدش نسخة من ملف البوب أب على الموقع: الملف بيتقري من صفحة التصميم نفسها، فأي تحديث فيه بيوصل على طول
foreach ( array( 'rocket_exclude_js', 'rocket_minify_excluded_external_js' ) as $ibtekr_design_hook ) {
	add_filter(
		$ibtekr_design_hook,
		function ( $list ) {
			$page = wp_parse_url( ibtekr_design_list()['page'], PHP_URL_HOST );
			return $page ? array_merge( (array) $list, array( $page ) ) : $list;
		}
	);
}
// في القوايم: زرار المنتج بيفتح صفحته، مش بيضيفه على طول
add_filter(
	'woocommerce_product_supports',
	function ( $yes, $feature, $product ) {
		return 'ajax_add_to_cart' === $feature && $yes && ibtekr_design_is( $product->get_id() ) ? false : $yes;
	},
	10,
	3
);
add_filter(
	'woocommerce_product_add_to_cart_url',
	function ( $url, $product ) {
		return ibtekr_design_is( $product->get_id() ) ? $product->get_permalink() : $url;
	},
	10,
	2
);
add_filter(
	'woocommerce_product_add_to_cart_text',
	function ( $text, $product ) {
		return ibtekr_design_is( $product->get_id() ) ? ibtekr_design_t( 'صمّمه بنفسك', 'Design it' ) : $text;
	},
	10,
	2
);

/* ------------------------------------------------------------------ الرجوع بالتصميم للسلة */

function ibtekr_design_back( $notice, $type, $url ) {
	if ( WC()->session && ! WC()->session->has_session() ) {
		WC()->session->set_customer_session_cookie( true );
	}
	if ( $notice ) {
		wc_add_notice( $notice, $type );
	}
	wp_safe_redirect( $url );
	exit;
}

add_action(
	'wp_loaded',
	function () {
		if ( ! isset( $_GET[ IBTEKR_DESIGN_PARAM ] ) || is_admin() || wp_doing_ajax() || ! function_exists( 'WC' ) || ! WC()->cart ) { // phpcs:ignore WordPress.Security.NonceVerification
			return;
		}
		$token = is_string( $_GET[ IBTEKR_DESIGN_PARAM ] ) ? wp_unslash( $_GET[ IBTEKR_DESIGN_PARAM ] ) : ''; // phpcs:ignore
		$here  = remove_query_arg( IBTEKR_DESIGN_PARAM );
		defined( 'DONOTCACHEPAGE' ) || define( 'DONOTCACHEPAGE', true );
		nocache_headers();
		$res = preg_match( '/^[A-Za-z0-9_-]{43}$/', $token ) ? ibtekr_design_call( 'cart_take', array( 'token' => $token ), 10 ) : array( 'code' => 404, 'data' => array() );
		if ( ! $res || $res['code'] >= 500 || 401 === $res['code'] ) {
			ibtekr_design_back( ibtekr_design_t( 'مقدرناش نضيف تصميمك للسلة دلوقتي. التصميم محفوظ، ارجع لصفحته ودوس «أضف للسلة» تاني.', 'We could not add your design to the cart just now. It is saved: go back to it and press “Add to cart” again.' ), 'error', $here );
		}
		if ( 200 !== $res['code'] ) {
			ibtekr_design_back( ibtekr_design_t( 'لينك الإضافة للسلة بيشتغل مرة واحدة. ارجع لتصميمك ودوس «أضف للسلة» تاني.', 'That add-to-cart link works once. Go back to your design and press “Add to cart” again.' ), 'error', $here );
		}
		// كل متغير سطر في السلة (P5): السيرفر بيرجّع سطور التصميم، وكل واحد بيتضاف لوحده بتصميمه ورقمه. لو السطر في السلة أصلًا
		// بيتخطى، فضغطة تانية على «أضف للسلة» مابتضيفش نسخة تانية.
		$lines = isset( $res['data']['lines'] ) && is_array( $res['data']['lines'] ) ? $res['data']['lines'] : array();
		if ( ! $lines ) {
			$lines = array( array( 'design' => isset( $res['data']['design'] ) ? $res['data']['design'] : '', 'no' => isset( $res['data']['no'] ) ? $res['data']['no'] : 0, 'product' => isset( $res['data']['product'] ) ? $res['data']['product'] : 0, 'variation' => isset( $res['data']['variation'] ) ? $res['data']['variation'] : 0 ) );
		}
		$added   = 0;
		$inCart  = 0;
		$skipped = array();
		$api     = ibtekr_design_api();
		$secret  = $api ? $api['secret'] : '';
		foreach ( $lines as $line ) {
			$design    = isset( $line['design'] ) ? (string) $line['design'] : '';
			$no        = isset( $line['no'] ) ? absint( $line['no'] ) : 0;
			$label     = isset( $line['label'] ) && is_string( $line['label'] ) ? $line['label'] : '';
			$product   = isset( $line['product'] ) ? wc_get_product( absint( $line['product'] ) ) : null;
			$price     = ibtekr_design_line_price( $line, $secret );
			// السطر اللي مادخلش بيتقال للعميل أنهي وليه (P5، النقطة 9) — مش بيتخطى في السكوت
			if ( null === $price ) {
				$skipped[] = array( 'label' => $label, 'why' => ibtekr_design_t( 'سعره مش مطابق', 'its price did not check out' ) );
				continue;
			}
			if ( ! $product ) {
				$skipped[] = array( 'label' => $label, 'why' => ibtekr_design_t( 'المنتج مش موجود', 'the product is not there' ) );
				continue;
			}
			// متغير السطر من اختياراته هو؛ واللي العميل اختاره في صفحة المنتج بيمشي لما اختيارات التصميم مالهاش دعوة بمتغيرات الموقع
			$variation = null;
			if ( $product->is_type( 'variable' ) ) {
				$variation = ibtekr_design_variation_for( $product, isset( $line['words'] ) && is_array( $line['words'] ) ? $line['words'] : array(), isset( $line['variation'] ) ? absint( $line['variation'] ) : 0 );
			}
			if ( ! $product->is_purchasable() || ( $variation && $variation->get_parent_id() !== $product->get_id() ) || ( $product->is_type( 'variable' ) && ! $variation ) ) {
				$skipped[] = array( 'label' => $label, 'why' => ibtekr_design_t( 'الاختيار ده مش متاح دلوقتي', 'that choice is not available right now' ) );
				continue;
			}
			$own  = array( 'id' => $design, 'group' => isset( $line['group'] ) ? (string) $line['group'] : '', 'no' => $no, 'price' => $price, 'label' => $label, 'edit' => ibtekr_design_https( $line, 'edit' ), 'image' => ibtekr_design_https( $line, 'image' ) );
			$vid  = $variation ? $variation->get_id() : 0;
			$qty  = 1;
			$same = false;
			foreach ( WC()->cart->get_cart() as $cart_key => $cart_line ) {
				if ( ! isset( $cart_line['ibtekr_design']['id'] ) || $cart_line['ibtekr_design']['id'] !== $design ) {
					continue;
				}
				if ( (int) $cart_line['variation_id'] === $vid ) {
					// التصميم في السلة أصلًا: سطره بياخد سعره واختياره وصورته الجداد، والكمية زي ما هي
					WC()->cart->cart_contents[ $cart_key ]['ibtekr_design'] = $own;
					$same = true;
				} else {
					$qty = max( 1, (int) $cart_line['quantity'] ); // اختياره اتغيّر لمتغير تاني: سطر جديد بنفس الكمية مكان القديم
					WC()->cart->remove_cart_item( $cart_key );
				}
			}
			if ( $same ) {
				$inCart++;
				continue;
			}
			$key = WC()->cart->add_to_cart( $product->get_id(), $qty, $vid, $variation ? $variation->get_variation_attributes() : array(), array( 'ibtekr_design' => $own ) );
			if ( $key ) {
				$added++;
			} else {
				$skipped[] = array( 'label' => $label, 'why' => ibtekr_design_t( 'السلة رفضته', 'the cart refused it' ) );
			}
		}
		// نسخة العميل مسحها من تصميمه (أو التصميم بقى كذا نسخة): سطرها القديم بيخرج من السلة، وإلا هيتطلب تصميم مابقاش موجود
		$now   = array_filter( array_map( function ( $l ) { return isset( $l['design'] ) ? (string) $l['design'] : ''; }, $lines ) );
		$group = isset( $lines[0]['group'] ) ? (string) $lines[0]['group'] : '';
		foreach ( '' !== $group ? WC()->cart->get_cart() : array() as $cart_key => $cart_line ) {
			$d = isset( $cart_line['ibtekr_design'] ) ? $cart_line['ibtekr_design'] : array();
			if ( isset( $d['id'] ) && ! in_array( $d['id'], $now, true ) && ( $d['id'] === $group || ( isset( $d['group'] ) && $d['group'] === $group ) ) ) {
				WC()->cart->remove_cart_item( $cart_key );
			}
		}
		if ( $inCart ) {
			WC()->cart->calculate_totals(); // السعر الجديد يبان على طول
			WC()->cart->set_session();
		}
		// اللي مادخلش: أنهي سطر وليه، مرة واحدة وبالاسم
		$why = array();
		foreach ( $skipped as $one ) {
			$why[] = ( '' !== $one['label'] ? $one['label'] . ': ' : '' ) . $one['why'];
		}
		if ( $why ) {
			$said = $added || $inCart
				/* translators: 1: how many lines went in, 2: why the others did not */
				? sprintf( ibtekr_design_t( 'دخل %1$d من %2$d سطر. الباقي: %3$s.', '%1$d of %2$d lines went in. The rest: %3$s.' ), $added + $inCart, count( $lines ), implode( '؛ ', $why ) )
				/* translators: %s: why the lines did not go in */
				: sprintf( ibtekr_design_t( 'مادخلش ولا سطر: %s.', 'No line went in: %s.' ), implode( '؛ ', $why ) );
			ibtekr_design_back( $said, $added || $inCart ? 'notice' : 'error', $added || $inCart ? wc_get_cart_url() : $here );
		}
		if ( ! $added && ! $inCart ) {
			ibtekr_design_back( ibtekr_design_t( 'المنتج ده مش متاح دلوقتي بالاختيارات دي.', 'This product is not available with these options right now.' ), 'error', $here );
		}
		if ( ! $added ) {
			ibtekr_design_back( '', '', wc_get_cart_url() ); // التصميم (أو سطوره) في السلة أصلًا
		}
		$said = $added > 1
			? ibtekr_design_t( 'تصميمك اتضاف للسلة: كل اختيار سطر لوحده.', 'Your design is in the cart: each choice is a line of its own.' )
			: ibtekr_design_t( 'تصميمك اتضاف للسلة.', 'Your design is in the cart.' );
		ibtekr_design_back( $said, 'success', wc_get_cart_url() );
	},
	15
);

/* ------------------------------------------------------------------ سطر السلة: اختياره ومتغيره وسعره */

/**
 * سعر السطر في السلة هو اللي السيرفر حسبه ووقّعه (P5، النقطة 7): صفحة السلة بتعيد حساب الإجمالي، فالسعر بيتحط على السطر نفسه.
 */
add_action(
	'woocommerce_before_calculate_totals',
	function ( $cart ) {
		if ( ! $cart instanceof WC_Cart ) {
			return;
		}
		foreach ( $cart->get_cart() as $item ) {
			if ( isset( $item['ibtekr_design']['price'] ) && (int) $item['ibtekr_design']['price'] >= 0 && $item['data'] instanceof WC_Product ) {
				// متغير أغلى من المنتج نفسه على الموقع: سعر الموقع هو الأقل اللي بيتحسب
				$site = $item['data']->is_type( 'variation' ) ? (float) $item['data']->get_price() : 0;
				$item['data']->set_price( max( $site, (float) $item['ibtekr_design']['price'] ) );
			}
		}
	},
	20
);

/**
 * المتغير اللي بيخص اختيارات السطر (P5، النقطة 7): السيرفر بيبعت كل اختيار بأساميه (القيمة والعربي والإنجليزي)، والمتغير هو اللي كل
 * خاصية عليه موجودة في الأسامي دي. لازم يبقى واحد بس — أكتر من واحد أو ولا واحد يعني مانخمّنش. ولو اختيارات التصميم مالهاش أي
 * علاقة بمتغيرات الموقع، المتغير اللي العميل اختاره من صفحة المنتج هو اللي بيمشي.
 */
function ibtekr_design_variation_for( $product, $words, $picked ) {
	$plain = function ( $v ) {
		return sanitize_title( rawurldecode( (string) $v ) );
	};
	$names = array();
	foreach ( $words as $list ) {
		foreach ( is_array( $list ) ? $list : array() as $word ) {
			if ( is_scalar( $word ) && '' !== (string) $word ) {
				$names[ $plain( $word ) ] = true;
			}
		}
	}
	$fit   = array();
	$known = false;
	foreach ( $product->get_children() as $id ) {
		$one = wc_get_product( $id );
		if ( ! $one || 'publish' !== $one->get_status() ) {
			continue;
		}
		$all = true;
		$any = false;
		foreach ( $one->get_attributes() as $taxonomy => $value ) {
			if ( '' === (string) $value ) {
				continue; // «أي اختيار»
			}
			$term = taxonomy_exists( $taxonomy ) ? get_term_by( 'slug', $value, $taxonomy ) : null;
			$hit  = isset( $names[ $plain( $value ) ] ) || ( $term && isset( $names[ $plain( $term->name ) ] ) );
			$all  = $all && $hit;
			$any  = $any || $hit;
		}
		$known = $known || $any;
		if ( $all && $any ) {
			$fit[] = $one;
		}
	}
	if ( 1 === count( $fit ) ) {
		return $fit[0];
	}
	foreach ( $fit as $one ) {
		if ( $one->get_id() === $picked ) {
			return $one;
		}
	}
	$mine = ! $known && $picked ? wc_get_product( $picked ) : null;
	return $mine ? $mine : null;
}

/** لينك من سطر السيرفر: https بس، وإلا فاضي. */
function ibtekr_design_https( $line, $key ) {
	return isset( $line[ $key ] ) && is_string( $line[ $key ] ) && 0 === strpos( $line[ $key ], 'https://' ) ? $line[ $key ] : '';
}

/** سعر السطر اللي السيرفر حسبه، موقّع (P5، النقطة 7): سطر اتحرّك سعره في الطريق مايتحسبش خالص. */
function ibtekr_design_line_price( $line, $secret ) {
	$design = isset( $line['design'] ) ? (string) $line['design'] : '';
	$price  = isset( $line['price'] ) ? (int) $line['price'] : -1;
	$sig    = isset( $line['priceSig'] ) ? (string) $line['priceSig'] : '';
	if ( '' === $design || $price < 0 || '' === $sig || '' === (string) $secret ) {
		return null;
	}
	$mine = hash_hmac( 'sha256', "ibtekr-design.line.v1\n" . $design . "\n" . $price, (string) $secret );
	return hash_equals( $mine, $sig ) ? $price : null;
}

/* ------------------------------------------------------------------ من غير تصميم مايدخلش السلة */

function ibtekr_design_first() {
	return ibtekr_design_t( 'المنتج ده بيتصمم الأول. افتح صفحته ودوس «' . ibtekr_design_word() . '».', 'This product is designed first. Open its page and press “' . ibtekr_design_word() . '”.' );
}

add_filter(
	'woocommerce_add_to_cart_validation',
	function ( $ok, $product_id, $qty = 1, $variation_id = 0, $variations = array(), $data = array() ) {
		if ( $ok && ibtekr_design_is( $product_id ) && empty( $data['ibtekr_design']['id'] ) ) {
			wc_add_notice( ibtekr_design_first(), 'error' );
			return false;
		}
		return $ok;
	},
	10,
	6
);
add_filter(
	'woocommerce_add_cart_item_data',
	function ( $data, $product_id ) { // أي إضافة من أي إضافة تانية على الموقع
		if ( ibtekr_design_is( $product_id ) && empty( $data['ibtekr_design']['id'] ) ) {
			$refuse = '\\Automattic\\WooCommerce\\StoreApi\\Exceptions\\RouteException'; // سلة الـ blocks بتاخد منه رفض مفهوم (400)
			throw class_exists( $refuse ) ? new $refuse( 'ibtekr_design_first', ibtekr_design_first(), 400 ) : new Exception( ibtekr_design_first() );
		}
		return $data;
	},
	99,
	2
);
add_action(
	'woocommerce_check_cart_items',
	function () { // كان في السلة قبل ما يبقى بيتصمم
		foreach ( WC()->cart->get_cart() as $line ) {
			if ( empty( $line['ibtekr_design']['id'] ) && ibtekr_design_is( $line['product_id'] ) ) {
				wc_add_notice( sprintf( ibtekr_design_t( '«%s» بيتصمم الأول. شيله من السلة وابدأ تصميمك من صفحته.', '“%s” is designed first. Remove it and start your design from its page.' ), $line['data']->get_name() ), 'error' );
				return;
			}
		}
	}
);

/* ------------------------------------------------------------------ في السلة والأوردر */

// صورة التصميم مكان صورة المنتج في السلة (P7): العميل يشوف اللي هيوصله، مش صورة المنتج العامة. اللينك موقّع من السيرفر وبيخلص بعد
// تلاتين يوم، فالسلة اللي قاعدة والإيميل اللي بيتقرا متأخر بيفضلوا شايفين الصورة.
add_filter(
	'woocommerce_cart_item_thumbnail',
	function ( $image, $line, $key ) {
		$src = isset( $line['ibtekr_design']['image'] ) ? (string) $line['ibtekr_design']['image'] : '';
		if ( '' === $src || 0 !== strpos( $src, 'https://' ) ) {
			return $image;
		}
		return '<img src="' . esc_url( $src ) . '" class="ibtekr-design-img" width="120" height="120" alt="'
			. esc_attr( ibtekr_design_t( 'تصميمك', 'Your design' ) ) . '" />';
	},
	10,
	3
);
// وفي الأوردر كمان: نفس الصورة، بنفس الشرط
add_filter(
	'woocommerce_order_item_thumbnail',
	function ( $image, $item ) {
		$src = (string) $item->get_meta( '_ibtekr_design_image' );
		if ( '' === $src || 0 !== strpos( $src, 'https://' ) ) {
			return $image;
		}
		return '<img src="' . esc_url( $src ) . '" class="ibtekr-design-img" width="120" height="120" alt="'
			. esc_attr( ibtekr_design_t( 'تصميمك', 'Your design' ) ) . '" />';
	},
	10,
	2
);

add_filter(
	'woocommerce_get_item_data',
	function ( $rows, $line ) {
		if ( ! empty( $line['ibtekr_design']['no'] ) ) {
			// كل سطر بيقول تصميمه هو واختياره هو (P5): رقمه، والاسم اللي السيرفر بعته («أسود · L»)، ولينك يرجّع العميل لنسخته
			$label = isset( $line['ibtekr_design']['label'] ) ? (string) $line['ibtekr_design']['label'] : '';
			$value = 'D-' . absint( $line['ibtekr_design']['no'] ) . ( '' !== $label ? ' · ' . $label : '' );
			$rows[] = array( 'key' => ibtekr_design_t( 'تصميمك', 'Your design' ), 'value' => $value );
			$edit   = isset( $line['ibtekr_design']['edit'] ) ? (string) $line['ibtekr_design']['edit'] : '';
			if ( '' !== $edit && 0 === strpos( $edit, 'https://' ) ) {
				$open   = ibtekr_design_t( 'عدّل التصميم', 'Edit the design' );
				$rows[] = array( 'key' => ibtekr_design_t( 'تعديل', 'Change' ), 'value' => $open, 'display' => '<a class="ibtekr-design-edit" href="' . esc_url( $edit ) . '">' . esc_html( $open ) . '</a>' );
			}
		}
		return $rows;
	},
	10,
	2
);
add_action(
	'woocommerce_checkout_create_order_line_item',
	function ( $item, $key, $line ) {
		if ( ! empty( $line['ibtekr_design']['id'] ) ) {
			$item->update_meta_data( IBTEKR_DESIGN_META, $line['ibtekr_design']['id'] );
			$item->update_meta_data( IBTEKR_DESIGN_NO, absint( $line['ibtekr_design']['no'] ) );
			if ( ! empty( $line['ibtekr_design']['label'] ) ) {
				$item->update_meta_data( '_ibtekr_design_label', (string) $line['ibtekr_design']['label'] );
			}
			if ( ! empty( $line['ibtekr_design']['edit'] ) ) {
				$item->update_meta_data( '_ibtekr_design_edit', (string) $line['ibtekr_design']['edit'] );
			}
			if ( ! empty( $line['ibtekr_design']['image'] ) ) {
				$item->update_meta_data( '_ibtekr_design_image', (string) $line['ibtekr_design']['image'] );
			}
		}
	},
	10,
	3
);
add_action(
	'woocommerce_order_item_meta_end',
	function ( $item_id, $item ) { // «حسابي» والإيميلات
		$no = absint( $item->get_meta( IBTEKR_DESIGN_NO ) );
		if ( $no ) {
			$label = (string) $item->get_meta( '_ibtekr_design_label' );
			$src = (string) $item->get_meta( '_ibtekr_design_image' );
			if ( '' !== $src && 0 === strpos( $src, 'https://' ) ) {
				echo '<p class="ibtekr-design-pic"><img src="' . esc_url( $src ) . '" width="120" height="120" alt="'
					. esc_attr( ibtekr_design_t( 'تصميمك', 'Your design' ) ) . '" /></p>';
			}
			echo '<p class="ibtekr-design-no">' . esc_html( ibtekr_design_t( 'تصميمك', 'Your design' ) . ': D-' . $no . ( '' !== $label ? ' · ' . $label : '' ) ) . '</p>';
		}
	},
	10,
	2
);
// «اطلب تاني»: نفس التصميم، والسيستم بيعمل له نسخة تتراجع لوحدها
add_filter(
	'woocommerce_order_again_cart_item_data',
	function ( $data, $item ) {
		$design = (string) $item->get_meta( IBTEKR_DESIGN_META );
		if ( '' !== $design ) {
			$data['ibtekr_design'] = array( 'id' => $design, 'no' => absint( $item->get_meta( IBTEKR_DESIGN_NO ) ) );
		}
		return $data;
	},
	10,
	2
);
// الأوردر اتعمل: التصميم بيتقفل على طول، من غير ما الزبون يستنى (والـ webhook بيقفله برضه لو النداء ده ماوصلش)
function ibtekr_design_lock( $order ) {
	$designs = array();
	foreach ( $order->get_items() as $item ) {
		$design = (string) $item->get_meta( IBTEKR_DESIGN_META );
		if ( '' !== $design ) {
			$designs[] = $design;
		}
	}
	if ( $designs ) {
		$id = $order->get_id();
		ibtekr_design_after(
			function () use ( $designs, $id ) {
				ibtekr_design_call( 'lock', array( 'order' => $id, 'designs' => $designs ), 5 );
			}
		);
	}
}
add_action( 'woocommerce_checkout_order_created', 'ibtekr_design_lock' );
add_action( 'woocommerce_store_api_checkout_order_processed', 'ibtekr_design_lock' );

/* ------------------------------------------------------------------ لوحة المبتكر على الموقع (Dokan): التصميم وملف الطباعة */

// تحت سطور الأوردر في لوحة المبتكر: رقم التصميم وصورته وملفاته، بعد الموافقة والعربون بس (السيرفر هو اللي بيقول — نفس قاعدة بوابة
// المبتكر). الأوردر أوردره هو، ومفيش أي بيان من العميل هنا.
add_action(
	'dokan_order_detail_after_order_items',
	function ( $order ) {
		if ( ! $order instanceof WC_Order || ! function_exists( 'dokan_get_seller_id_by_order' ) || (int) dokan_get_seller_id_by_order( $order->get_id() ) !== (int) dokan_get_current_user_id() ) {
			return;
		}
		$ids = array();
		foreach ( $order->get_items() as $item ) {
			$design = (string) $item->get_meta( IBTEKR_DESIGN_META );
			if ( '' !== $design ) {
				$ids[ $design ] = $item->get_name();
			}
		}
		if ( ! $ids ) {
			return;
		}
		$res  = ibtekr_design_call( 'vendor_files', array( 'designs' => array_keys( $ids ) ), 8 );
		$list = $res && 200 === $res['code'] && isset( $res['data']['designs'] ) && is_array( $res['data']['designs'] ) ? $res['data']['designs'] : null;
		echo '<div class="dokan-panel dokan-panel-default ibtekr-design-files"><div class="dokan-panel-heading"><strong>' . esc_html( ibtekr_design_t( 'التصميم وملف الطباعة', 'The design and its print file' ) ) . '</strong></div><div class="dokan-panel-body">';
		if ( null === $list ) {
			echo '<p>' . esc_html( ibtekr_design_t( 'مقدرناش نجيب ملفات التصميم دلوقتي. حدّث الصفحة بعد شوية.', 'We could not get the design files just now. Refresh in a moment.' ) ) . '</p>';
		}
		foreach ( $list ? $list : array() as $one ) {
			$id = isset( $one['design'] ) ? (string) $one['design'] : '';
			if ( ! isset( $ids[ $id ] ) ) {
				continue;
			}
			echo '<div class="ibtekr-design-one" style="margin-bottom:12px"><b>' . esc_html( $ids[ $id ] . ' · D-' . absint( $one['no'] ) ) . '</b>';
			if ( empty( $one['ready'] ) ) {
				echo '<p>' . esc_html( ibtekr_design_t( 'الملف هيظهر هنا بعد مراجعة التصميم والعربون. ماتبدأش قبلها.', 'The file shows here after the design is reviewed and the deposit is in. Please do not start before that.' ) ) . '</p></div>';
				continue;
			}
			$image = ibtekr_design_https( $one, 'image' );
			if ( '' !== $image ) {
				echo '<p><img src="' . esc_url( $image ) . '" width="180" alt="" /></p>';
			}
			foreach ( isset( $one['files'] ) && is_array( $one['files'] ) ? $one['files'] : array() as $file ) {
				$url = ibtekr_design_https( $file, 'url' );
				if ( '' !== $url ) {
					echo '<p><a class="dokan-btn dokan-btn-theme" target="_blank" rel="noopener" href="' . esc_url( $url ) . '">' . esc_html( ibtekr_design_t( 'نزّل ملف الطباعة', 'Download the print file' ) ) . '</a> <span dir="ltr">' . esc_html( isset( $file['name'] ) ? (string) $file['name'] : '' ) . '</span></p>';
				}
			}
			echo '</div>';
		}
		echo '</div></div>';
	}
);
